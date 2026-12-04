from django.conf import settings

from .base import InvalidWebhook, PaymentProvider, WebhookEvent  # noqa: F401
from .sandbox import SandboxProvider

REGISTRY = {"sandbox": SandboxProvider}


class PaymentsUnavailable(Exception):
    pass


def get_provider(name=None):
    """Return the configured provider. Anything but sandbox mode disables payments (no live gateway exists yet)."""
    if getattr(settings, "PAYMENT_MODE", "sandbox") != "sandbox":
        raise PaymentsUnavailable("Live payments are not enabled.")
    name = name or settings.PAYMENT_PROVIDER
    if name not in REGISTRY:
        raise PaymentsUnavailable("Payment provider is not configured.")
    return REGISTRY[name]()
