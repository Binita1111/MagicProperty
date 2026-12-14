"""eSewa ePay v2 (https://developer.esewa.com.np/pages/Epay).

Flow
  1. create_checkout(): we build the signed form fields; the browser POSTs them to eSewa.
  2. The customer pays; eSewa redirects the browser to our callback with ?data=<base64 JSON>.
  3. That redirect is NOT trusted. We ask eSewa's status API (server to server) and only a COMPLETE answer whose
     transaction_uuid, product_code and total_amount match OUR record settles the payment.
There is no webhook in ePay v2, so parse_webhook() always refuses.
"""
import base64
import hashlib
import hmac
import json
import logging
from decimal import Decimal, InvalidOperation

from django.conf import settings

from . import http
from .base import GatewayError, InvalidWebhook, PaymentProvider, StatusResult

logger = logging.getLogger(__name__)

# Published by eSewa for the test (UAT) environment only: https://developer.esewa.com.np/pages/Test-credentials
UAT_PRODUCT_CODE = "EPAYTEST"
UAT_SECRET_KEY = "8gBm/:&EnhH.1/q"
URLS = {
    "sandbox": {"form": "https://rc-epay.esewa.com.np/api/epay/main/v2/form", "status": "https://rc.esewa.com.np/api/epay/transaction/status/"},
    "live": {"form": "https://epay.esewa.com.np/api/epay/main/v2/form", "status": "https://esewa.com.np/api/epay/transaction/status/"},
}
SIGNED_FIELDS = "total_amount,transaction_uuid,product_code"


def sign(message: str, secret: str) -> str:
    """base64( HMAC-SHA256(secret, message) ) - exactly as eSewa specifies."""
    return base64.b64encode(hmac.new(secret.encode(), message.encode(), hashlib.sha256).digest()).decode()


def signing_message(values: dict, names: str) -> str:
    return ",".join(f"{n}={values[n]}" for n in names.split(","))


def money(amount: Decimal) -> str:
    """'1500' for whole rupees, '1500.50' otherwise. The SAME string is signed, posted and used in the status check."""
    amount = Decimal(amount)
    return str(int(amount)) if amount == amount.to_integral_value() else f"{amount:.2f}"


class EsewaProvider(PaymentProvider):
    name = "esewa"
    label = "eSewa"

    @property
    def mode(self):
        return "live" if getattr(settings, "PAYMENT_MODE", "sandbox") == "live" else "sandbox"

    @property
    def product_code(self):
        return settings.ESEWA_PRODUCT_CODE or (UAT_PRODUCT_CODE if self.mode == "sandbox" else "")

    @property
    def secret(self):
        return settings.ESEWA_SECRET_KEY or (UAT_SECRET_KEY if self.mode == "sandbox" else "")

    def ensure_configured(self):
        from . import PaymentsUnavailable
        if not self.product_code or not self.secret:
            raise PaymentsUnavailable("eSewa is not configured (ESEWA_PRODUCT_CODE / ESEWA_SECRET_KEY).")

    def _callback(self, payment):
        return f"{settings.BACKEND_PUBLIC_URL.rstrip('/')}/api/payments/callback/esewa/{payment.reference}/"

    def create_checkout(self, payment):
        total = money(payment.amount)
        fields = {
            "amount": total, "tax_amount": "0", "total_amount": total,
            "transaction_uuid": payment.reference, "product_code": self.product_code,
            "product_service_charge": "0", "product_delivery_charge": "0",
            "success_url": self._callback(payment), "failure_url": self._callback(payment),
            "signed_field_names": SIGNED_FIELDS,
        }
        fields["signature"] = sign(signing_message(fields, SIGNED_FIELDS), self.secret)
        return {"checkout_url": URLS[self.mode]["form"], "provider_reference": payment.reference,
                "checkout": {"method": "POST", "url": URLS[self.mode]["form"], "fields": fields}}

    def parse_webhook(self, headers, raw_body):
        raise InvalidWebhook("eSewa ePay v2 has no webhook")

    def verify_with_provider(self, payment, event):
        return False

    # ---- redirect data (a hint only) -------------------------------------------------------------------------------
    def read_callback_data(self, data_b64: str) -> dict:
        """Decode ?data= and check eSewa's signature over the fields it names. Raises InvalidWebhook if it was tampered with.
        The decoded values are only ever used for logging - the decision comes from fetch_status()."""
        try:
            payload = json.loads(base64.b64decode(data_b64, validate=True))
            names = payload["signed_field_names"]
            expected = sign(signing_message({k: str(v) for k, v in payload.items()}, names), self.secret)
            given = str(payload["signature"])
        except (ValueError, KeyError, TypeError) as exc:
            raise InvalidWebhook("malformed eSewa callback data") from exc
        if not hmac.compare_digest(expected, given):
            raise InvalidWebhook("eSewa callback signature mismatch")
        return payload

    # ---- authoritative server-to-server check ---------------------------------------------------------------------
    def fetch_status(self, payment):
        _, data = http.request_json("GET", URLS[self.mode]["status"], params={
            "product_code": self.product_code, "total_amount": money(payment.amount), "transaction_uuid": payment.reference})
        status = str(data.get("status", "")).upper()
        if status == "COMPLETE":
            try:
                same = (str(data.get("transaction_uuid")) == payment.reference and str(data.get("product_code")) == self.product_code
                        and Decimal(str(data.get("total_amount"))) == payment.amount)
            except InvalidOperation:
                same = False
            if not same:  # never settle on a response that does not match our own record
                logger.warning("eSewa status for payment %s did not match our record; ignoring", payment.pk)
                return None
            return StatusResult("succeeded", transaction_id=str(data.get("ref_id", ""))[:100])
        if status == "CANCELED":
            return StatusResult("failed", reason="The payment was cancelled at eSewa.")
        # PENDING, AMBIGUOUS, NOT_FOUND (customer may not have reached eSewa yet), refunds: not a final answer for a pending payment
        return None
