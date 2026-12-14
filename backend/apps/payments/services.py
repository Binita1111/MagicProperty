import logging
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Q as models_Q
from django.utils import timezone

from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import Payment, PaymentEvent
from .providers import GatewayError, InvalidWebhook, PaymentsUnavailable, StatusResult, get_provider

logger = logging.getLogger(__name__)

# purpose -> function(payment). Register fulfilment (e.g. mark a property featured) here without touching webhook code.
FULFILMENT_HANDLERS = {}


class DuplicatePayment(Exception):
    def __init__(self, payment, message):
        super().__init__(message)
        self.payment, self.message = payment, message


def create_payment(user, product, related_type="", related_id=None, provider_name=None):
    """Create a pending payment and start it at the gateway. Returns (payment, checkout_dict).
    Raises DuplicatePayment (an identical payment is already pending or already paid), PaymentsUnavailable, GatewayError."""
    provider = get_provider(provider_name)
    ttl = timedelta(minutes=settings.PAYMENT_PENDING_TTL_MINUTES)
    with transaction.atomic():
        same = (Payment.objects.select_for_update()
                .filter(user=user, product=product, related_type=related_type, related_id=related_id))
        if related_type and same.filter(status=Payment.Status.SUCCEEDED).exists():
            raise DuplicatePayment(same.filter(status=Payment.Status.SUCCEEDED).first(), "This item has already been paid for.")
        pending = same.filter(status=Payment.Status.PENDING, created_at__gte=timezone.now() - ttl).first()
        if pending:
            raise DuplicatePayment(pending, "You already have an unfinished payment for this. Check its status or cancel it first.")
        payment = Payment.objects.create(user=user, product=product, purpose=product.purpose, amount=product.amount,
                                         provider=provider.name, related_type=related_type, related_id=related_id)
    try:
        checkout = provider.create_checkout(payment)
    except GatewayError as exc:
        payment.status, payment.failure_reason, payment.completed_at = Payment.Status.FAILED, "Could not start the payment at the gateway.", timezone.now()
        payment.save(update_fields=["status", "failure_reason", "completed_at"])
        raise
    payment.provider_reference = checkout["provider_reference"]
    payment.save(update_fields=["provider_reference"])
    return payment, checkout


def _finish(payment, status, reason="", transaction_id=""):
    payment.status = status
    payment.failure_reason = reason if status == Payment.Status.FAILED else ""
    payment.completed_at = timezone.now()
    fields = ["status", "failure_reason", "completed_at"]
    if transaction_id and status == Payment.Status.SUCCEEDED:
        payment.transaction_id = transaction_id
        fields.append("transaction_id")
    payment.save(update_fields=fields)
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
    """Ask the gateway (server to server) for the real status. The caller can trigger this but can never influence the answer.
    A gateway outage raises GatewayError and leaves the payment pending (we never guess)."""
    if payment.status != Payment.Status.PENDING:
        return payment
    result = get_provider(payment.provider).fetch_status(payment)
    if isinstance(result, str):  # legacy providers returned a bare status string
        result = StatusResult(result)
    if result and result.status in ("succeeded", "failed"):
        with transaction.atomic():
            locked = Payment.objects.select_for_update().get(pk=payment.pk)
            if locked.status == Payment.Status.PENDING:
                if result.status == "succeeded" and result.transaction_id and Payment.objects.filter(
                        provider=locked.provider, transaction_id=result.transaction_id).exclude(pk=locked.pk).exists():
                    logger.error("Gateway transaction %s already settled another payment; refusing to reuse it", result.transaction_id)
                    return locked
                _finish(locked, result.status, result.reason, result.transaction_id)
            payment = locked
    return payment


def reconcile(older_than_minutes=5, now=None):
    """Safety net for customers who paid but never came back to our callback. Run from cron every few minutes:

        python manage.py reconcile_payments

    - pending gateway payments older than `older_than_minutes` are checked with the gateway
    - pending payments older than PAYMENT_PENDING_TTL_MINUTES that the gateway still has not completed are marked failed (expired)
    - payments the customer cancelled in the last 24 h are re-checked: money that arrived after a local cancel must not be lost
    Returns a dict of counters. A gateway outage changes nothing."""
    now = now or timezone.now()
    ttl = timedelta(minutes=settings.PAYMENT_PENDING_TTL_MINUTES)
    out = {"checked": 0, "succeeded": 0, "failed": 0, "expired": 0, "recovered_after_cancel": 0, "gateway_errors": 0}
    gateway = ~models_Q(provider="sandbox")
    pending = Payment.objects.filter(gateway, status=Payment.Status.PENDING, created_at__lte=now - timedelta(minutes=older_than_minutes))
    for p in pending:
        out["checked"] += 1
        try:
            p = refresh_from_provider(p)
        except (GatewayError, PaymentsUnavailable):
            out["gateway_errors"] += 1
            continue
        if p.status == Payment.Status.SUCCEEDED:
            out["succeeded"] += 1
        elif p.status == Payment.Status.FAILED:
            out["failed"] += 1
        elif p.created_at <= now - ttl:
            _finish(p, Payment.Status.FAILED, "The payment was not completed in time.")
            out["expired"] += 1
    cancelled = Payment.objects.filter(gateway, status=Payment.Status.CANCELLED, created_at__gte=now - timedelta(hours=24))
    for p in cancelled:
        try:
            result = get_provider(p.provider).fetch_status(p)
        except (GatewayError, PaymentsUnavailable):
            out["gateway_errors"] += 1
            continue
        if isinstance(result, StatusResult) and result.status == "succeeded":
            logger.warning("Payment %s was cancelled locally but the gateway confirms it was paid; recovering", p.pk)
            _finish(p, Payment.Status.SUCCEEDED, transaction_id=result.transaction_id)
            out["recovered_after_cancel"] += 1
    return out
