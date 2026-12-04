import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import Payment, PaymentEvent
from .providers import InvalidWebhook, get_provider

logger = logging.getLogger(__name__)

# purpose -> function(payment). Register fulfilment (e.g. mark a property featured) here without touching webhook code.
FULFILMENT_HANDLERS = {}


def create_payment(user, product, related_type="", related_id=None):
    provider = get_provider()
    payment = Payment.objects.create(user=user, product=product, purpose=product.purpose, amount=product.amount,
                                     provider=provider.name, related_type=related_type, related_id=related_id)
    checkout = provider.create_checkout(payment)
    payment.provider_reference = checkout["provider_reference"]
    payment.save(update_fields=["provider_reference"])
    return payment, checkout["checkout_url"]


def _finish(payment, status, reason=""):
    payment.status = status
    payment.failure_reason = reason if status == Payment.Status.FAILED else ""
    payment.completed_at = timezone.now()
    payment.save(update_fields=["status", "failure_reason", "completed_at"])
    ok = status == Payment.Status.SUCCEEDED
    notify(payment.user, Notification.Kind.PAYMENT, "Payment successful" if ok else "Payment failed",
           f"NPR {payment.amount} for {payment.product.name}.", related=("payment", payment.pk))
    if ok and payment.purpose in FULFILMENT_HANDLERS:
        FULFILMENT_HANDLERS[payment.purpose](payment)


def process_webhook(provider_name, headers, raw_body):
    """Authenticate + apply one webhook. Returns (http_status, detail). Safe to call repeatedly with the same event."""
    try:
        provider = get_provider(provider_name)
        event = provider.parse_webhook(headers, raw_body)
    except InvalidWebhook as exc:
        logger.warning("Rejected webhook: %s", exc)
        return 400, "Invalid webhook."
    except Exception:  # PaymentsUnavailable / unknown provider
        return 404, "Unknown provider."

    clean = {"event_id": event.event_id, "reference": event.reference, "status": event.status,
             "amount": str(event.amount), "currency": event.currency}
    with transaction.atomic():
        record, created = PaymentEvent.objects.get_or_create(
            provider=provider.name, event_id=event.event_id, defaults={"status": event.status, "payload": clean})
        if not created:
            return 200, "Duplicate event ignored."  # idempotent: a retried webhook is acknowledged, not re-applied
        payment = Payment.objects.select_for_update().filter(reference=event.reference, provider=provider.name).first()
        if payment is None:
            record.note = "unknown reference"
            record.save(update_fields=["note"])
            return 404, "Unknown payment."
        record.payment = payment
        if payment.status != Payment.Status.PENDING:
            record.note = f"ignored: payment already {payment.status}"
            record.save()
            return 200, "Payment already finalised."
        if event.status not in ("succeeded", "failed"):
            record.note = "ignored: unsupported status"
            record.save()
            return 400, "Unsupported status."
        if event.currency != payment.currency or Decimal(event.amount) != payment.amount:
            record.note = "rejected: amount or currency mismatch"
            record.save()
            logger.warning("Payment %s webhook amount mismatch", payment.pk)
            return 400, "Amount mismatch."
        if not provider.verify_with_provider(payment, event):
            record.note = "rejected: provider verification failed"
            record.save()
            return 400, "Provider verification failed."
        record.save()
        _finish(payment, event.status, event.reason)
    return 200, "OK"


def refresh_from_provider(payment):
    """Ask the gateway (server-side) for the real status. The client can trigger this but cannot influence the answer."""
    if payment.status != Payment.Status.PENDING:
        return payment
    status = get_provider(payment.provider).fetch_status(payment)
    if status in ("succeeded", "failed"):
        with transaction.atomic():
            locked = Payment.objects.select_for_update().get(pk=payment.pk)
            if locked.status == Payment.Status.PENDING:
                _finish(locked, status)
            payment = locked
    return payment
