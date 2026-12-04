from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.inquiries.models import PropertyInquiry
from apps.notifications.models import Notification
from apps.properties.models import Property


class InquiryTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.prop = Property.objects.create(
            seller=self.seller,
            category=self.house,
            title="Inquiry Test House",
            price="9500000",
            district="Kathmandu",
            municipality="Budhanilkantha",
            status=Property.Status.APPROVED,
        )
        self.buyer_client = self.client_for(self.buyer)
        self.seller_client = self.client_for(self.seller)
        self.other_client = self.client_for(self.seller2)

    def create_inquiry(self, client=None, **overrides):
        payload = {
            "property": self.prop.id,
            "message": "I am interested in this property.",
            "contact_phone": "9800000000",
        }
        payload.update(overrides)
        return (client or self.buyer_client).post("/api/inquiries/", payload, format="json")

    def test_buyer_can_create_inquiry_and_seller_is_notified(self):
        response = self.create_inquiry()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["status"], PropertyInquiry.Status.NEW)
        self.assertEqual(PropertyInquiry.objects.filter(buyer=self.buyer).count(), 1)
        self.assertEqual(
            self.seller.notifications.filter(kind=Notification.Kind.NEW_INQUIRY).count(), 1
        )

    def test_anonymous_user_cannot_create_or_list_inquiries(self):
        client = APIClient()
        self.assertEqual(self.create_inquiry(client=client).status_code, 401)
        self.assertEqual(client.get("/api/inquiries/").status_code, 401)

    def test_users_only_see_inquiries_they_sent_or_received(self):
        response = self.create_inquiry()
        self.assertEqual(response.status_code, 201, response.data)
        inquiry_id = response.data["id"]

        self.assertEqual(self.buyer_client.get("/api/inquiries/").data["count"], 1)
        self.assertEqual(self.seller_client.get("/api/inquiries/").data["count"], 1)
        self.assertEqual(self.other_client.get("/api/inquiries/").data["count"], 0)
        self.assertEqual(self.other_client.get(f"/api/inquiries/{inquiry_id}/").status_code, 404)

    def test_received_and_sent_boxes_are_scoped(self):
        response = self.create_inquiry()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.buyer_client.get("/api/inquiries/?box=sent").data["count"], 1)
        self.assertEqual(self.buyer_client.get("/api/inquiries/?box=received").data["count"], 0)
        self.assertEqual(self.seller_client.get("/api/inquiries/?box=received").data["count"], 1)
        self.assertEqual(self.seller_client.get("/api/inquiries/?box=sent").data["count"], 0)

    def test_seller_can_respond_and_buyer_is_notified(self):
        created = self.create_inquiry()
        self.assertEqual(created.status_code, 201, created.data)
        inquiry_id = created.data["id"]

        response = self.seller_client.post(
            f"/api/inquiries/{inquiry_id}/respond/",
            {"response": "Yes, the property is available."},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], PropertyInquiry.Status.RESPONDED)
        self.assertEqual(response.data["response"], "Yes, the property is available.")
        self.assertEqual(
            self.buyer.notifications.filter(kind=Notification.Kind.INQUIRY_RESPONSE).count(), 1
        )

    def test_non_owner_cannot_respond(self):
        created = self.create_inquiry()
        self.assertEqual(created.status_code, 201, created.data)
        response = self.other_client.post(
            f"/api/inquiries/{created.data['id']}/respond/",
            {"response": "Unauthorized response"},
            format="json",
        )
        # The queryset hides inquiries from unrelated users, returning 404.
        self.assertEqual(response.status_code, 404)

    def test_buyer_or_seller_can_close_inquiry(self):
        created = self.create_inquiry()
        self.assertEqual(created.status_code, 201, created.data)
        inquiry_id = created.data["id"]

        response = self.buyer_client.post(f"/api/inquiries/{inquiry_id}/close/")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["status"], PropertyInquiry.Status.CLOSED)

    def test_other_user_cannot_close_inquiry(self):
        created = self.create_inquiry()
        self.assertEqual(created.status_code, 201, created.data)
        response = self.other_client.post(f"/api/inquiries/{created.data['id']}/close/")
        # The queryset hides inquiries from unrelated users, returning 404.
        self.assertEqual(response.status_code, 404)

    def test_closed_inquiry_cannot_receive_response_or_reopen(self):
        created = self.create_inquiry()
        self.assertEqual(created.status_code, 201, created.data)
        inquiry_id = created.data["id"]

        closed = self.buyer_client.post(f"/api/inquiries/{inquiry_id}/close/")
        self.assertEqual(closed.status_code, 200, closed.data)

        response = self.seller_client.post(
            f"/api/inquiries/{inquiry_id}/respond/",
            {"response": "This response must be rejected."},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

        inquiry = PropertyInquiry.objects.get(pk=inquiry_id)
        self.assertEqual(inquiry.status, PropertyInquiry.Status.CLOSED)
        self.assertEqual(inquiry.response, "")
        self.assertIsNone(inquiry.responded_at)
        self.assertEqual(
            self.buyer.notifications.filter(kind=Notification.Kind.INQUIRY_RESPONSE).count(), 0
        )

    def test_seller_cannot_inquire_about_own_property(self):
        response = self.create_inquiry(client=self.seller_client)
        self.assertEqual(response.status_code, 400)

    def test_unapproved_property_cannot_receive_inquiry(self):
        Property.objects.filter(pk=self.prop.pk).update(status=Property.Status.PENDING)
        response = self.create_inquiry()
        self.assertEqual(response.status_code, 400)
