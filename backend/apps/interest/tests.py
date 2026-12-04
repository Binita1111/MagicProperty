from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APITestCase

from .models import InterestRegistration

User = get_user_model()


class InterestRegistrationTests(APITestCase):
    def test_visitor_can_submit_interest(self):
        response = self.client.post(
            "/api/interest/",
            {
                "full_name": "Binita Gautam",
                "email": "binita@example.com",
                "phone": "9800000000",
                "role": "investor",
                "location": "Kathmandu",
                "message": "Interested in property investment opportunities.",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(InterestRegistration.objects.count(), 1)
        registration = InterestRegistration.objects.get()
        self.assertEqual(registration.status, InterestRegistration.Status.NEW)
        self.assertIsNone(registration.submitted_by)

    def test_invalid_email_and_role_are_rejected(self):
        payload = {"full_name": "Test Person", "email": "not-an-email", "role": "unknown"}
        response = self.client.post("/api/interest/", payload, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(InterestRegistration.objects.count(), 0)

    def test_visitor_cannot_read_registrations(self):
        response = self.client.get("/api/interest/")
        self.assertIn(response.status_code, (401, 403))

    def test_admin_can_list_and_update_registration_status(self):
        registration = InterestRegistration.objects.create(
            full_name="Test Person", email="person@example.com", role="buyer"
        )
        admin = User.objects.create_user(
            email="admin@example.com", password="Strong-pass-123", role="admin", is_staff=True
        )
        client = APIClient()
        client.force_authenticate(admin)
        listing = client.get("/api/interest/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.data["count"], 1)
        updated = client.patch(
            f"/api/interest/{registration.id}/", {"status": "contacted"}, format="json"
        )
        self.assertEqual(updated.status_code, 200, updated.data)
        registration.refresh_from_db()
        self.assertEqual(registration.status, InterestRegistration.Status.CONTACTED)
