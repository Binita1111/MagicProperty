import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


def new_reference():
    return uuid.uuid4().hex


class PaymentProduct(models.Model):
    """What can be bought, and its price. Prices are set by admins on the SERVER, never sent by the client."""

    class Purpose(models.TextChoices):
        PREMIUM_PROVIDER = "premium_provider", "Premium professional listing"
        FEATURED_PROPERTY = "featured_property", "Featured property listing"
        DOCUMENT_PACKAGE = "document_package", "Paid document package"
        PREMIUM_ESTIMATE = "premium_estimate", "Premium construction estimate"
        OTHER = "other", "Other"

    code = models.SlugField(unique=True)
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    purpose = models.CharField(max_length=20, choices=Purpose.choices, default=Purpose.OTHER)
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return f"{self.code} (NPR {self.amount})"


class Payment(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SUCCEEDED = "succeeded", "Succeeded"
        FAILED = "failed", "Failed"
        CANCELLED = "cancelled", "Cancelled"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payments")
    product = models.ForeignKey(PaymentProduct, on_delete=models.PROTECT, related_name="payments")
    purpose = models.CharField(max_length=20)                       # copied from product at purchase time
    amount = models.DecimalField(max_digits=12, decimal_places=2)   # price snapshot, copied from the product
    currency = models.CharField(max_length=3, default="NPR")
    provider = models.CharField(max_length=30)
    reference = models.CharField(max_length=40, unique=True, default=new_reference, editable=False)
    provider_reference = models.CharField(max_length=100, blank=True)   # our id at the gateway (eSewa transaction_uuid / Khalti pidx)
    transaction_id = models.CharField(max_length=100, blank=True)       # the gateway's own receipt id, set only after verification
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    failure_reason = models.CharField(max_length=255, blank=True)
    related_type = models.CharField(max_length=20, blank=True)
    related_id = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            # one gateway transaction can never settle two different payments
            models.UniqueConstraint(fields=["provider", "transaction_id"], condition=~models.Q(transaction_id=""),
                                    name="unique_provider_transaction_id"),
        ]

    # NOTE: there is deliberately NO field for card numbers, CVV, or any payment credential.


class PaymentEvent(models.Model):
    """One row per webhook delivery. The unique (provider, event_id) pair stops duplicates being processed twice."""

    payment = models.ForeignKey(Payment, null=True, blank=True, on_delete=models.SET_NULL, related_name="events")
    provider = models.CharField(max_length=30)
    event_id = models.CharField(max_length=100)
    status = models.CharField(max_length=20)
    payload = models.JSONField(default=dict)   # only whitelisted, non-sensitive fields are ever stored
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["provider", "event_id"], name="unique_provider_event")]
