from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest


class ServiceTests(BaseAPITest):
    def make_profile(self, user=None, **kw):
        d = {"display_name": "Ram Mistri", "experience_years": 8, "categories": [self.mason.id],
             "locations": [{"district": "Kathmandu", "municipality": "Tokha"}]}
        d.update(kw)
        return (self.client_for(user or self.provider_user)).post("/api/services/providers/", d, format="json")

    def test_provider_profile_rules(self):
        r = self.make_profile(is_verified=True)
        self.assertEqual(r.status_code, 201)
        self.assertFalse(r.data["is_verified"])  # verification is separate from publication
        self.assertEqual(APIClient().get("/api/services/providers/").data["count"], 1)
        self.assertEqual(self.make_profile().status_code, 400)  # one profile per user
        self.assertEqual(self.make_profile(self.buyer).status_code, 403)
        self.assertEqual(self.make_profile(self.seller).status_code, 403)

    def test_inactive_categories_cannot_be_assigned(self):
        from apps.categories.models import Category

        inactive_provider_type = Category.objects.create(
            name="Inactive trade", slug="inactive-trade", kind="provider_type", is_active=False
        )
        self.assertEqual(
            self.make_profile(categories=[inactive_provider_type.id]).status_code,
            400,
        )

        profile = self.make_profile()
        self.assertEqual(profile.status_code, 201, profile.data)
        listing_client = self.client_for(self.provider_user)
        inactive_material = Category.objects.create(
            name="Old Brick", slug="old-brick", kind="material", is_active=False
        )
        active_material = Category.objects.create(
            name="Cement", slug="cement", kind="material", is_active=True
        )
        inactive_listing = listing_client.post(
            "/api/services/listings/",
            {"category": inactive_material.id, "title": "Old bricks"},
            format="json",
        )
        self.assertEqual(inactive_listing.status_code, 400)
        active_listing = listing_client.post(
            "/api/services/listings/",
            {"category": active_material.id, "title": "Cement work"},
            format="json",
        )
        self.assertEqual(active_listing.status_code, 201, active_listing.data)

    def test_only_owner_edits_and_admin_verifies(self):
        pid = self.make_profile().data["id"]
        other = self.make_user("pro2@x.com", "provider")
        c2 = self.client_for(other)
        self.assertEqual(c2.patch(f"/api/services/providers/{pid}/", {"bio": "x"}, format="json").status_code, 403)
        self.assertEqual(self.client_for(self.provider_user).post(f"/api/services/providers/{pid}/verify/").status_code, 403)
        r = self.client_for(self.admin).post(f"/api/services/providers/{pid}/verify/")
        self.assertTrue(r.data["is_verified"])

    def test_search_filter(self):
        self.make_profile()
        other = self.make_user("pro2@x.com", "provider")
        self.make_profile(other, display_name="Sita Builders", experience_years=2,
                          locations=[{"district": "Pokhara"}])
        q = lambda s: APIClient().get("/api/services/providers/" + s).data["count"]
        self.assertEqual(q(""), 2)
        self.assertEqual(q("?district=pokhara"), 1)
        self.assertEqual(q("?min_experience=5"), 1)
        self.assertEqual(q(f"?category={self.mason.id}"), 2)
        self.assertEqual(q("?search=sita"), 1)

    def test_deactivated_provider_and_listings_are_hidden_and_unrequestable(self):
        profile = self.make_profile()
        self.assertEqual(profile.status_code, 201, profile.data)
        listing = self.client_for(self.provider_user).post(
            "/api/services/listings/",
            {"category": self.mason.id, "title": "Painting"},
            format="json",
        )
        self.assertEqual(listing.status_code, 201, listing.data)

        self.provider_user.is_active = False
        self.provider_user.save(update_fields=["is_active"])

        public = APIClient()
        self.assertEqual(public.get("/api/services/providers/").data["count"], 0)
        self.assertEqual(public.get("/api/services/listings/").data["count"], 0)
        self.assertEqual(self.client_for(self.admin).get("/api/services/providers/").data["count"], 1)

        buyer_response = self.client_for(self.buyer).post(
            "/api/services/requests/",
            {"listing": listing.data["id"], "message": "Please contact me."},
            format="json",
        )
        self.assertEqual(buyer_response.status_code, 400)

    def test_listing_and_request_flow(self):
        self.make_profile()
        pc = self.client_for(self.provider_user)
        r = pc.post("/api/services/listings/", {
            "category": self.mason.id,
            "title": "Brick work",
            "price_from": "1500",
            "is_active": False,
        }, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertTrue(r.data["is_active"], "new service listings are published automatically")
        self.assertEqual(APIClient().get("/api/services/listings/").data["count"], 1)
        lid = r.data["id"]
        self.assertEqual(self.client_for(self.buyer).post("/api/services/listings/", {"category": self.mason.id, "title": "x"}, format="json").status_code, 403)
        b = self.client_for(self.buyer)
        r = b.post("/api/services/requests/", {"listing": lid, "message": "Need a wall built"}, format="json")
        self.assertEqual(r.status_code, 201)
        rid = r.data["id"]
        self.assertEqual(pc.get("/api/services/requests/").data["count"], 1)
        self.assertEqual(self.client_for(self.seller).get("/api/services/requests/").data["count"], 0)
        self.assertEqual(b.post(f"/api/services/requests/{rid}/set-status/", {"status": "accepted"}, format="json").status_code, 403)
        self.assertEqual(pc.post(f"/api/services/requests/{rid}/set-status/", {"status": "accepted"}, format="json").data["status"], "accepted")
        self.assertEqual(pc.post(f"/api/services/requests/{rid}/set-status/", {"status": "cancelled"}, format="json").status_code, 403)
        self.assertEqual(b.post(f"/api/services/requests/{rid}/set-status/", {"status": "cancelled"}, format="json").data["status"], "cancelled")
        self.assertEqual(b.post(f"/api/services/requests/{rid}/set-status/", {"status": "cancelled"}, format="json").status_code, 400)
        self.assertEqual(pc.post("/api/services/requests/", {"listing": lid, "message": "me"}, format="json").status_code, 400)


class ServiceFrontendFieldTests(BaseAPITest):
    """Fields the web frontend relies on to build feed cards."""

    def setUp(self):
        super().setUp()
        self.pid = self.client_for(self.provider_user).post(
            "/api/services/providers/",
            {"display_name": "Ram Mistri", "experience_years": 3, "categories": [self.mason.id]},
            format="json",
        ).data["id"]

    def test_listing_exposes_created_at_and_names(self):
        from apps.categories.models import Category

        cement = Category.objects.create(name="Cement", slug="cement-x", kind="material")
        r = self.client_for(self.provider_user).post(
            "/api/services/listings/", {"category": cement.id, "title": "Cement supply"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(r.data["created_at"])
        self.assertEqual(r.data["category_name"], "Cement")
        self.assertEqual(r.data["provider_user"], self.provider_user.id)
        self.assertFalse(r.data["provider_verified"])

    def test_provider_user_is_read_only_and_mine_filter_works(self):
        c = self.client_for(self.provider_user)
        r = c.patch(f"/api/services/providers/{self.pid}/", {"user": self.buyer.id}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["user"], self.provider_user.id)
        mine = c.get("/api/services/providers/?mine=true").data["results"]
        self.assertEqual([p["id"] for p in mine], [self.pid])
        other = self.client_for(self.buyer).get("/api/services/providers/?mine=true").data["results"]
        self.assertEqual(other, [])
