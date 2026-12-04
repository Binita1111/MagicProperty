from django.db import IntegrityError  # noqa: F401
from django.test import override_settings
from django.core import mail
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.notifications.models import Notification
from apps.notifications.services import notify
from apps.properties.models import Property


class NotificationAPITests(BaseAPITest):
    def test_service_creates_row_and_inactive_user_skipped(self):
        n = notify(self.buyer, "system", "Hello", "x", related=("property", 3))
        self.assertEqual((n.related_type, n.related_id, n.is_read), ("property", 3, False))
        self.buyer.is_active = False
        self.assertIsNone(notify(self.buyer, "system", "Hi"))

    def test_auth_required_and_isolation(self):
        n = notify(self.buyer, "system", "Private")
        self.assertEqual(APIClient().get("/api/notifications/").status_code, 401)
        other = self.client_for(self.seller)
        self.assertEqual(other.get("/api/notifications/").data["count"], 0)
        self.assertEqual(other.get(f"/api/notifications/{n.id}/").status_code, 404)
        self.assertEqual(other.post(f"/api/notifications/{n.id}/read/").status_code, 404)
        self.assertEqual(other.delete(f"/api/notifications/{n.id}/").status_code, 404)
        self.assertTrue(Notification.objects.filter(pk=n.id).exists())

    def test_read_unread_delete(self):
        a, b = notify(self.buyer, "system", "A"), notify(self.buyer, "system", "B")
        c = self.client_for(self.buyer)
        self.assertEqual(c.get("/api/notifications/unread-count/").data["unread"], 2)
        self.assertTrue(c.post(f"/api/notifications/{a.id}/read/").data["is_read"])
        self.assertEqual(c.get("/api/notifications/?is_read=false").data["count"], 1)
        self.assertEqual(c.post("/api/notifications/read-all/").data["marked_read"], 1)
        self.assertEqual(c.get("/api/notifications/unread-count/").data["unread"], 0)
        self.assertEqual(c.delete(f"/api/notifications/{b.id}/").status_code, 204)
        self.assertEqual(c.get("/api/notifications/").data["count"], 1)

    @override_settings(NOTIFICATION_EXTRA_CHANNELS=["apps.notifications.channels.EmailChannel"])
    def test_extra_channel_email(self):
        notify(self.buyer, "system", "Emailed")
        self.assertEqual(len(mail.outbox), 1)

    @override_settings(NOTIFICATION_EXTRA_CHANNELS=["does.not.Exist"])
    def test_broken_channel_does_not_break_caller(self):
        with self.assertLogs("apps.notifications.services", level="ERROR"):
            self.assertIsNotNone(notify(self.buyer, "system", "Still saved"))


class NotificationTriggerTests(BaseAPITest):
    """Each business event should notify the right person."""

    def setUp(self):
        super().setUp()
        self.prop = Property.objects.create(seller=self.seller, category=self.house, title="P", price=1,
                                            district="K", municipality="M")

    def kinds(self, user):
        return list(Notification.objects.filter(user=user).values_list("kind", flat=True))

    def test_property_approval_and_rejection(self):
        a = self.client_for(self.admin)
        a.post(f"/api/properties/{self.prop.id}/approve/")
        a.post(f"/api/properties/{self.prop.id}/reject/", {"reason": "bad"}, format="json")
        self.assertEqual(sorted(self.kinds(self.seller)), ["property_approved", "property_rejected"])

    def test_inquiry_flow(self):
        Property.objects.filter(pk=self.prop.pk).update(status="approved")
        r = self.client_for(self.buyer).post("/api/inquiries/", {"property": self.prop.id, "message": "hi"}, format="json")
        self.assertEqual(self.kinds(self.seller), ["new_inquiry"])
        self.client_for(self.seller).post(f"/api/inquiries/{r.data['id']}/respond/", {"response": "ok"}, format="json")
        self.assertEqual(self.kinds(self.buyer), ["inquiry_response"])

    def test_service_request_flow_and_verify(self):
        c = self.client_for(self.provider_user)
        pid = c.post("/api/services/providers/", {"display_name": "P", "categories": [self.mason.id]}, format="json").data["id"]
        lid = c.post("/api/services/listings/", {"category": self.mason.id, "title": "T"}, format="json").data["id"]
        rid = self.client_for(self.buyer).post("/api/services/requests/", {"listing": lid, "message": "m"}, format="json").data["id"]
        self.assertEqual(self.kinds(self.provider_user), ["service_request"])
        c.post(f"/api/services/requests/{rid}/set-status/", {"status": "accepted"}, format="json")
        self.assertEqual(self.kinds(self.buyer), ["service_request_update"])
        self.client_for(self.admin).post(f"/api/services/providers/{pid}/verify/")
        self.assertIn("account", self.kinds(self.provider_user))

    def test_account_updates(self):
        self.client_for(self.buyer).post("/api/auth/password/change/", {"old_password": "Str0ng-Pass-9271", "new_password": "An0ther-Pass-5513"}, format="json")
        self.assertEqual(self.kinds(self.buyer), ["account"])
        self.client_for(self.admin).patch(f"/api/admin/users/{self.seller.id}/", {"role": "buyer"}, format="json")
        self.assertEqual(self.kinds(self.seller), ["account"])
