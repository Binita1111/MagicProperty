"""Sandbox gateway for development and tests. Moves no real money.

Webhooks are authenticated with HMAC-SHA256 over the raw body, using PAYMENT_WEBHOOK_SECRET, sent in the
`X-Signature` header. A real gateway adapter would replace the "verify_with_provider" step with a call to
that gateway's verification API.
"""
import hashlib
import hmac
import json
from decimal import Decimal, InvalidOperation

from django.conf import settings

from .base import InvalidWebhook, PaymentProvider, WebhookEvent


def sign(body: bytes, secret: str) -> str:
    return hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


class SandboxProvider(PaymentProvider):
    name = "sandbox"

    def create_checkout(self, payment):
        return {"checkout_url": f"https://sandbox.invalid/pay/{payment.reference}",  # placeholder, not a real site
                "provider_reference": f"sbx_{payment.reference[:12]}"}

    def parse_webhook(self, headers, raw_body):
        secret = settings.PAYMENT_WEBHOOK_SECRET
        if not secret:
            raise InvalidWebhook("webhook secret not configured")
        given = headers.get("X-Signature", "")
        if not hmac.compare_digest(sign(raw_body, secret), given):  # constant-time comparison
            raise InvalidWebhook("bad signature")
        try:
            data = json.loads(raw_body)
            return WebhookEvent(event_id=str(data["event_id"]), reference=str(data["reference"]),
                                status=str(data["status"]), amount=Decimal(str(data["amount"])),
                                currency=str(data.get("currency", "NPR")), reason=str(data.get("reason", ""))[:255])
        except (KeyError, ValueError, TypeError, InvalidOperation, json.JSONDecodeError) as exc:
            raise InvalidWebhook("malformed body") from exc

    def verify_with_provider(self, payment, event):
        # The signature already proved the sandbox sent this. Nothing external to call.
        return event.status in ("succeeded", "failed")
