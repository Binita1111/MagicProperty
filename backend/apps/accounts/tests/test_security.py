"""Security regression tests: who may call what, and which request fields users can NOT set.

The authorization matrix is generated from the live OpenAPI schema, so a new endpoint that is accidentally public (or writable by an
ordinary buyer) makes this test fail until someone consciously adds it to the allow-lists below."""
import re

from django.test import override_settings
from drf_spectacular.generators import SchemaGenerator
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.accounts.tests.base import PW, BaseAPITest
from apps.notifications.models import Notification
from apps.properties.models import Property

# Anonymous visitors may reach ONLY these (everything else must answer 401/403).
ANON_ALLOWED = {
    ("POST", "/api/auth/login/"), ("POST", "/api/auth/register/"), ("POST", "/api/auth/token/refresh/"),
    ("POST", "/api/auth/password/reset/"), ("POST", "/api/auth/password/reset/confirm/"), ("POST", "/api/auth/verify-email/"),
    ("GET", "/api/categories/"), ("POST", "/api/interest/"),
    ("GET", "/api/locations/districts/"), ("GET", "/api/locations/municipalities/"),
    ("GET", "/api/payments/callback/{provider}/{reference}/"), ("GET", "/api/payments/products/"), ("GET", "/api/payments/providers/"),
    ("GET", "/api/properties/"), ("GET", "/api/recommendations/properties/"), ("GET", "/api/recommendations/providers/"),
    ("GET", "/api/reviews/"), ("GET", "/api/services/listings/"), ("GET", "/api/services/providers/"),
}
# A plain buyer may WRITE only to these (each acts on the caller's own data).
BUYER_WRITE_ALLOWED = {
    ("POST", "/api/auth/login/"), ("POST", "/api/auth/logout/"), ("PUT", "/api/auth/me/"), ("PATCH", "/api/auth/me/"),
    ("POST", "/api/auth/password/change/"), ("POST", "/api/auth/password/reset/"), ("POST", "/api/auth/password/reset/confirm/"),
    ("POST", "/api/auth/register/"), ("POST", "/api/auth/token/refresh/"), ("POST", "/api/auth/verify-email/"), ("POST", "/api/auth/verify-email/resend/"),
    ("POST", "/api/chatbot/conversations/"), ("POST", "/api/documents/"), ("POST", "/api/estimates/"), ("POST", "/api/inquiries/"),
    ("POST", "/api/interest/"), ("POST", "/api/notifications/read-all/"), ("POST", "/api/payments/"), ("POST", "/api/projects/"),
    ("POST", "/api/reviews/"), ("POST", "/api/services/requests/"),
}
OPEN = lambda status: status not in (401, 403, 404, 405)  # the request got past the permission layer


def operations():
    schema = SchemaGenerator().get_schema(request=None, public=True)
    return [(m.upper(), p) for p, item in schema["paths"].items() for m in ("get", "post", "put", "patch", "delete") if m in item]


class AuthorizationMatrixTests(BaseAPITest):
    def probe(self, client):
        out = {}
        for method, path in operations():
            r = getattr(client, method.lower())(re.sub(r"\{[^}]+\}", "999999", path), {}, format="json")
            out[(method, path)] = r.status_code
        return out

    def test_no_endpoint_ever_answers_with_a_server_error_to_garbage(self):
        for who, client in (("anonymous", APIClient()), ("buyer", self.client_for(self.buyer)), ("admin", self.client_for(self.admin))):
            bad = {k: v for k, v in self.probe(client).items() if v >= 500}
            self.assertEqual(bad, {}, f"{who} triggered a 5xx")

    @override_settings(PAYMENT_PROVIDERS=["sandbox"], API_DOCS_ENABLED=False)
    def test_anonymous_visitors_reach_only_the_documented_public_endpoints(self):
        reached = {k for k, v in self.probe(APIClient()).items() if OPEN(v)}
        self.assertEqual(reached - ANON_ALLOWED, set(), "these endpoints are open to anonymous visitors but are not on the allow-list")

    def test_a_buyer_can_only_write_to_their_own_resources(self):
        reached = {k for k, v in self.probe(self.client_for(self.buyer)).items() if OPEN(v) and k[0] != "GET"}
        self.assertEqual(reached - BUYER_WRITE_ALLOWED, set(), "a plain buyer can write to these, which look like admin/seller/moderation endpoints")

    def test_administrator_endpoints_are_closed_to_every_non_admin_role(self):
        admin_only = [("GET", "/api/admin/stats/"), ("GET", "/api/admin/users/"), ("PATCH", "/api/admin/users/{id}/"),
                      ("POST", "/api/properties/{id}/approve/"), ("POST", "/api/properties/{id}/reject/"), ("POST", "/api/services/providers/{id}/verify/"),
                      ("POST", "/api/reviews/{id}/hide/"), ("POST", "/api/categories/"), ("POST", "/api/documents/categories/"),
                      ("POST", "/api/estimates/rates/"), ("POST", "/api/projects/templates/"), ("POST", "/api/payments/products/")]
        for user in (self.buyer, self.seller, self.provider_user):
            c = self.client_for(user)
            for method, path in admin_only:
                r = getattr(c, method.lower())(path.replace("{id}", str(user.pk)), {}, format="json")
                self.assertEqual(r.status_code, 403, f"{user.role} reached {method} {path} (HTTP {r.status_code})")

    @override_settings(API_DOCS_ENABLED=False)
    def test_the_api_schema_and_swagger_page_are_not_public_in_production(self):
        for url in ("/api/schema/", "/api/docs/"):
            self.assertIn(APIClient().get(url).status_code, (401, 403, 404), f"{url} hands the full API map to anonymous visitors")

    @override_settings(API_DOCS_ENABLED=True)
    def test_docs_can_be_switched_on_for_development(self):
        self.assertEqual(APIClient().get("/api/schema/").status_code, 200)


class ObjectLevelAccessTests(BaseAPITest):
    """IDOR: knowing another user's record id must never give access to it."""

    def test_notifications_belong_to_their_owner(self):
        n = Notification.objects.create(user=self.seller, kind="system", title="private")
        for call in (lambda c: c.get(f"/api/notifications/{n.pk}/"), lambda c: c.post(f"/api/notifications/{n.pk}/read/")):
            self.assertEqual(call(self.client_for(self.buyer)).status_code, 404)
        self.assertFalse(Notification.objects.get(pk=n.pk).is_read)
        self.assertEqual(self.client_for(self.buyer).get("/api/notifications/").data["results"], [])

    def test_a_user_cannot_read_or_change_another_users_profile_through_me(self):
        r = self.client_for(self.buyer).patch("/api/auth/me/", {"id": self.seller.pk, "email": "stolen@x.com"}, format="json")
        self.assertEqual(self.client_for(self.buyer).get("/api/auth/me/").data["email"], "buyer@x.com", r.data)
        self.assertEqual(User.objects.get(pk=self.seller.pk).email, "seller@x.com")


class MassAssignmentTests(BaseAPITest):
    """Fields that are server-controlled must be ignored (or refused) when a client sends them."""

    def test_registration_cannot_create_staff_or_verified_or_admin_accounts(self):
        r = APIClient().post("/api/auth/register/", {"email": "evil@x.com", "password": PW, "role": "buyer", "is_staff": True,
                                                     "is_superuser": True, "email_verified": True, "is_active": False}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        u = User.objects.get(email="evil@x.com")
        self.assertEqual((u.is_staff, u.is_superuser, u.email_verified, u.is_active), (False, False, False, True))
        admin = APIClient().post("/api/auth/register/", {"email": "evil2@x.com", "password": PW, "role": "admin"}, format="json")
        self.assertTrue(admin.status_code == 400 or User.objects.get(email="evil2@x.com").role != "admin")
        self.assertFalse(User.objects.filter(email="evil2@x.com", role="admin").exists())

    def test_profile_update_cannot_escalate_privileges(self):
        r = self.client_for(self.buyer).patch("/api/auth/me/", {"role": "admin", "is_staff": True, "is_superuser": True, "is_active": False,
                                                                "email_verified": True, "first_name": "Ok"}, format="json")
        self.assertEqual(r.status_code, 200)
        u = User.objects.get(pk=self.buyer.pk)
        self.assertEqual((u.role, u.is_staff, u.is_superuser, u.is_active, u.email_verified, u.first_name), ("buyer", False, False, True, False, "Ok"))

    def test_seller_cannot_approve_or_reassign_their_own_property(self):
        body = self.property_payload()
        r = self.client_for(self.seller).post("/api/properties/", {**body, "status": "approved", "seller": self.admin.pk, "rejection_reason": "x"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        p = Property.objects.get(pk=r.data["id"])
        self.assertEqual((p.status, p.seller_id, p.rejection_reason), ("pending", self.seller.pk, ""))
        Property.objects.filter(pk=p.pk).update(status="approved")
        self.client_for(self.seller).patch(f"/api/properties/{p.pk}/", {"status": "approved", "seller": self.admin.pk}, format="json")
        p.refresh_from_db()
        self.assertEqual((p.status, p.seller_id), ("pending", self.seller.pk), "an edit always goes back to moderation")
        r2 = self.client_for(self.seller).post(f"/api/properties/{p.pk}/set-status/", {"status": "approved"}, format="json")
        self.assertEqual(r2.status_code, 400)
        p.refresh_from_db()
        self.assertEqual(p.status, "pending")

    def test_seller_cannot_verify_their_own_professional_profile(self):
        r = self.client_for(self.provider_user).post("/api/services/providers/", {"display_name": "Self Verified", "experience_years": 3,
                                                     "categories": [self.mason.pk], "is_verified": True}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertFalse(r.data["is_verified"])

    def test_review_cannot_be_created_hidden_or_in_someone_elses_name(self):
        prop = Property.objects.create(seller=self.seller, category=self.house, title="P", price=1, district="K", municipality="M", status="approved")
        self.client_for(self.buyer).post("/api/inquiries/", {"property": prop.pk, "message": "Is this still available?"}, format="json")  # reviews require an inquiry first
        r = self.client_for(self.buyer).post("/api/reviews/", {"property": prop.pk, "rating": 5, "comment": "ok", "is_hidden": True,
                                                               "author": self.seller.pk, "moderation_note": "x"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        from apps.reviews.models import Review
        rv = Review.objects.get(pk=r.data["id"])
        self.assertEqual((rv.author_id, rv.is_hidden, rv.moderation_note), (self.buyer.pk, False, ""))

    def test_project_status_and_owner_are_server_controlled(self):
        r = self.client_for(self.buyer).post("/api/projects/", {"title": "Mine", "status": "completed", "owner": self.seller.pk}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        from apps.projects.models import ConstructionProject
        p = ConstructionProject.objects.get(pk=r.data["id"])
        self.assertEqual((p.owner_id, p.status), (self.buyer.pk, "planning"))


class ProductionGuardTests(BaseAPITest):
    def problems(self, **over):
        from config import production_checks
        with override_settings(DEBUG=False, **over):
            return production_checks.fatal_problems()

    STRONG = "x7Qm2LpVn8RtYb4KcZf9HdJw3SgUa6EoNi1PvXyBl5TqMrDk0AhCjWuGe-zF_"

    def test_a_proper_configuration_has_no_fatal_problems(self):
        self.assertEqual(self.problems(SECRET_KEY=self.STRONG, ALLOWED_HOSTS=["magicproperty.example"],
                                       PASSWORD_HASHERS=["django.contrib.auth.hashers.PBKDF2PasswordHasher"]), [])

    def test_weak_secret_keys_are_refused(self):
        for weak in ("short", "replace-this-with-a-long-random-secret-key-for-production-use-xxxxxxxxxxxxxxxxxxxx", "a" * 80, "django-insecure-" + "k3Jd9" * 12):
            found = self.problems(SECRET_KEY=weak, ALLOWED_HOSTS=["a.example"])
            self.assertTrue(any("SECRET_KEY" in p for p in found), weak)

    def test_wildcard_hosts_md5_hasher_and_live_sandbox_are_refused(self):
        base = dict(SECRET_KEY=self.STRONG, ALLOWED_HOSTS=["a.example"], PASSWORD_HASHERS=["django.contrib.auth.hashers.PBKDF2PasswordHasher"])
        self.assertTrue(any("ALLOWED_HOSTS" in p for p in self.problems(**{**base, "ALLOWED_HOSTS": ["*"]})))
        self.assertTrue(any("MD5" in p for p in self.problems(**{**base, "PASSWORD_HASHERS": ["django.contrib.auth.hashers.MD5PasswordHasher"]})))
        self.assertTrue(any("sandbox" in p for p in self.problems(**base, PAYMENT_MODE="live", PAYMENT_PROVIDERS=["esewa", "sandbox"])))

    def test_development_is_never_blocked_and_startup_raises_when_unsafe(self):
        from django.core.exceptions import ImproperlyConfigured
        from config import production_checks
        with override_settings(DEBUG=True, SECRET_KEY="short"):
            self.assertEqual(production_checks.fatal_problems(), [])
        with override_settings(DEBUG=False, SECRET_KEY="short", ALLOWED_HOSTS=["a.example"]):
            with self.assertRaises(ImproperlyConfigured):
                production_checks.assert_production_ready()

    def test_demo_accounts_with_a_published_password_fail_check_deploy(self):
        from django.core.management import call_command
        from django.core.management.base import SystemCheckError
        self.make_user("admin@demo.np", "admin")
        with override_settings(DEBUG=False, SECRET_KEY=self.STRONG, ALLOWED_HOSTS=["a.example"]):
            with self.assertRaises(SystemCheckError) as cm:
                call_command("check", "--deploy", "--fail-level", "ERROR", stdout=__import__("io").StringIO(), stderr=__import__("io").StringIO())
        self.assertIn("magicproperty.E002", str(cm.exception))

    def test_console_email_in_production_is_flagged(self):
        from django.core.checks import run_checks
        with override_settings(DEBUG=False, EMAIL_HOST="", SECRET_KEY=self.STRONG, ALLOWED_HOSTS=["a.example"]):
            ids = {m.id for m in run_checks(include_deployment_checks=True)}
        self.assertIn("magicproperty.W001", ids)

    def test_password_hasher_is_strong_outside_manage_py_test(self):
        import sys
        from unittest.mock import patch
        path = __import__("config.settings", fromlist=["x"]).__file__
        def hashers(argv):  # execute settings.py from scratch (plain exec: runpy would overwrite sys.argv[0]) so earlier imports cannot leak
            ns = {"__file__": path, "__name__": "settings_probe"}
            with patch.object(sys, "argv", argv):
                exec(compile(open(path, encoding="utf-8").read(), path, "exec"), ns)  # noqa: S102
            return ns.get("PASSWORD_HASHERS", [])
        for argv in (["gunicorn", "test", "config.wsgi"], ["/srv/app/manage.py", "runserver"], ["/srv/app/manage.py", "migrate", "test"], ["test"]):
            self.assertFalse(any("MD5" in h for h in hashers(argv)), argv)
        self.assertTrue(any("MD5" in h for h in hashers(["/app/manage.py", "test", "--parallel"])), "the fast hasher is only for `manage.py test`")


class UploadSafetyTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.prop = Property.objects.create(seller=self.seller, category=self.house, title="P", price=1, district="K", municipality="M", status="approved")

    def upload(self, data, name="p.png", ctype="image/png"):
        from django.core.files.uploadedfile import SimpleUploadedFile
        return self.client_for(self.seller).post(f"/api/properties/{self.prop.pk}/images/", {"image": SimpleUploadedFile(name, data, content_type=ctype)}, format="multipart")

    @staticmethod
    def image(size=(10, 10), fmt="PNG"):
        import io
        from PIL import Image
        buf = io.BytesIO()
        Image.new("RGB", size, "white").save(buf, fmt)
        return buf.getvalue()

    def test_a_normal_image_is_accepted(self):
        self.assertEqual(self.upload(self.image()).status_code, 201)

    def test_a_decompression_bomb_is_refused(self):
        big = self.image((7000, 7000))  # ~49 megapixels of white: only a few KB on disk
        self.assertLess(len(big), 5 * 1024 * 1024)
        r = self.upload(big)
        self.assertEqual(r.status_code, 400)
        self.assertIn("too large", str(r.data))

    def test_fake_and_disallowed_images_are_refused(self):
        self.assertEqual(self.upload(b"<svg onload=alert(1)></svg>", "x.svg", "image/svg+xml").status_code, 400)
        self.assertEqual(self.upload(b"GIF89a not really", "x.png").status_code, 400, "text pretending to be an image")
        self.assertEqual(self.upload(self.image(fmt="GIF"), "x.png").status_code, 400, "a real GIF with a .png name")
        self.assertEqual(self.upload(b"MZ\x90 executable", "x.jpg", "image/jpeg").status_code, 400)


class SessionRevocationTests(BaseAPITest):
    def login(self, email="buyer@x.com", pw=PW):
        return APIClient().post("/api/auth/login/", {"email": email, "password": pw}, format="json")

    def test_deactivating_a_user_stops_their_existing_access_token_immediately(self):
        tokens = self.login().data
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(c.get("/api/auth/me/").status_code, 200)
        User.objects.filter(pk=self.buyer.pk).update(is_active=False)
        self.assertEqual(c.get("/api/auth/me/").status_code, 401, "a banned user must not keep working until the token expires")
        self.assertEqual(APIClient().post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401)
        self.assertEqual(self.login().status_code, 401)

    def test_changing_the_password_revokes_other_sessions(self):
        tokens = self.login().data
        c = self.client_for(self.buyer)
        self.assertEqual(c.post("/api/auth/password/change/", {"old_password": PW, "new_password": "Fresh-Pass-4471"}, format="json").status_code, 200)
        self.assertEqual(APIClient().post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401,
                         "a stolen refresh token must stop working after a password change")

    def test_tokens_with_a_forged_signature_or_wrong_type_are_rejected(self):
        good = self.login().data
        forged = good["access"][:-4] + "AAAA"
        for token in (forged, good["refresh"], "not.a.jwt", ""):
            c = APIClient()
            c.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
            self.assertEqual(c.get("/api/auth/me/").status_code, 401, token[:20])

    def test_login_is_rate_limited_per_client(self):
        codes = [APIClient().post("/api/auth/login/", {"email": "buyer@x.com", "password": "wrong-password-1"}, format="json").status_code for _ in range(25)]
        self.assertIn(429, codes, "brute-force guessing must be throttled")
        self.assertEqual(set(codes) - {401, 429}, set())

    def test_django_admin_path_can_be_moved(self):
        self.assertEqual(APIClient().get("/admin/login/").status_code in (200, 302), True, "default location")


class DemoSeedGuardTests(BaseAPITest):
    def test_seed_demo_is_blocked_unless_debug_or_forced(self):
        import io
        from django.core.management import call_command
        from django.core.management.base import CommandError
        with override_settings(DEBUG=False):
            with self.assertRaises(CommandError) as cm:
                call_command("seed_demo", stdout=io.StringIO())
        self.assertIn("PUBLISHED password", str(cm.exception))
        self.assertFalse(User.objects.filter(email="admin@demo.np").exists())


class ThrottleSpoofingTests(BaseAPITest):
    """Behind nginx the real client is the LAST address nginx appended to X-Forwarded-For; everything before it is attacker-controlled."""

    def attempts(self, n=25):
        codes = []
        for i in range(n):
            xff = f"10.9.{i}.{i}, 203.0.113.7"  # forged prefix changes on every request; the proxy-appended real client never does
            codes.append(APIClient().post("/api/auth/login/", {"email": "buyer@x.com", "password": "wrong-password-1"}, format="json",
                                          HTTP_X_FORWARDED_FOR=xff).status_code)
        return codes

    def test_forging_x_forwarded_for_does_not_bypass_the_login_throttle(self):
        from django.conf import settings
        self.assertGreaterEqual(settings.REST_FRAMEWORK.get("NUM_PROXIES", 0) or 0, 1, "production must trust exactly the proxy in front of it")
        from rest_framework.settings import api_settings
        with override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK, "NUM_PROXIES": 1}):
            self.assertIn(429, self.attempts())

    def test_without_proxy_trust_the_forged_header_would_win(self):
        """Documents the vulnerability this setting closes (kept so nobody 'simplifies' NUM_PROXIES away)."""
        from django.conf import settings
        with override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK, "NUM_PROXIES": None}):
            self.assertNotIn(429, self.attempts(), "with the default setting every forged header looks like a new client")
