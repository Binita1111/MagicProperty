from dataclasses import dataclass
from decimal import Decimal


class InvalidWebhook(Exception):
    """Bad signature, malformed body, or webhook secret not configured."""


@dataclass
class WebhookEvent:
    event_id: str
    reference: str          # OUR payment.reference
    status: str             # "succeeded" or "failed"
    amount: Decimal
    currency: str
    reason: str = ""


class PaymentProvider:
    """Interface every payment gateway adapter implements. Add eSewa / Khalti / etc. as new subclasses."""

    name = "base"

    def create_checkout(self, payment) -> dict:
        """Start a payment at the gateway. Return {"checkout_url": str, "provider_reference": str}."""
        raise NotImplementedError

    def parse_webhook(self, headers, raw_body: bytes) -> WebhookEvent:
        """Authenticate the webhook (signature) and parse it. Raise InvalidWebhook if it is not genuine."""
        raise NotImplementedError

    def verify_with_provider(self, payment, event: WebhookEvent) -> bool:
        """Second check: ask the gateway's own API whether this payment really succeeded."""
        raise NotImplementedError

    def fetch_status(self, payment):
        """Server-to-server status lookup. Return "succeeded", "failed" or None (no new information)."""
        return None
