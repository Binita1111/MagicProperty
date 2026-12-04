from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class Review(models.Model):
    """A review is for exactly ONE target: a property OR a service provider."""

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews")
    property = models.ForeignKey("properties.Property", null=True, blank=True, on_delete=models.CASCADE,
                                 related_name="reviews")
    provider = models.ForeignKey("services.ServiceProvider", null=True, blank=True, on_delete=models.CASCADE,
                                 related_name="reviews")
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    comment = models.TextField(max_length=2000, blank=True)
    is_hidden = models.BooleanField(default=False, help_text="Hidden by an admin moderator.")
    moderation_note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(Q(property__isnull=False, provider__isnull=True) |
                           Q(property__isnull=True, provider__isnull=False)),
                name="review_exactly_one_target"),
            models.CheckConstraint(condition=Q(rating__gte=1, rating__lte=5), name="review_rating_1_to_5"),
            models.UniqueConstraint(fields=["author", "property"], condition=Q(property__isnull=False),
                                    name="one_review_per_user_property"),
            models.UniqueConstraint(fields=["author", "provider"], condition=Q(provider__isnull=False),
                                    name="one_review_per_user_provider"),
        ]
