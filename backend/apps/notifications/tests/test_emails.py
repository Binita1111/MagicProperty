import io
import re
from unittest.mock import patch

from django.core import mail, signing
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts import verification
from apps.accounts.tests.base import PW, BaseAPITest, User
from apps.notifications import emails
from apps.notifications.models import Notification
from apps.notifications.services import notify
from apps.properties.models import Property
from apps.services.models import ServiceProvider

FRONT = dict(FRONTEND_URL="https://app.example.test")


def register(email="new.user@x.com", **kw):
    return APIClient().post("/api/auth/register/", {"email": email, "password": PW, "role": "buyer", "first_name": "Sita", **kw}, format="json")


def token_from(message):
    return re.search(r"token=([^\s&\"]+)", message.body).group(1)


@override_settings(**FRONT)
class RegistrationEmailTests(BaseAPITest):
    def test_registration_sends_a_welcome_email_with_a_working_confirmation_link(self):
        r = register()
        self.assertEqual(r.status_code, 201)
        self.assertEqual([m.to for m in mail.outbox], [["new.user@x.com"]])
        m = mail.outbox[0]
        self.assertIn("confirm your email", m.subject.lower())
        self.assertIn("Hi Sita,", m.body)
        self.assertIn("https://app.example.test/verify-email?token=", m.body)
        self.assertIn("https://app.example.test/verify-email?token=", m.alternatives[0][0])
        self.assertFalse(User.objects.get(email="new.user@x.com").email_verified)
        v = APIClient().post("/api/auth/verify-email/", {"token": token_from(m)}, format="json")
        self.assertEqual((v.status_code, v.data["email_verified"]), (200, True))
        self.assertTrue(User.objects.get(email="new.user@x.com").email_verified)
        again = APIClient().post("/api/auth/verify-email/", {"token": token_from(m)}, format="json")
        self.assertEqual(again.status_code, 200, "repeating the link is harmless")

    def test_registration_succeeds_even_when_the_mail_server_is_down(self):
        with patch("django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("smtp down")):
            with self.assertLogs("apps.notifications.emails", level="ERROR"):
                r = register("down@x.com")
        self.assertEqual(r.status_code, 201)
        self.assertTrue(User.objects.filter(email="down@x.com").exists())

    def test_tampered_expired_and_foreign_tokens_are_rejected(self):
        user = User.objects.get(email="buyer@x.com")
        good = verification.make_token(user)
        post = lambda t: APIClient().post("/api/auth/verify-email/", {"token": t}, format="json")
        for bad in ("", "garbage", good[:-3] + "xyz", signing.dumps({"u": user.pk, "e": user.email}, salt="some-other-salt")):
            self.assertEqual(post(bad).status_code, 400, bad)
        self.assertFalse(User.objects.get(pk=user.pk).email_verified)
        real = signing.time.time()
        with patch("django.core.signing.time.time", return_value=real + 4 * 86400):  # default lifetime is 3 days
            self.assertEqual(post(good).status_code, 400)
        User.objects.filter(pk=user.pk).update(email="changed@x.com")
        self.assertEqual(post(good).status_code, 400, "a link for the old address must not verify the new one")
        User.objects.filter(pk=user.pk).update(email="buyer@x.com", is_active=False)
        self.assertEqual(post(good).status_code, 400, "deactivated accounts cannot be verified")

    def test_resend_needs_login_and_stops_once_verified(self):
        self.assertEqual(APIClient().post("/api/auth/verify-email/resend/").status_code, 401)
        c = self.client_for(self.buyer)
        self.assertEqual(c.post("/api/auth/verify-email/resend/").status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        User.objects.filter(pk=self.buyer.pk).update(email_verified=True)
        self.buyer.refresh_from_db()
        self.assertEqual(self.client_for(self.buyer).post("/api/auth/verify-email/resend/").status_code, 400)

    def test_email_validation_on_registration(self):
        self.assertEqual(register("not-an-email").status_code, 400)
        self.assertEqual(register("").status_code, 400)
        self.assertEqual(register("BUYER@X.COM").status_code, 400, "duplicates are detected case-insensitively")
        r = register("Mixed.Case@Example.COM")
        self.assertEqual(r.status_code, 201)
        self.assertTrue(User.objects.filter(email="mixed.case@example.com").exists(), "stored lower-case")

    def test_users_cannot_verify_themselves_through_profile_update(self):
        r = self.client_for(self.buyer).patch("/api/auth/me/", {"email_verified": True, "email_notifications": False}, format="json")
        self.assertEqual(r.status_code, 200)
        self.buyer.refresh_from_db()
        self.assertFalse(self.buyer.email_verified)
        self.assertFalse(self.buyer.email_notifications, "but they can opt out of notification emails")
        me = self.client_for(self.buyer).get("/api/auth/me/").data
        self.assertEqual((me["email_verified"], me["email_notifications"]), (False, False))


@override_settings(**FRONT)
class SecurityEmailTests(BaseAPITest):
    def test_password_change_and_reset_each_send_a_security_email_even_if_notifications_are_off(self):
        User.objects.filter(pk=self.buyer.pk).update(email_notifications=False)
        self.buyer.refresh_from_db()
        r = self.client_for(self.buyer).post("/api/auth/password/change/", {"old_password": PW, "new_password": "Fresh-Pass-4471"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("password was changed", mail.outbox[0].subject.lower())
        self.assertIn("security of your account", mail.outbox[0].body)
        mail.outbox.clear()
        c = APIClient()
        c.post("/api/auth/password/reset/", {"email": "buyer@x.com"}, format="json")
        uid, token = re.search(r"uid=([^&\s]+)&token=([^\s]+)", mail.outbox[0].body).groups()
        mail.outbox.clear()
        self.assertEqual(c.post("/api/auth/password/reset/confirm/", {"uid": uid, "token": token, "new_password": "Another-Pass-7742"}, format="json").status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("password was reset", mail.outbox[0].subject.lower())

    def test_reset_request_for_an_unknown_address_sends_nothing(self):
        APIClient().post("/api/auth/password/reset/", {"email": "ghost@x.com"}, format="json")
        self.assertEqual(len(mail.outbox), 0)


@override_settings(**FRONT)
class NotificationEmailTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.prop = Property.objects.create(seller=self.seller, category=self.house, title="Sunny", price=1, district="K", municipality="M", status="approved")

    def inquire(self):
        return self.client_for(self.buyer).post("/api/inquiries/", {"property": self.prop.pk, "message": "Is it available this week?"}, format="json")

    def test_an_inquiry_emails_the_seller_with_a_link_to_their_inbox(self):
        self.assertEqual(self.inquire().status_code, 201)
        self.assertEqual([m.to for m in mail.outbox], [["seller@x.com"]])
        m = mail.outbox[0]
        self.assertIn("https://app.example.test/dashboard/inquiries", m.body)
        self.assertIn("https://app.example.test/dashboard/inquiries", m.alternatives[0][0])

    def test_opted_out_users_get_no_notification_email_but_still_the_in_app_one(self):
        User.objects.filter(pk=self.seller.pk).update(email_notifications=False)
        self.inquire()
        self.assertEqual(len(mail.outbox), 0)
        self.assertTrue(Notification.objects.filter(user=self.seller, kind="new_inquiry").exists())

    def test_account_notices_ignore_the_opt_out(self):
        User.objects.filter(pk=self.buyer.pk).update(email_notifications=False)
        self.buyer.refresh_from_db()
        notify(self.buyer, Notification.Kind.ACCOUNT, "Something about your account", "Details")
        self.assertEqual(len(mail.outbox), 1)

    def test_approval_and_payment_notices_link_to_the_right_pages(self):
        self.client_for(self.admin).post(f"/api/properties/{self.prop.pk}/approve/")
        self.assertIn(f"/property/{self.prop.pk}", mail.outbox[-1].body)
        notify(self.seller, Notification.Kind.PAYMENT, "Payment successful", "NPR 500", related=("payment", 3))
        self.assertIn("/payments", mail.outbox[-1].body)

    def test_html_is_escaped_but_plain_text_is_not(self):
        notify(self.seller, Notification.Kind.SYSTEM, "Hi", '<script>alert("x")</script> & more')
        m = mail.outbox[-1]
        self.assertNotIn("<script>", m.alternatives[0][0])
        self.assertIn("&lt;script&gt;", m.alternatives[0][0])
        self.assertIn('<script>alert("x")</script> & more', m.body)

    def test_subject_line_cannot_inject_headers(self):
        self.assertTrue(emails.send_email("a@x.com", "Hello\r\nBcc: attacker@evil.com", "H", ["p"]))
        m = mail.outbox[-1]
        self.assertNotIn("\n", m.subject)
        self.assertEqual(m.bcc, [])

    def test_missing_recipient_and_smtp_failures_never_raise(self):
        self.assertFalse(emails.send_email("", "s", "h"))
        with patch("django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("down")):
            with self.assertLogs("apps.notifications.emails", level="ERROR"):
                self.assertFalse(emails.send_email("a@x.com", "s", "h", ["p"]))
            with self.assertLogs("apps.notifications.emails", level="ERROR"):
                self.assertEqual(self.inquire().status_code, 201, "the API call still succeeds")

    @override_settings(EMAIL_SEND_IN_BACKGROUND=True)
    def test_background_mode_hands_delivery_to_a_thread(self):
        started = []
        class FakeThread:
            def __init__(self, target, args, daemon): self.target, self.args = target, args; started.append(self)
            def start(self): self.target(*self.args)
        with patch("apps.notifications.emails.threading.Thread", FakeThread):
            self.assertTrue(emails.send_email("a@x.com", "s", "h", ["p"]))
        self.assertEqual((len(started), len(mail.outbox)), (1, 1))


@override_settings(**FRONT)
class AdminAlertTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.admin2 = self.make_user("admin2@x.com", "admin")
        self.gone = self.make_user("oldadmin@x.com", "admin", is_active=False)
        mail.outbox.clear()

    def create(self):
        return self.client_for(self.seller).post("/api/properties/", self.property_payload(), format="json")

    def test_new_pending_property_alerts_every_active_administrator(self):
        pid = self.create().data["id"]
        self.assertEqual(sorted(m.to[0] for m in mail.outbox), ["admin2@x.com", "admin@x.com"])
        self.assertIn("/dashboard/moderation", mail.outbox[0].body)
        for a in (self.admin, self.admin2):
            self.assertTrue(Notification.objects.filter(user=a, related_type="moderation", related_id=pid).exists())
        self.assertFalse(Notification.objects.filter(user=self.gone).exists())

    def test_editing_a_live_listing_alerts_but_editing_a_pending_one_does_not_repeat(self):
        pid = self.create().data["id"]
        Property.objects.filter(pk=pid).update(status="approved")
        mail.outbox.clear()
        self.client_for(self.seller).patch(f"/api/properties/{pid}/", {"title": "Edited"}, format="json")
        self.assertEqual(len(mail.outbox), 2, "approved -> pending again: admins must review")
        mail.outbox.clear()
        self.client_for(self.seller).patch(f"/api/properties/{pid}/", {"title": "Edited twice"}, format="json")
        self.assertEqual(len(mail.outbox), 0, "already waiting in the queue")

    def test_resubmission_and_new_professional_profiles_alert_administrators(self):
        pid = self.create().data["id"]
        Property.objects.filter(pk=pid).update(status="inactive")
        mail.outbox.clear()
        self.client_for(self.seller).post(f"/api/properties/{pid}/set-status/", {"status": "pending"}, format="json")
        self.assertEqual(len(mail.outbox), 2)
        mail.outbox.clear()
        r = self.client_for(self.provider_user).post("/api/services/providers/", {"display_name": "Himal Builders", "experience_years": 5, "categories": [self.mason.pk]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn("Himal Builders", mail.outbox[0].body)

    def test_an_administrator_can_opt_out_of_alert_emails(self):
        User.objects.filter(pk=self.admin2.pk).update(email_notifications=False)
        self.create()
        self.assertEqual([m.to[0] for m in mail.outbox], ["admin@x.com"])
        self.assertTrue(Notification.objects.filter(user=self.admin2).exists())


class CheckEmailCommandTests(BaseAPITest):
    def test_sends_a_test_message_and_reports_configuration_without_the_password(self):
        out = io.StringIO()
        with override_settings(EMAIL_HOST_PASSWORD="TOPSECRET"):
            call_command("check_email", "me@example.com", stdout=out)
        self.assertEqual([m.to for m in mail.outbox], [["me@example.com"]])
        self.assertIn("password=set", out.getvalue())
        self.assertNotIn("TOPSECRET", out.getvalue())
        self.assertIn("Handed to the mail server", out.getvalue())

    def test_rejects_an_invalid_address_and_reports_failures(self):
        with self.assertRaises(CommandError):
            call_command("check_email", "nope", stdout=io.StringIO())
        out = io.StringIO()
        with patch("django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("down")):
            with self.assertLogs("apps.notifications.emails", level="ERROR"):
                call_command("check_email", "me@example.com", stdout=out)
        self.assertIn("FAILED", out.getvalue())


class ChannelSettingTests(BaseAPITest):
    def channels(self, value):
        import importlib, os
        from unittest.mock import patch as p
        from config import settings as s
        try:
            with p.dict(os.environ, {"NOTIFICATION_EXTRA_CHANNELS": value}):
                importlib.reload(s)
                return list(s.NOTIFICATION_EXTRA_CHANNELS)
        finally:
            importlib.reload(s)

    def test_blank_means_default_and_none_turns_emailing_off(self):
        default = ["apps.notifications.channels.EmailChannel"]
        self.assertEqual(self.channels(""), default, "a blank value copied from an old .env.example must not silently disable emails")
        self.assertEqual(self.channels("none"), [])
        self.assertEqual(self.channels("a.B,c.D"), ["a.B", "c.D"])
