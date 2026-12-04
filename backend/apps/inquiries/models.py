from django.conf import settings
from django.db import models, transaction
from django.utils import timezone
from django.core.exceptions import ValidationError

from apps.properties.models import Property


class PropertyInquiry(models.Model):
    class Status(models.TextChoices):
        NEW = "new", "New"
        RESPONDED = "responded", "Responded"
        CLOSED = "closed", "Closed"

    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="inquiries")
    buyer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="inquiries")
    message = models.TextField(max_length=2000)
    contact_phone = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.NEW, db_index=True)
    response = models.TextField(blank=True)
    responded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "property inquiries"
        ordering = ["-created_at"]

    def mark_responded(self, text):
        """Record a seller response without allowing a closed inquiry to reopen."""
        with transaction.atomic():
            inquiry = type(self).objects.select_for_update().get(pk=self.pk)
            if inquiry.status == self.Status.CLOSED:
                raise ValidationError("This inquiry is closed and cannot receive further responses.")

            inquiry.response = text
            inquiry.status = self.Status.RESPONDED
            inquiry.responded_at = timezone.now()
            inquiry.save(update_fields=["response", "status", "responded_at"])

        self.response = inquiry.response
        self.status = inquiry.status
        self.responded_at = inquiry.responded_at
