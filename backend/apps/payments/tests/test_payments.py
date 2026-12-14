import json
from decimal import Decimal

from django.core.management import call_command
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.payments import services
from apps.payments.models import Payment, PaymentEvent, PaymentProduct
from apps.payments.providers.sandbox import sign
from apps.properties.models import Property

SECRET = "test-webhook-secret"


@override_settings(PAYMENT_MODE="sandbox", PAYMENT_PROVIDER="sandbox", PAYMENT_WEBHOOK_SECRET=SECRET)
class PaymentTests(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.product = PaymentProduct.objects.create(code="featured-30d", name="Featured 30 days",
                                                     purpose="featured_property", amount=Decimal("1500.00"))
        self.prop = Property.objects.create(seller=self.seller, category=self.house, title="P", price=1,
                                            district="K", municipality="M", status="approved")

    def pay(self, user=None, **kw):
        body = {"product": "featured-30d", **kw}
        return self.client_for(user or self.seller).post("/api/payments/", body, format="json")

    def webhook(self, payment, status="succeeded", event_id="evt1", amount=None, secret=SECRET, sig=None, **extra):
        body = json.dumps({"event_id": event_id, "reference": payment["reference"], "status": status,
                           "amount": str(amount or payment["amount"]), "currency": "NPR", **extra}).encode()
        headers = {"HTTP_X_SIGNATURE": sig if sig is not None else sign(body, secret)}
        return APIClient().post("/api/payments/webhook/sandbox/", body, content_type="application/json", **headers)

    # ---- creation ----
    def test_auth_and_server_side_price(self):
        self.assertEqual(APIClient().post("/api/payments/", {"product": "featured-30d"}, format="json").status_code, 401)
        r = self.pay(amount="1")  # a client-supplied amount is ignored
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["payment"]["amount"], "1500.00")
        self.assertEqual(r.data["payment"]["status"], "pending")
        self.assertIn("checkout_url", r.data)

    def test_product_and_related_validation(self):
        c = self.client_for(self.seller)
        self.assertEqual(c.post("/api/payments/", {"product": "nope"}, format="json").status_code, 400)
        PaymentProduct.objects.filter(pk=self.product.pk).update(is_active=False)
        self.assertEqual(self.pay().status_code, 400)
        PaymentProduct.objects.filter(pk=self.product.pk).update(is_active=True)
        self.assertEqual(self.pay(related_type="property").status_code, 400)
        self.assertEqual(self.pay(user=self.seller2, related_type="property", related_id=self.prop.id).status_code, 400)
        self.assertEqual(self.pay(related_type="property", related_id=self.prop.id).status_code, 201)

    def test_payments_are_private_and_history_listed(self):
        p = self.pay().data["payment"]
        self.assertEqual(self.client_for(self.seller2).get(f"/api/payments/{p['id']}/").status_code, 404)
        self.assertEqual(self.client_for(self.seller2).get("/api/payments/").data["count"], 0)
        self.assertEqual(self.client_for(self.seller).get("/api/payments/").data["count"], 1)
        self.assertEqual(self.client_for(self.admin).get(f"/api/payments/{p['id']}/").status_code, 200)

    def test_no_card_fields_exist(self):
        names = {f.name for f in Payment._meta.get_fields()}
        self.assertFalse({n for n in names if any(k in n for k in ("card", "cvv", "pan", "secret"))})

    # ---- webhook security ----
    def test_valid_webhook_marks_paid_and_notifies(self):
        p = self.pay().data["payment"]
        r = self.webhook(p)
        self.assertEqual((r.status_code, Payment.objects.get().status), (200, "succeeded"))
        self.assertIsNotNone(Payment.objects.get().completed_at)
        self.assertEqual(self.seller.notifications.filter(kind="payment").count(), 1)

    def test_bad_or_missing_signature_rejected(self):
        p = self.pay().data["payment"]
        self.assertEqual(self.webhook(p, sig="deadbeef").status_code, 400)
        self.assertEqual(self.webhook(p, secret="wrong").status_code, 400)
        self.assertEqual(self.webhook(p, sig="").status_code, 400)
        self.assertEqual(Payment.objects.get().status, "pending")
        self.assertEqual(PaymentEvent.objects.count(), 0)

    @override_settings(PAYMENT_WEBHOOK_SECRET="")
    def test_unconfigured_secret_rejects_everything(self):
        p = self.pay().data["payment"]
        self.assertEqual(self.webhook(p, secret="").status_code, 400)

    def test_malformed_body_rejected(self):
        body = b"not json"
        r = APIClient().post("/api/payments/webhook/sandbox/", body, content_type="application/json",
                             HTTP_X_SIGNATURE=sign(body, SECRET))
        self.assertEqual(r.status_code, 400)

    def test_duplicate_event_processed_once(self):
        p = self.pay().data["payment"]
        self.assertEqual(self.webhook(p).status_code, 200)
        r = self.webhook(p)
        self.assertEqual((r.status_code, r.data["detail"]), (200, "Duplicate event ignored."))
        self.assertEqual(self.seller.notifications.filter(kind="payment").count(), 1)
        self.assertEqual(PaymentEvent.objects.count(), 1)

    def test_final_status_cannot_be_changed_by_later_event(self):
        p = self.pay().data["payment"]
        self.webhook(p, event_id="a")
        self.webhook(p, event_id="b", status="failed")
        self.assertEqual(Payment.objects.get().status, "succeeded")

    def test_amount_mismatch_rejected(self):
        p = self.pay().data["payment"]
        self.assertEqual(self.webhook(p, amount="1.00").status_code, 400)
        self.assertEqual(Payment.objects.get().status, "pending")
        self.assertIn("mismatch", PaymentEvent.objects.get().note)

    def test_failed_and_unknown_reference(self):
        p = self.pay().data["payment"]
        self.assertEqual(self.webhook(p, status="failed", reason="declined").status_code, 200)
        pay = Payment.objects.get()
        self.assertEqual((pay.status, pay.failure_reason), ("failed", "declined"))
        self.assertEqual(self.webhook({"reference": "nope", "amount": "1"}, event_id="z").status_code, 404)
        p2 = self.pay().data["payment"]
        self.assertEqual(self.webhook(p2, status="weird", event_id="w").status_code, 400)

    def test_unknown_provider_404(self):
        r = APIClient().post("/api/payments/webhook/evilpay/", b"{}", content_type="application/json")
        self.assertEqual(r.status_code, 404)

    # ---- frontend can never confirm a payment ----
    def test_client_cannot_mark_payment_paid(self):
        p = self.pay().data["payment"]
        c = self.client_for(self.seller)
        for body in ({"status": "succeeded"}, {"paid": True, "status": "succeeded", "amount": "1500"}):
            r = c.post(f"/api/payments/{p['id']}/verify/", body, format="json")
            self.assertEqual((r.status_code, r.data["status"]), (200, "pending"))
        self.assertEqual(c.patch(f"/api/payments/{p['id']}/", {"status": "succeeded"}, format="json").status_code, 405)
        self.assertEqual(c.post("/api/payments/", {"product": "featured-30d", "status": "succeeded"}, format="json").data["payment"]["status"], "pending")
        self.assertEqual(Payment.objects.exclude(status="pending").count(), 0)

    def test_cancel_rules(self):
        p = self.pay().data["payment"]
        self.assertEqual(self.client_for(self.admin).post(f"/api/payments/{p['id']}/cancel/").status_code, 400)
        self.assertEqual(self.client_for(self.seller).post(f"/api/payments/{p['id']}/cancel/").data["status"], "cancelled")
        self.assertEqual(self.client_for(self.seller).post(f"/api/payments/{p['id']}/cancel/").status_code, 400)
        self.assertEqual(self.webhook(p).data["detail"], "Payment already finalised.")
        self.assertEqual(Payment.objects.get().status, "cancelled")

    # ---- modes and admin ----
    @override_settings(PAYMENT_MODE="live")
    def test_live_mode_disables_payments(self):
        self.assertEqual(self.pay().status_code, 503)

    def test_products_public_read_admin_write(self):
        self.assertEqual(APIClient().get("/api/payments/products/").status_code, 200)
        body = {"code": "x", "name": "X", "amount": "10", "purpose": "other"}
        self.assertEqual(self.client_for(self.seller).post("/api/payments/products/", body, format="json").status_code, 403)
        self.assertEqual(self.client_for(self.admin).post("/api/payments/products/", body, format="json").status_code, 201)
        self.assertEqual(self.client_for(self.admin).post("/api/payments/products/", {**body, "code": "y", "amount": "0"}, format="json").status_code, 400)

    def test_fulfilment_hook_runs_only_on_success(self):
        calls = []
        services.FULFILMENT_HANDLERS["featured_property"] = calls.append
        try:
            p = self.pay().data["payment"]
            self.webhook(p, status="failed", event_id="f")
            self.assertEqual(calls, [])
            p2 = self.pay().data["payment"]
            self.webhook(p2, event_id="s")
            self.assertEqual(len(calls), 1)
        finally:
            services.FULFILMENT_HANDLERS.pop("featured_property")

    def test_simulate_command(self):
        p = self.pay().data["payment"]
        call_command("simulate_sandbox_payment", p["reference"], verbosity=0)
        self.assertEqual(Payment.objects.get().status, "succeeded")


@override_settings(PAYMENT_MODE="sandbox", PAYMENT_PROVIDER="sandbox", PAYMENT_WEBHOOK_SECRET=SECRET)
class ProtectedDeleteTests(BaseAPITest):
    """Deleting something still in use must be a polite 409, never a 500."""

    def test_product_with_payments_cannot_be_deleted(self):
        product = PaymentProduct.objects.create(code="p1", name="P1", purpose="other", amount=Decimal("10.00"))
        self.client_for(self.seller).post("/api/payments/", {"product": "p1"}, format="json")
        r = self.client_for(self.admin).delete(f"/api/payments/products/{product.pk}/")
        self.assertEqual(r.status_code, 409)
        self.assertIn("Deactivate", r.data["detail"])
        self.assertTrue(PaymentProduct.objects.filter(pk=product.pk).exists())

    def test_unused_product_can_be_deleted(self):
        product = PaymentProduct.objects.create(code="p2", name="P2", purpose="other", amount=Decimal("10.00"))
        self.assertEqual(self.client_for(self.admin).delete(f"/api/payments/products/{product.pk}/").status_code, 204)
