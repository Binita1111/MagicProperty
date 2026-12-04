from django.core import mail
from rest_framework.test import APIClient

from .base import PW, BaseAPITest, User


class AuthTests(BaseAPITest):
    def test_register_and_login(self):
        c = APIClient()
        r = c.post("/api/auth/register/", {"email": "New@X.com", "password": PW, "role": "seller"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertNotIn("password", r.data)
        r = c.post("/api/auth/login/", {"email": "new@x.com", "password": PW}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertIn("access", r.data)

    def test_cannot_register_as_admin(self):
        r = APIClient().post("/api/auth/register/", {"email": "h@x.com", "password": PW, "role": "admin"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = APIClient().post("/api/auth/register/", {"email": "h@x.com", "password": PW, "is_staff": True}, format="json")
        self.assertFalse(User.objects.get(email="h@x.com").is_staff)

    def test_weak_and_duplicate_password_email(self):
        c = APIClient()
        self.assertEqual(c.post("/api/auth/register/", {"email": "a@x.com", "password": "123"}, format="json").status_code, 400)
        self.assertEqual(c.post("/api/auth/register/", {"email": "seller@x.com", "password": PW}, format="json").status_code, 400)

    def test_wrong_password_rejected(self):
        r = APIClient().post("/api/auth/login/", {"email": "seller@x.com", "password": "nope"}, format="json")
        self.assertEqual(r.status_code, 401)

    def test_me_requires_auth_and_cannot_change_role(self):
        self.assertEqual(APIClient().get("/api/auth/me/").status_code, 401)
        c = self.client_for(self.buyer)
        r = c.patch("/api/auth/me/", {"first_name": "Ram", "role": "admin", "profile": {"district": "Lalitpur"}}, format="json")
        self.assertEqual(r.status_code, 200)
        self.buyer.refresh_from_db()
        self.assertEqual(self.buyer.role, "buyer")
        self.assertEqual(self.buyer.profile.district, "Lalitpur")

    def test_logout_blacklists_refresh_token(self):
        c = APIClient()
        tokens = c.post("/api/auth/login/", {"email": "buyer@x.com", "password": PW}, format="json").data
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(c.post("/api/auth/logout/", {"refresh": tokens["refresh"]}, format="json").status_code, 204)
        r = APIClient().post("/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 401)

    def test_user_cannot_logout_another_users_refresh_token(self):
        other = self.make_user("other-user@x.com")
        token_response = APIClient().post(
            "/api/auth/login/", {"email": other.email, "password": PW}, format="json"
        )
        self.assertEqual(token_response.status_code, 200)

        attacker = APIClient()
        own_tokens = attacker.post(
            "/api/auth/login/", {"email": self.buyer.email, "password": PW}, format="json"
        ).data
        attacker.credentials(HTTP_AUTHORIZATION=f"Bearer {own_tokens['access']}")

        attempt = attacker.post(
            "/api/auth/logout/", {"refresh": token_response.data["refresh"]}, format="json"
        )
        self.assertEqual(attempt.status_code, 400)

        # The real owner can still use the refresh token; it was not blacklisted.
        refresh = APIClient().post(
            "/api/auth/token/refresh/", {"refresh": token_response.data["refresh"]}, format="json"
        )
        self.assertEqual(refresh.status_code, 200)

    def test_change_password(self):
        tokens = APIClient().post(
            "/api/auth/login/", {"email": self.buyer.email, "password": PW}, format="json"
        ).data
        c = self.client_for(self.buyer)
        self.assertEqual(c.post("/api/auth/password/change/", {"old_password": "bad", "new_password": "An0ther-Pass-5513"}, format="json").status_code, 400)
        self.assertEqual(c.post("/api/auth/password/change/", {"old_password": PW, "new_password": "An0ther-Pass-5513"}, format="json").status_code, 200)
        refresh = APIClient().post(
            "/api/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json"
        )
        self.assertEqual(refresh.status_code, 401)

    def test_password_reset_flow(self):
        c = APIClient()
        old_tokens = c.post(
            "/api/auth/login/", {"email": "buyer@x.com", "password": PW}, format="json"
        ).data
        self.assertEqual(c.post("/api/auth/password/reset/", {"email": "buyer@x.com"}, format="json").status_code, 200)
        self.assertEqual(c.post("/api/auth/password/reset/", {"email": "ghost@x.com"}, format="json").status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        body = mail.outbox[0].body
        uid = body.split("uid=")[1].split("&")[0]
        token = body.split("token=")[1].strip()
        r = c.post("/api/auth/password/reset/confirm/", {"uid": uid, "token": token, "new_password": "Fresh-Pass-4471"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(User.objects.get(email="buyer@x.com").check_password("Fresh-Pass-4471"))
        refresh = APIClient().post(
            "/api/auth/token/refresh/", {"refresh": old_tokens["refresh"]}, format="json"
        )
        self.assertEqual(refresh.status_code, 401)


class AdminTests(BaseAPITest):
    def test_admin_endpoints_locked_down(self):
        self.assertEqual(self.client_for(self.buyer).get("/api/admin/users/").status_code, 403)
        self.assertEqual(self.client_for(self.buyer).get("/api/admin/stats/").status_code, 403)
        self.assertEqual(APIClient().get("/api/admin/stats/").status_code, 401)

    def test_admin_stats_and_user_management(self):
        c = self.client_for(self.admin)
        self.assertEqual(c.get("/api/admin/stats/").status_code, 200)
        r = c.patch(f"/api/admin/users/{self.buyer.id}/", {"is_active": False}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(c.delete(f"/api/admin/users/{self.buyer.id}/").status_code, 405)
