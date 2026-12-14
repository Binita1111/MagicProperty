import io
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest, User
from apps.documents.models import DocumentCategory
from apps.estimation.models import CostRate
from apps.locations.data import DISTRICTS, DOCUMENT_CATEGORIES, MUNICIPALITIES
from apps.locations.models import District, Municipality
from apps.payments.models import PaymentProduct


def run(*args, **kw):
    out = io.StringIO()
    call_command(*args, stdout=out, stderr=io.StringIO(), **kw)
    return out.getvalue()


class ReferenceDataTests(BaseAPITest):
    def test_district_data_matches_the_official_structure(self):
        counts = {p: len(d) for p, d in DISTRICTS.items()}
        self.assertEqual(counts, {"Koshi": 14, "Madhesh": 8, "Bagmati": 13, "Gandaki": 11, "Lumbini": 12, "Karnali": 10, "Sudurpashchim": 9})
        names = [n for d in DISTRICTS.values() for n in d]
        self.assertEqual((len(names), len(set(names))), (77, 77), "77 distinct districts")
        for district in MUNICIPALITIES:
            self.assertIn(district, names, f"municipality list references an unknown district {district}")

    def test_seed_locations_is_idempotent_and_never_overwrites(self):
        run("seed_locations")
        self.assertEqual(District.objects.count(), 77)
        District.objects.filter(name="Kaski").update(province="Edited by admin")
        Municipality.objects.filter(name="Pokhara").delete()  # an admin removed one: re-seeding restores it but changes nothing else
        again = run("seed_locations")
        self.assertIn("districts: 0 created", again)
        self.assertEqual(District.objects.get(name="Kaski").province, "Edited by admin", "existing rows are never overwritten")
        self.assertTrue(Municipality.objects.filter(name="Pokhara", district__name="Kaski").exists())
        total = sum(len(v) for v in MUNICIPALITIES.values())
        self.assertEqual(Municipality.objects.count(), total)

    def test_public_endpoints_feed_the_dropdowns(self):
        run("seed_locations")
        c = APIClient()  # anonymous
        r = c.get("/api/locations/districts/")
        self.assertEqual(r.status_code, 200)
        self.assertIsInstance(r.data, list, "unpaginated: the whole list in one response")
        self.assertEqual(len(r.data), 77)
        self.assertEqual(r.data[0].keys(), {"id": 0, "name": 0, "province": 0}.keys())
        self.assertEqual([d["name"] for d in r.data], sorted(d["name"] for d in r.data))
        m = c.get("/api/locations/municipalities/", {"district": "lalitpur"}).data
        self.assertEqual(sorted(x["name"] for x in m), sorted(MUNICIPALITIES["Lalitpur"]))
        self.assertTrue(all(x["district"] == "Lalitpur" for x in m))
        self.assertEqual(c.get("/api/locations/municipalities/", {"district": "Nowhere"}).data, [])
        self.assertGreater(len(c.get("/api/locations/municipalities/").data), 20)

    def test_reference_data_cannot_be_written_through_the_public_api(self):
        for method in ("post", "delete", "put", "patch"):
            r = getattr(APIClient(), method)("/api/locations/districts/", {"name": "Hack"}, format="json")
            self.assertIn(r.status_code, (401, 403, 405), method)


class DocumentCategorySeedTests(BaseAPITest):
    def test_seed_is_idempotent_and_keeps_admin_edits(self):
        run("seed_document_categories")
        self.assertEqual(DocumentCategory.objects.count(), len(DOCUMENT_CATEGORIES))
        DocumentCategory.objects.filter(slug="lalpurja").update(name="Land deed (renamed)", is_active=False)
        self.assertIn("0 created", run("seed_document_categories"))
        c = DocumentCategory.objects.get(slug="lalpurja")
        self.assertEqual((c.name, c.is_active), ("Land deed (renamed)", False))
        kinds = set(DocumentCategory.objects.values_list("kind", flat=True))
        self.assertTrue({"property_document", "legal", "contract_template", "other"} <= kinds)


class DemoPricingTests(BaseAPITest):
    def test_demo_rates_are_labelled_and_make_the_estimator_work(self):
        out = run("seed_demo_pricing")
        self.assertIn("ILLUSTRATIVE", out)
        self.assertTrue(CostRate.objects.exists())
        self.assertFalse(CostRate.objects.exclude(source__startswith="ILLUSTRATIVE DEMO RATE").exists(), "every demo rate carries the warning label")
        r = self.client_for(self.buyer).post("/api/estimates/", {"district": "Lalitpur", "building_type": "residential", "built_up_area_sqft": 1000,
                                                                  "floors": 2, "quality": "standard"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(float(r.data["total_cost"]), 1000 * (2300 + 800 + 220 + 180 + 700 + 400))
        priced = [l for l in r.data["breakdown"] if l["amount"] is not None]
        self.assertTrue(priced and all(l["source"].startswith("ILLUSTRATIVE") for l in priced), "users can see these are not real quotes")
        self.assertTrue(r.data["warnings"], "unpriced items are still reported")

    def test_idempotent_and_products_are_examples(self):
        run("seed_demo_pricing")
        n, p = CostRate.objects.count(), PaymentProduct.objects.count()
        self.assertIn("0 created", run("seed_demo_pricing"))
        self.assertEqual((CostRate.objects.count(), PaymentProduct.objects.count()), (n, p))
        self.assertTrue(PaymentProduct.objects.filter(code__startswith="demo-").count() == p)


class EnsureAdminTests(BaseAPITest):
    GOOD = "Tr1cky-Unique-Passphrase-77"

    def test_creates_a_working_administrator_and_never_prints_the_password(self):
        with patch.dict("os.environ", {"ADMIN_EMAIL": "Owner@Example.com", "ADMIN_PASSWORD": self.GOOD}):
            out = run("ensure_admin")
        self.assertNotIn(self.GOOD, out)
        u = User.objects.get(email="owner@example.com")
        self.assertEqual((u.role, u.is_staff, u.is_superuser, u.is_active), ("admin", True, True, True))
        self.assertTrue(u.check_password(self.GOOD))
        self.assertTrue(User.objects.get(pk=u.pk).email_verified)
        login = APIClient().post("/api/auth/login/", {"email": "owner@example.com", "password": self.GOOD}, format="json")
        self.assertEqual(login.status_code, 200)

    def test_refuses_weak_or_missing_passwords_and_bad_emails(self):
        for env, msg in (({"ADMIN_EMAIL": "o@example.com", "ADMIN_PASSWORD": "12345678"}, "rejected"),
                         ({"ADMIN_EMAIL": "o@example.com", "ADMIN_PASSWORD": "password"}, "rejected"),
                         ({"ADMIN_EMAIL": "o@example.com"}, "No password"),
                         ({"ADMIN_EMAIL": "not-an-email", "ADMIN_PASSWORD": self.GOOD}, "valid")):
            with patch.dict("os.environ", env, clear=False), patch("os.isatty", return_value=False):
                if "ADMIN_PASSWORD" not in env:
                    import os; os.environ.pop("ADMIN_PASSWORD", None)
                with self.assertRaises(CommandError, msg=env) as cm:
                    run("ensure_admin")
            self.assertIn(msg, str(cm.exception))
        self.assertFalse(User.objects.filter(email="o@example.com").exists())

    def test_existing_account_keeps_its_password_but_is_repaired(self):
        u = self.make_user("boss@example.com", "buyer", is_active=False)
        old_hash = u.password
        with patch.dict("os.environ", {"ADMIN_EMAIL": "boss@example.com"}, clear=False):
            import os; os.environ.pop("ADMIN_PASSWORD", None)
            out = run("ensure_admin")
        u.refresh_from_db()
        self.assertEqual((u.role, u.is_staff, u.is_superuser, u.is_active), ("admin", True, True, True))
        self.assertEqual(u.password, old_hash, "the password is untouched without --reset-password")
        self.assertIn("role", out)

    def test_reset_password_changes_it(self):
        u = self.make_user("boss2@example.com", "admin", is_staff=True, is_superuser=True)
        with patch.dict("os.environ", {"ADMIN_EMAIL": "boss2@example.com", "ADMIN_PASSWORD": self.GOOD}):
            run("ensure_admin", reset_password=True)
        u.refresh_from_db()
        self.assertTrue(u.check_password(self.GOOD))


class InitialDataCommandsTests(BaseAPITest):
    def test_check_fails_on_an_empty_database_and_names_the_fix(self):
        with self.assertRaises(CommandError) as cm:
            run("check_initial_data")
        self.assertIn("seed_initial_data", str(cm.exception))
        self.assertIn("districts", str(cm.exception))

    def test_seed_everything_then_check_passes_and_is_repeatable(self):
        from apps.categories.models import Category
        Category.objects.all().delete()  # BaseAPITest created two categories: start from the real seed
        with patch.dict("os.environ", {"ADMIN_EMAIL": "owner@example.com", "ADMIN_PASSWORD": "Tr1cky-Unique-Passphrase-77"}):
            first = run("seed_initial_data")
        self.assertIn("Administrator owner@example.com created", first)
        self.assertNotIn("Tr1cky", first)
        report = run("check_initial_data")
        self.assertIn("Initial data check passed", report)
        self.assertIn("warn cost rates", report, "rates and products are business decisions: warned about, never invented by default")
        counts = (Category.objects.count(), District.objects.count(), Municipality.objects.count(), DocumentCategory.objects.count())
        second = run("seed_initial_data")
        self.assertIn("0 created", second)
        self.assertEqual(counts, (Category.objects.count(), District.objects.count(), Municipality.objects.count(), DocumentCategory.objects.count()))

    def test_demo_flag_adds_labelled_pricing_and_the_check_flags_it(self):
        from apps.categories.models import Category
        Category.objects.all().delete()
        with patch.dict("os.environ", {"ADMIN_EMAIL": "owner@example.com", "ADMIN_PASSWORD": "Tr1cky-Unique-Passphrase-77"}):
            run("seed_initial_data", demo=True)
        report = run("check_initial_data")
        self.assertIn("warn no illustrative demo rates in use", report, "going live with demo rates must be flagged")
        self.assertTrue(CostRate.objects.exists())
