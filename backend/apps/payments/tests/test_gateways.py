"""eSewa + Khalti adapters and the secure callback flow. All gateway HTTP is mocked: these tests prove OUR logic
(signatures, amount checks, never trusting the redirect), not that the live gateways are reachable."""
import base64
import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.test import override_settings
from django.utils import timezone

from apps.accounts.tests.base import BaseAPITest
from apps.payments import services
from apps.payments.models import Payment, PaymentProduct
from apps.payments.providers import GatewayError, PaymentsUnavailable, available_providers, get_provider
from apps.payments.providers import esewa as esewa_mod
from apps.properties.models import Property

HTTP = "apps.payments.providers.http.request_json"
GW = dict(PAYMENT_MODE="sandbox", PAYMENT_PROVIDER="esewa", PAYMENT_PROVIDERS=["esewa", "khalti"], PAYMENT_WEBHOOK_SECRET="x" * 20,
          BACKEND_PUBLIC_URL="https://api.example.test", FRONTEND_URL="https://app.example.test",
          ESEWA_PRODUCT_CODE="", ESEWA_SECRET_KEY="", KHALTI_SECRET_KEY="test_khalti_secret", PAYMENT_PENDING_TTL_MINUTES=60)


class EsewaSignatureTests(BaseAPITest):
    def test_signing_message_and_algorithm(self):
        """Algorithm per developer.esewa.com.np: base64(HMAC-SHA256(secret, "total_amount=..,transaction_uuid=..,product_code=..")).

        HONEST NOTE: the example signatures printed in eSewa's public docs could NOT be reproduced with this (standard) algorithm
        and the published UAT secret, so they cannot be used as a test vector. This test therefore pins the message format and
        the algorithm (an independent HMAC computation), not eSewa's acceptance. Acceptance is proven only by a real run against
        eSewa's UAT server: see `manage.py check_payment_gateways`."""
        import base64, hashlib, hmac
        fields = {"total_amount": "110", "transaction_uuid": "ab14a8f2b02c3", "product_code": "EPAYTEST"}
        msg = esewa_mod.signing_message(fields, "total_amount,transaction_uuid,product_code")
        self.assertEqual(msg, "total_amount=110,transaction_uuid=ab14a8f2b02c3,product_code=EPAYTEST")
        expected = base64.b64encode(hmac.new(b"8gBm/:&EnhH.1/q", msg.encode(), hashlib.sha256).digest()).decode()
        self.assertEqual(esewa_mod.sign(msg, "8gBm/:&EnhH.1/q"), expected)
        self.assertEqual(expected, "0Gh9pc1fiZDZH7OKOBdn42QMx8drH7tOeMPdRQhI83g=")  # regression pin

    def test_amount_formatting_is_stable(self):
        self.assertEqual(esewa_mod.money(Decimal("1500.00")), "1500")
        self.assertEqual(esewa_mod.money(Decimal("1500.50")), "1500.50")


@override_settings(**GW)
class GatewayBase(BaseAPITest):
    def setUp(self):
        super().setUp()
        self.product = PaymentProduct.objects.create(code="featured-30d", name="Featured 30 days", purpose="featured_property", amount=Decimal("1500.00"))
        self.prop = Property.objects.create(seller=self.seller, category=self.house, title="P", price=1, district="K", municipality="M", status="approved")

    def start(self, provider="esewa", user=None, **kw):
        body = {"product": "featured-30d", "provider": provider, **kw}
        return self.client_for(user or self.seller).post("/api/payments/", body, format="json")

    def esewa_status(self, payment, status="COMPLETE", **over):
        return (200, {"product_code": "EPAYTEST", "transaction_uuid": payment.reference, "total_amount": float(payment.amount),
                      "status": status, "ref_id": "0001TS9", **over})

    def khalti_lookup(self, payment, status="Completed", **over):
        return (200, {"pidx": payment.provider_reference, "total_amount": int(payment.amount * 100), "status": status, "transaction_id": "KTX123", "fee": 0, "refunded": False, **over})


class EsewaFlowTests(GatewayBase):
    def test_checkout_form_is_correctly_signed_and_points_back_to_our_callback(self):
        r = self.start("esewa")
        self.assertEqual(r.status_code, 201, r.data)
        c = r.data["checkout"]
        self.assertEqual(c["method"], "POST")
        self.assertEqual(c["url"], "https://rc-epay.esewa.com.np/api/epay/main/v2/form")  # sandbox endpoint
        f = c["fields"]
        ref = r.data["payment"]["reference"]
        self.assertEqual((f["amount"], f["total_amount"], f["tax_amount"], f["transaction_uuid"], f["product_code"]), ("1500", "1500", "0", ref, "EPAYTEST"))
        self.assertEqual(f["success_url"], f"https://api.example.test/api/payments/callback/esewa/{ref}/")
        msg = esewa_mod.signing_message(f, f["signed_field_names"])
        self.assertEqual(f["signature"], esewa_mod.sign(msg, "8gBm/:&EnhH.1/q"))
        self.assertNotIn("8gBm", json.dumps(r.data), "the secret key must never be sent to the browser")
        self.assertEqual(r.data["payment"]["status"], "pending")

    def test_successful_callback_settles_only_after_the_status_api_confirms(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        with patch(HTTP, return_value=self.esewa_status(p)) as call:
            r = self.client.get(f"/api/payments/callback/esewa/{p.reference}/")
        self.assertEqual(r.status_code, 302)
        self.assertEqual(r["Location"], f"https://app.example.test/payments/result/{p.reference}")
        p.refresh_from_db()
        self.assertEqual((p.status, p.transaction_id), ("succeeded", "0001TS9"))
        params = call.call_args.kwargs["params"]
        self.assertEqual((params["transaction_uuid"], params["total_amount"], params["product_code"]), (p.reference, "1500", "EPAYTEST"))

    def test_forged_success_redirect_cannot_settle_a_payment(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        forged = base64.b64encode(json.dumps({"status": "COMPLETE", "transaction_uuid": p.reference, "total_amount": "1500", "product_code": "EPAYTEST",
                                              "signed_field_names": "status", "signature": "bogus"}).encode()).decode()
        with patch(HTTP, return_value=self.esewa_status(p, "PENDING")):
            self.client.get(f"/api/payments/callback/esewa/{p.reference}/", {"data": forged, "status": "COMPLETE"})
        p.refresh_from_db()
        self.assertEqual(p.status, "pending")

    def test_status_response_that_does_not_match_our_record_is_ignored(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        for bad in ({"total_amount": 1.0}, {"transaction_uuid": "someone-elses"}, {"product_code": "OTHER"}):
            with patch(HTTP, return_value=self.esewa_status(p, **bad)):
                self.client.get(f"/api/payments/callback/esewa/{p.reference}/")
            p.refresh_from_db()
            self.assertEqual(p.status, "pending", bad)

    def test_cancelled_at_esewa_marks_failed_but_ambiguous_states_do_not(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        for state in ("PENDING", "AMBIGUOUS", "NOT_FOUND", "FULL_REFUND"):
            with patch(HTTP, return_value=self.esewa_status(p, state)):
                self.client.get(f"/api/payments/callback/esewa/{p.reference}/")
            p.refresh_from_db()
            self.assertEqual(p.status, "pending", state)
        with patch(HTTP, return_value=self.esewa_status(p, "CANCELED")):
            self.client.get(f"/api/payments/callback/esewa/{p.reference}/")
        p.refresh_from_db()
        self.assertEqual(p.status, "failed")

    def test_genuine_signed_callback_data_is_accepted_as_a_hint(self):
        prov = esewa_mod.EsewaProvider()
        body = {"transaction_code": "0001TS9", "status": "COMPLETE", "total_amount": "1,500.0", "transaction_uuid": "u1", "product_code": "EPAYTEST",
                "signed_field_names": "transaction_code,status,total_amount,transaction_uuid,product_code,signed_field_names"}
        body["signature"] = esewa_mod.sign(esewa_mod.signing_message(body, body["signed_field_names"]), prov.secret)
        data = base64.b64encode(json.dumps(body).encode()).decode()
        self.assertEqual(prov.read_callback_data(data)["transaction_code"], "0001TS9")
        body["status"] = "FAILED"  # tampered after signing
        with self.assertRaises(Exception):
            prov.read_callback_data(base64.b64encode(json.dumps(body).encode()).decode())

    def test_user_cannot_mark_a_payment_paid_through_verify(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        with patch(HTTP, return_value=self.esewa_status(p, "PENDING")):
            r = self.client_for(self.seller).post(f"/api/payments/{p.pk}/verify/", {"status": "succeeded", "transaction_id": "FAKE"}, format="json")
        self.assertEqual(r.data["status"], "pending")
        self.assertEqual(r.data["transaction_id"], "")


class KhaltiFlowTests(GatewayBase):
    def init_ok(self):
        return (200, {"pidx": "bZQLD9wRVWo4CdESSfuSsB", "payment_url": "https://test-pay.khalti.com/?pidx=bZQLD9wRVWo4CdESSfuSsB", "expires_at": "2026-12-06T12:00:00"})

    def test_initiate_sends_paisa_and_our_reference_with_the_secret_in_a_header_only(self):
        with patch(HTTP, return_value=self.init_ok()) as call:
            r = self.start("khalti")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["checkout"], {"method": "GET", "url": "https://test-pay.khalti.com/?pidx=bZQLD9wRVWo4CdESSfuSsB", "fields": {}})
        method, url = call.call_args.args
        self.assertEqual((method, url), ("POST", "https://dev.khalti.com/api/v2/epayment/initiate/"))
        body = call.call_args.kwargs["body"]
        self.assertEqual(body["amount"], 150000)  # NPR 1500 in paisa
        self.assertEqual(body["purchase_order_id"], r.data["payment"]["reference"])
        self.assertEqual(body["return_url"], f"https://api.example.test/api/payments/callback/khalti/{r.data['payment']['reference']}/")
        self.assertEqual(call.call_args.kwargs["headers"], {"Authorization": "key test_khalti_secret"})
        self.assertNotIn("test_khalti_secret", json.dumps(r.data))
        self.assertEqual(Payment.objects.get().provider_reference, "bZQLD9wRVWo4CdESSfuSsB")

    def pay(self):
        with patch(HTTP, return_value=self.init_ok()):
            return Payment.objects.get(reference=self.start("khalti").data["payment"]["reference"])

    def test_only_completed_lookup_settles_the_payment(self):
        p = self.pay()
        with patch(HTTP, return_value=self.khalti_lookup(p)) as call:
            r = self.client.get(f"/api/payments/callback/khalti/{p.reference}/", {"pidx": "attacker-pidx", "status": "Completed", "amount": 1})
        self.assertEqual(r.status_code, 302)
        p.refresh_from_db()
        self.assertEqual((p.status, p.transaction_id), ("succeeded", "KTX123"))
        self.assertEqual(call.call_args.kwargs["body"], {"pidx": "bZQLD9wRVWo4CdESSfuSsB"}, "lookup must use OUR stored pidx, not the query string")

    def test_hold_and_failure_statuses_follow_khaltis_rules(self):
        p = self.pay()
        for held in ("Pending", "Initiated", "Refunded", "Partially Refunded", "SomethingNew"):
            with patch(HTTP, return_value=self.khalti_lookup(p, held)):
                self.client.get(f"/api/payments/callback/khalti/{p.reference}/")
            p.refresh_from_db()
            self.assertEqual(p.status, "pending", held)
        with patch(HTTP, return_value=self.khalti_lookup(p, "User canceled")):
            self.client.get(f"/api/payments/callback/khalti/{p.reference}/")
        p.refresh_from_db()
        self.assertEqual(p.status, "failed")

    def test_completed_with_wrong_amount_or_pidx_is_not_trusted(self):
        p = self.pay()
        for bad in ({"total_amount": 100}, {"pidx": "different"}):
            with patch(HTTP, return_value=self.khalti_lookup(p, **bad)):
                self.client.get(f"/api/payments/callback/khalti/{p.reference}/")
            p.refresh_from_db()
            self.assertEqual(p.status, "pending", bad)

    def test_initiate_rejection_is_reported_and_leaves_no_pending_payment(self):
        with patch(HTTP, return_value=(400, {"amount": ["Amount should be greater than Rs. 10"], "error_key": "validation_error"})):
            r = self.start("khalti")
        self.assertEqual(r.status_code, 502)
        self.assertEqual(Payment.objects.get().status, "failed")


class SafetyTests(GatewayBase):
    def test_gateway_outage_on_verify_keeps_payment_pending_and_says_so(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        with patch(HTTP, side_effect=GatewayError("down")):
            r = self.client_for(self.seller).post(f"/api/payments/{p.pk}/verify/")
            cb = self.client.get(f"/api/payments/callback/esewa/{p.reference}/")
        self.assertEqual(r.status_code, 502)
        self.assertEqual(cb.status_code, 302)  # the browser still lands on the result page, which shows "pending"
        p.refresh_from_db()
        self.assertEqual(p.status, "pending")

    def test_second_identical_payment_is_blocked_while_one_is_pending(self):
        first = self.start("esewa", related_type="property", related_id=self.prop.pk)
        again = self.start("esewa", related_type="property", related_id=self.prop.pk)
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.data["payment"]["reference"], first.data["payment"]["reference"])
        self.assertEqual(Payment.objects.count(), 1)

    def test_stale_pending_payment_does_not_block_a_new_one(self):
        self.start("esewa")
        Payment.objects.update(created_at=timezone.now() - timedelta(hours=3))
        self.assertEqual(self.start("esewa").status_code, 201)

    def test_item_that_is_already_paid_cannot_be_paid_twice(self):
        p = Payment.objects.get(reference=self.start("esewa", related_type="property", related_id=self.prop.pk).data["payment"]["reference"])
        with patch(HTTP, return_value=self.esewa_status(p)):
            self.client.get(f"/api/payments/callback/esewa/{p.reference}/")
        again = self.start("esewa", related_type="property", related_id=self.prop.pk)
        self.assertEqual(again.status_code, 409)
        self.assertIn("already been paid", again.data["detail"])

    def test_one_gateway_transaction_cannot_settle_two_payments(self):
        a = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        Payment.objects.update(created_at=timezone.now() - timedelta(hours=3))
        b = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        with patch(HTTP, return_value=self.esewa_status(a)):
            self.client.get(f"/api/payments/callback/esewa/{a.reference}/")
        with patch(HTTP, return_value=self.esewa_status(b)):  # same ref_id "0001TS9" replayed for another payment
            self.client.get(f"/api/payments/callback/esewa/{b.reference}/")
        a.refresh_from_db(); b.refresh_from_db()
        self.assertEqual((a.status, b.status), ("succeeded", "pending"))

    def test_cancel_checks_the_gateway_first(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        with patch(HTTP, return_value=self.esewa_status(p)):  # customer actually paid in another tab
            r = self.client_for(self.seller).post(f"/api/payments/{p.pk}/cancel/")
        self.assertEqual(r.status_code, 409)
        p.refresh_from_db()
        self.assertEqual(p.status, "succeeded")
        q = Payment.objects.get(reference=self.start("esewa", related_type="property", related_id=self.prop.pk).data["payment"]["reference"])
        with patch(HTTP, return_value=self.esewa_status(q, "PENDING")):
            self.assertEqual(self.client_for(self.seller).post(f"/api/payments/{q.pk}/cancel/").data["status"], "cancelled")

    def test_unknown_reference_callback_leaks_nothing_and_redirects(self):
        r = self.client.get("/api/payments/callback/esewa/doesnotexist/")
        self.assertEqual((r.status_code, r["Location"]), (302, "https://app.example.test/payments"))

    def test_callback_for_the_wrong_provider_is_ignored(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        with patch(HTTP) as call:
            r = self.client.get(f"/api/payments/callback/khalti/{p.reference}/")
        call.assert_not_called()
        self.assertEqual(r["Location"], "https://app.example.test/payments")

    def test_receipt_only_for_paid_and_only_for_owner_or_admin(self):
        p = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        self.assertEqual(self.client_for(self.seller).get(f"/api/payments/{p.pk}/receipt/").status_code, 400)
        with patch(HTTP, return_value=self.esewa_status(p)):
            self.client.get(f"/api/payments/callback/esewa/{p.reference}/")
        r = self.client_for(self.seller).get(f"/api/payments/{p.pk}/receipt/")
        self.assertEqual((r.status_code, r.data["transaction_id"], r.data["amount"], r.data["provider"]), (200, "0001TS9", "1500.00", "esewa"))
        self.assertEqual(r.data["receipt_number"], f"MP-{p.pk:06d}")
        self.assertEqual(self.client_for(self.buyer).get(f"/api/payments/{p.pk}/receipt/").status_code, 404)
        self.assertEqual(self.client_for(self.admin).get(f"/api/payments/{p.pk}/receipt/").status_code, 200)

    def test_disabled_or_unknown_methods_are_refused(self):
        self.assertEqual(self.start("fonepay").status_code, 400)
        with override_settings(PAYMENT_PROVIDERS=["esewa"]):
            self.assertEqual(self.start("khalti").status_code, 400)

    def test_history_is_filterable_and_private(self):
        self.start("esewa")
        self.assertEqual(len(self.client_for(self.seller).get("/api/payments/?provider=esewa").data["results"]), 1)
        self.assertEqual(len(self.client_for(self.buyer).get("/api/payments/").data["results"]), 0)


class ConfigurationTests(GatewayBase):
    def test_providers_endpoint_lists_only_configured_gateways(self):
        names = [p["code"] for p in self.client.get("/api/payments/providers/").data]
        self.assertEqual(names, ["esewa", "khalti"])
        with override_settings(KHALTI_SECRET_KEY=""):
            self.assertEqual([p["code"] for p in available_providers()], ["esewa"])

    def test_live_mode_refuses_test_credentials_and_the_fake_gateway(self):
        with override_settings(PAYMENT_MODE="live", PAYMENT_PROVIDERS=["esewa", "sandbox"]):
            with self.assertRaises(PaymentsUnavailable):
                get_provider("esewa")   # no production credentials configured -> the published test secret is NOT used
            with self.assertRaises(PaymentsUnavailable):
                get_provider("sandbox")
        with override_settings(PAYMENT_MODE="live", PAYMENT_PROVIDERS=["esewa"], ESEWA_PRODUCT_CODE="NP-ES-ACME", ESEWA_SECRET_KEY="live-secret"):
            p = get_provider("esewa")
            f = p.create_checkout(Payment(reference="r1", amount=Decimal("10")))["checkout"]
            self.assertEqual(f["url"], "https://epay.esewa.com.np/api/epay/main/v2/form")
            self.assertEqual(f["fields"]["product_code"], "NP-ES-ACME")

    def test_unconfigured_gateway_returns_503_not_a_crash(self):
        with override_settings(KHALTI_SECRET_KEY=""):
            r = self.start("khalti")
        self.assertEqual(r.status_code, 503)
        self.assertEqual(Payment.objects.count(), 0)  # nothing half-created


class ReconcileTests(GatewayBase):
    def old(self, **kw):
        p = Payment.objects.get(reference=self.start("esewa", **kw).data["payment"]["reference"])
        Payment.objects.filter(pk=p.pk).update(created_at=timezone.now() - timedelta(minutes=10))
        p.refresh_from_db()
        return p

    def test_paid_but_never_returned_customer_is_settled(self):
        p = self.old()
        with patch(HTTP, return_value=self.esewa_status(p)):
            out = services.reconcile()
        p.refresh_from_db()
        self.assertEqual((p.status, out["succeeded"]), ("succeeded", 1))

    def test_abandoned_payment_expires_but_a_young_one_is_left_alone(self):
        p = self.old()
        Payment.objects.filter(pk=p.pk).update(created_at=timezone.now() - timedelta(hours=2))
        with patch(HTTP, return_value=self.esewa_status(p, "NOT_FOUND")):
            out = services.reconcile()
        p.refresh_from_db()
        self.assertEqual((p.status, out["expired"]), ("failed", 1))
        q = Payment.objects.get(reference=self.start("esewa").data["payment"]["reference"])
        with patch(HTTP, return_value=self.esewa_status(q, "NOT_FOUND")):
            services.reconcile()
        q.refresh_from_db()
        self.assertEqual(q.status, "pending")

    def test_gateway_outage_changes_nothing(self):
        p = self.old()
        with patch(HTTP, side_effect=GatewayError("down")):
            out = services.reconcile()
        p.refresh_from_db()
        self.assertEqual((p.status, out["gateway_errors"]), ("pending", 1))

    def test_money_that_arrives_after_a_local_cancel_is_recovered(self):
        p = self.old()
        Payment.objects.filter(pk=p.pk).update(status="cancelled")
        with patch(HTTP, return_value=self.esewa_status(p)):
            out = services.reconcile()
        p.refresh_from_db()
        self.assertEqual((p.status, out["recovered_after_cancel"]), ("succeeded", 1))
