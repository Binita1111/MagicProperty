"""Khalti web checkout, KPG-2 (https://docs.khalti.com/khalti-epayment/).

Flow
  1. create_checkout(): server-side POST /epayment/initiate/ with our secret key -> pidx + payment_url (stored as provider_reference).
  2. The customer pays on Khalti; Khalti redirects the browser to our return_url with ?pidx=&status=&transaction_id=...
  3. That redirect is NOT trusted. We call POST /epayment/lookup/ with the pidx WE stored. Per Khalti: only "Completed" is
     success; "Canceled", "Expired", "Failed" are failures; every other status is held.
Amounts are exchanged in paisa (NPR x 100).
"""
import logging
from decimal import Decimal

from django.conf import settings

from . import http
from .base import GatewayError, InvalidWebhook, PaymentProvider, StatusResult

logger = logging.getLogger(__name__)
BASES = {"sandbox": "https://dev.khalti.com", "live": "https://khalti.com"}
FAILED = {"canceled", "cancelled", "user canceled", "expired", "failed"}


def paisa(amount: Decimal) -> int:
    return int((Decimal(amount) * 100).to_integral_value())


class KhaltiProvider(PaymentProvider):
    name = "khalti"
    label = "Khalti"

    @property
    def mode(self):
        return "live" if getattr(settings, "PAYMENT_MODE", "sandbox") == "live" else "sandbox"

    @property
    def base(self):
        return BASES[self.mode]

    def ensure_configured(self):
        from . import PaymentsUnavailable
        if not settings.KHALTI_SECRET_KEY:
            raise PaymentsUnavailable("Khalti is not configured (KHALTI_SECRET_KEY).")

    def _headers(self):
        return {"Authorization": f"key {settings.KHALTI_SECRET_KEY}"}

    def create_checkout(self, payment):
        user = payment.user
        body = {
            "return_url": f"{settings.BACKEND_PUBLIC_URL.rstrip('/')}/api/payments/callback/khalti/{payment.reference}/",
            "website_url": settings.KHALTI_WEBSITE_URL or settings.FRONTEND_URL,
            "amount": paisa(payment.amount),
            "purchase_order_id": payment.reference,
            "purchase_order_name": payment.product.name[:100],
            "customer_info": {"name": (user.get_full_name() or user.email)[:100], "email": user.email, **({"phone": user.phone} if getattr(user, "phone", "") else {})},
        }
        status, data = http.request_json("POST", f"{self.base}/api/v2/epayment/initiate/", headers=self._headers(), body=body)
        if status != 200 or not data.get("pidx") or not str(data.get("payment_url", "")).startswith("https://"):
            logger.warning("Khalti initiate failed for payment %s: HTTP %s %s", payment.pk, status, str(data)[:300])
            detail = data.get("detail") or data.get("error_key") or ""
            raise GatewayError(f"Khalti could not start this payment{': ' + str(detail) if detail else '.'}")
        return {"checkout_url": data["payment_url"], "provider_reference": str(data["pidx"]),
                "checkout": {"method": "GET", "url": data["payment_url"], "fields": {}}}

    def parse_webhook(self, headers, raw_body):
        raise InvalidWebhook("Khalti ePayment uses the return URL plus lookup, not webhooks")

    def verify_with_provider(self, payment, event):
        return False

    def fetch_status(self, payment):
        if not payment.provider_reference:
            return None
        status, data = http.request_json("POST", f"{self.base}/api/v2/epayment/lookup/", headers=self._headers(),
                                         body={"pidx": payment.provider_reference})
        if status != 200:
            logger.warning("Khalti lookup for payment %s returned HTTP %s", payment.pk, status)
            raise GatewayError("Khalti could not confirm the payment status right now.")
        state = str(data.get("status", "")).strip().lower()
        if state == "completed":
            if str(data.get("pidx")) != payment.provider_reference or int(data.get("total_amount") or -1) != paisa(payment.amount):
                logger.warning("Khalti lookup for payment %s did not match our record; ignoring", payment.pk)
                return None
            return StatusResult("succeeded", transaction_id=str(data.get("transaction_id") or "")[:100])
        if state in FAILED:
            return StatusResult("failed", reason=f"Khalti reported the payment as {data.get('status')}.")
        return None  # Pending / Initiated / Refunded / anything else: hold, do not guess
