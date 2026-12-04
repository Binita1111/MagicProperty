from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.categories.models import Category
from apps.properties.models import FavoriteProperty, Property
from apps.recommendations.engine import PropertyRecommender
from apps.reviews.models import Review
from apps.services.models import ServiceListing, ServiceLocation, ServiceProvider


class PropertyRecTests(BaseAPITest):
    def mk(self, title, seller=None, **kw):
        d = dict(seller=seller or self.seller, category=self.house, title=title, price=5_000_000,
                 district="Kathmandu", municipality="M", bedrooms=3, status="approved")
        d.update(kw)
        return Property.objects.create(**d)

    def get(self, qs="", user=None):
        c = self.client_for(user) if user else APIClient()
        return c.get("/api/recommendations/properties/" + qs)

    def test_cold_start_returns_listings_with_disclaimer(self):
        self.mk("A")
        r = self.get()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["count"], 1)
        self.assertIn("not financial", r.data["disclaimer"])
        self.assertEqual(r.data["results"][0]["reasons"], ["Recently listed"])

    def test_excludes_unavailable_and_own(self):
        self.mk("pending", status="pending")
        self.mk("rejected", status="rejected")
        self.mk("inactive", status="inactive")
        self.mk("sold", status="sold")
        self.mk("own", seller=self.buyer)
        ok = self.mk("ok")
        r = self.get(user=self.buyer)
        self.assertEqual([x["property"]["id"] for x in r.data["results"]], [ok.id])

    def test_scoring_orders_by_match_and_explains(self):
        good = self.mk("good", district="Lalitpur", price=4_000_000, features=["parking", "garden"])
        self.mk("far", district="Pokhara", price=90_000_000, bedrooms=1)
        r = self.get("?district=Lalitpur&min_price=3000000&max_price=5000000&bedrooms=3&features=parking,garden")
        self.assertEqual(r.data["count"], 1)  # explicit district is a hard filter
        top = r.data["results"][0]
        self.assertEqual(top["property"]["id"], good.id)
        self.assertGreaterEqual(top["score"], 25 + 10 + 5)
        self.assertTrue(any("Within your price" in x for x in top["reasons"]))

    def test_price_preference_ranks_within_budget_first(self):
        cheap = self.mk("cheap", price=1_000_000)
        mid = self.mk("mid", price=5_000_000)
        r = self.get("?min_price=4500000&max_price=5500000")
        ids = [x["property"]["id"] for x in r.data["results"]]
        self.assertEqual(ids[0], mid.id)

    def test_learns_from_favorites(self):
        land = Category.objects.create(name="Land", slug="land", kind="property_type")
        liked = self.mk("liked", category=land, district="Bhaktapur", price=2_000_000)
        FavoriteProperty.objects.create(user=self.buyer, property=liked)
        similar = self.mk("similar", category=land, district="Bhaktapur", price=2_200_000)
        other = self.mk("other", district="Pokhara", price=50_000_000)
        r = self.get(user=self.buyer)
        self.assertEqual(r.data["results"][0]["property"]["id"], similar.id)
        self.assertGreater(r.data["results"][0]["score"], r.data["results"][-1]["score"])

    def test_invalid_params_and_limit(self):
        self.assertEqual(self.get("?min_price=9&max_price=1").status_code, 400)
        self.assertEqual(self.get("?limit=0").status_code, 400)
        self.assertEqual(self.get("?bedrooms=abc").status_code, 400)
        for i in range(5):
            self.mk(f"p{i}")
        self.assertEqual(self.get("?limit=2").data["count"], 2)

    def test_engine_is_swappable(self):
        from django.test import override_settings
        with override_settings(PROPERTY_RECOMMENDER="apps.recommendations.engine.PropertyRecommender"):
            from apps.recommendations.engine import get_property_recommender
            self.assertIsInstance(get_property_recommender(), PropertyRecommender)


class ProviderRecTests(BaseAPITest):
    def mkp(self, email, exp, district, verified=False):
        u = self.make_user(email, "provider")
        p = ServiceProvider.objects.create(user=u, display_name=email, experience_years=exp, is_verified=verified)
        p.categories.add(self.mason)
        ServiceLocation.objects.create(provider=p, district=district)
        ServiceListing.objects.create(provider=p, category=self.mason, title="Work")
        return p

    def test_ranking_and_filters(self):
        veteran = self.mkp("vet@x.com", 15, "Kathmandu", verified=True)
        junior = self.mkp("jr@x.com", 1, "Kathmandu")
        away = self.mkp("away@x.com", 15, "Pokhara")
        r = APIClient().get(f"/api/recommendations/providers/?category={self.mason.id}&district=Kathmandu")
        ids = [x["provider"]["id"] for x in r.data["results"]]
        self.assertEqual(ids, [veteran.id, junior.id])
        self.assertIn("Verified by Magic Property", r.data["results"][0]["reasons"])
        r = APIClient().get("/api/recommendations/providers/?min_experience=10")
        self.assertEqual(len(r.data["results"]), 2)

    def test_ratings_boost_and_own_profile_excluded(self):
        a = self.mkp("a@x.com", 5, "Kathmandu")
        b = self.mkp("b@x.com", 5, "Kathmandu")
        for i in range(10):
            Review.objects.create(author=self.make_user(f"r{i}@x.com"), provider=a, rating=5)
        r = APIClient().get("/api/recommendations/providers/")
        self.assertEqual(r.data["results"][0]["provider"]["id"], a.id)
        r = self.client_for(a.user).get("/api/recommendations/providers/")
        self.assertNotIn(a.id, [x["provider"]["id"] for x in r.data["results"]])

    def test_inactive_provider_user_excluded_and_empty_ok(self):
        p = self.mkp("gone@x.com", 5, "Kathmandu")
        p.user.is_active = False
        p.user.save()
        r = APIClient().get("/api/recommendations/providers/")
        self.assertEqual(r.data["count"], 0)
