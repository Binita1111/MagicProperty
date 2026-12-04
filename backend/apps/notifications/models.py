from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Kind(models.TextChoices):
        NEW_INQUIRY = "new_inquiry", "New inquiry"
        INQUIRY_RESPONSE = "inquiry_response", "Inquiry response"
        SERVICE_REQUEST = "service_request", "New service request"
        SERVICE_REQUEST_UPDATE = "service_request_update", "Service request update"
        PROPERTY_APPROVED = "property_approved", "Property approved"
        PROPERTY_REJECTED = "property_rejected", "Property rejected"
        NEW_REVIEW = "new_review", "New review"
        ACCOUNT = "account", "Account update"
        PAYMENT = "payment", "Payment update"
        SYSTEM = "system", "System"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=30, choices=Kind.choices, db_index=True)
    title = models.CharField(max_length=150)
    message = models.TextField(blank=True)
    # A loose pointer to the thing the notification is about (e.g. "property", 12) so the app can link to it.
    related_type = models.CharField(max_length=40, blank=True)
    related_id = models.PositiveIntegerField(null=True, blank=True)
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "is_read"])]

    def __str__(self):
        return f"{self.user_id}: {self.title}"
