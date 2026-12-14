from django.conf import settings

from .base import GatewayError, InvalidWebhook, PaymentProvider, StatusResult, WebhookEvent  # noqa: F401
from .esewa import EsewaProvider
from .khalti import KhaltiProvider
from .sandbox import SandboxProvider

REGISTRY = {"sandbox": SandboxProvider, "esewa": EsewaProvider, "khalti": KhaltiProvider}


class PaymentsUnavailable(Exception):
    pass


def mode():
    return "live" if getattr(settings, "PAYMENT_MODE", "sandbox") == "live" else "sandbox"


def enabled_names():
    """Gateways the operator enabled. The fake "sandbox" gateway can never run in live mode."""
    names = list(getattr(settings, "PAYMENT_PROVIDERS", None) or [settings.PAYMENT_PROVIDER])
    return [n for n in dict.fromkeys(names) if n in REGISTRY and not (n == "sandbox" and mode() == "live")]


def get_provider(name=None):
    """Return a configured provider instance, or raise PaymentsUnavailable."""
    if getattr(settings, "PAYMENT_MODE", "sandbox") not in ("sandbox", "live"):
        raise PaymentsUnavailable("Payments are disabled.")
    enabled = enabled_names()
    name = name or (enabled[0] if enabled else settings.PAYMENT_PROVIDER)
    if name not in enabled:
        raise PaymentsUnavailable("Payment provider is not available.")
    provider = REGISTRY[name]()
    provider.ensure_configured()
    return provider


def available_providers():
    """For the checkout screen: only gateways that are enabled AND have credentials."""
    out = []
    for n in enabled_names():
        try:
            p = get_provider(n)
        except PaymentsUnavailable:
            continue
        out.append({"code": n, "name": p.label if n != "sandbox" else "Sandbox (no real money)", "mode": mode()})
    return out
