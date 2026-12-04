from django.db import IntegrityError, transaction
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.inquiries.models import PropertyInquiry
from apps.properties.models import Property
from apps.reviews.models import Review
from apps.reviews.services import rating_summary
from apps.services.models import ServiceListing, ServiceProvider, ServiceRequest


class ReviewTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.prop = Property.objects.create(seller=self.seller, category=self.house, title="P", price=1,
                                            district="K", municipality="M", status="approved")
        self.provider = ServiceProvider.objects.create(user=self.provider_user, display_name="Ram")
        self.listing = ServiceListing.objects.create(provider=self.provider, category=self.mason, title="Walls")

    def review_property(self, user=None, **kw):
        body = {"property": self.prop.id, "rating": 4, "comment": "Good"}
        body.update(kw)
        return self.client_for(user or self.buyer).post("/api/reviews/", body, format="json")

    def test_model_constraints(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Review.objects.create(author=self.buyer, rating=3)  # no target
        with self.assertRaises(IntegrityError), transaction.atomic():
            Review.objects.create(author=self.buyer, property=self.prop, provider=self.provider, rating=3)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Review.objects.create(author=self.buyer, property=self.prop, rating=9)

    def test_property_review_requires_inquiry(self):
        self.assertEqual(self.review_property().status_code, 400)
        PropertyInquiry.objects.create(property=self.prop, buyer=self.buyer, message="hi")
        r = self.review_property()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.review_property().status_code, 400)  # duplicate

    def test_validation_rules(self):
        PropertyInquiry.objects.create(property=self.prop, buyer=self.buyer, message="hi")
        for bad in (0, 6, "x"):
            self.assertEqual(self.review_property(rating=bad).status_code, 400)
        self.assertEqual(self.client_for(self.buyer).post("/api/reviews/", {"rating": 3}, format="json").status_code, 400)
        self.assertEqual(self.client_for(self.buyer).post("/api/reviews/", {"property": self.prop.id, "provider": self.provider.id, "rating": 3}, format="json").status_code, 400)
        self.assertEqual(APIClient().post("/api/reviews/", {"property": self.prop.id, "rating": 3}, format="json").status_code, 401)
        self.assertEqual(self.review_property(user=self.seller).status_code, 400)  # own listing

    def test_unapproved_property_not_reviewable(self):
        PropertyInquiry.objects.create(property=self.prop, buyer=self.buyer, message="hi")
        Property.objects.filter(pk=self.prop.pk).update(status="pending")
        self.assertEqual(self.review_property().status_code, 400)

    def test_provider_review_requires_completed_request(self):
        body = {"provider": self.provider.id, "rating": 5}
        c = self.client_for(self.buyer)
        req = ServiceRequest.objects.create(requester=self.buyer, listing=self.listing, message="m")
        self.assertEqual(c.post("/api/reviews/", body, format="json").status_code, 400)
        ServiceRequest.objects.filter(pk=req.pk).update(status="completed")
        self.assertEqual(c.post("/api/reviews/", body, format="json").status_code, 201)
        self.assertEqual(self.client_for(self.provider_user).post("/api/reviews/", body, format="json").status_code, 400)

    def test_rating_summary_is_calculated_once_per_instance(self):
        with self.assertNumQueries(1):
            first = rating_summary(self.provider)
            second = rating_summary(self.provider)
        self.assertEqual(first, second)
        self.assertEqual(first["review_count"], 0)

    def test_duplicate_provider_review_is_rejected(self):
        ServiceRequest.objects.create(
            requester=self.buyer,
            listing=self.listing,
            message="Completed work",
            status=ServiceRequest.Status.COMPLETED,
        )
        body = {"provider": self.provider.id, "rating": 5, "comment": "Excellent work"}
        client = self.client_for(self.buyer)
        first = client.post("/api/reviews/", body, format="json")
        self.assertEqual(first.status_code, 201, first.data)
        duplicate = client.post("/api/reviews/", body, format="json")
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(Review.objects.filter(author=self.buyer, provider=self.provider).count(), 1)

    def test_hidden_provider_reviews_do_not_affect_public_rating(self):
        ServiceRequest.objects.create(
            requester=self.buyer,
            listing=self.listing,
            message="Completed work",
            status=ServiceRequest.Status.COMPLETED,
        )
        created = self.client_for(self.buyer).post(
            "/api/reviews/", {"provider": self.provider.id, "rating": 5}, format="json"
        )
        self.assertEqual(created.status_code, 201, created.data)

        hidden = self.client_for(self.admin).post(
            f"/api/reviews/{created.data['id']}/hide/", {"note": "moderation test"}, format="json"
        )
        self.assertEqual(hidden.status_code, 200)
        provider_data = APIClient().get(f"/api/services/providers/{self.provider.id}/").data
        self.assertIsNone(provider_data["rating_avg"])
        self.assertEqual(provider_data["review_count"], 0)

    def test_average_and_count_shown(self):
        for i, (email, rating) in enumerate([("a@x.com", 5), ("b@x.com", 2), ("c@x.com", 5)]):
            u = self.make_user(email)
            PropertyInquiry.objects.create(property=self.prop, buyer=u, message="hi")
            self.review_property(user=u, rating=rating)
        d = APIClient().get(f"/api/properties/{self.prop.id}/").data
        self.assertEqual((d["rating_avg"], d["review_count"]), (4.0, 3))
        self.assertEqual(APIClient().get("/api/reviews/?property=%d" % self.prop.id).data["count"], 3)
        p = APIClient().get(f"/api/services/providers/{self.provider.id}/").data
        self.assertEqual((p["rating_avg"], p["review_count"]), (None, 0))

    def test_edit_delete_own_only(self):
        PropertyInquiry.objects.create(property=self.prop, buyer=self.buyer, message="hi")
        rid = self.review_property().data["id"]
        other = self.make_user("o@x.com")
        self.assertEqual(self.client_for(other).patch(f"/api/reviews/{rid}/", {"rating": 1}, format="json").status_code, 403)
        self.assertEqual(self.client_for(other).delete(f"/api/reviews/{rid}/").status_code, 403)
        c = self.client_for(self.buyer)
        self.assertEqual(c.patch(f"/api/reviews/{rid}/", {"rating": 2, "comment": "meh"}, format="json").data["rating"], 2)
        self.assertEqual(c.patch(f"/api/reviews/{rid}/", {"property": 999}, format="json").status_code, 400)
        self.assertEqual(c.delete(f"/api/reviews/{rid}/").status_code, 204)

    def test_moderation(self):
        PropertyInquiry.objects.create(property=self.prop, buyer=self.buyer, message="hi")
        rid = self.review_property().data["id"]
        self.assertEqual(self.client_for(self.buyer).post(f"/api/reviews/{rid}/hide/").status_code, 403)
        a = self.client_for(self.admin)
        self.assertTrue(a.post(f"/api/reviews/{rid}/hide/", {"note": "abusive"}, format="json").data["is_hidden"])
        self.assertEqual(APIClient().get("/api/reviews/").data["count"], 0)
        self.assertEqual(APIClient().get(f"/api/properties/{self.prop.id}/").data["review_count"], 0)
        self.assertEqual(self.client_for(self.buyer).get("/api/reviews/").data["count"], 1)  # author still sees it
        self.assertFalse(a.post(f"/api/reviews/{rid}/unhide/").data["is_hidden"])
        self.assertEqual(a.delete(f"/api/reviews/{rid}/").status_code, 204)

    def test_review_notifies_owner(self):
        PropertyInquiry.objects.create(property=self.prop, buyer=self.buyer, message="hi")
        self.review_property()
        self.assertEqual(self.seller.notifications.filter(kind="new_review").count(), 1)
