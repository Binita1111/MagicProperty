from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.categories.models import Category


class Property(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending approval"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        SOLD = "sold", "Sold"
        INACTIVE = "inactive", "Inactive"

    class AreaUnit(models.TextChoices):
        SQFT = "sqft", "Square feet"
        ROPANI = "ropani", "Ropani"
        ANA = "aana", "Aana"
        BIGHA = "bigha", "Bigha"
        KATTHA = "kattha", "Kattha"
        DHUR = "dhur", "Dhur"

    class Ownership(models.TextChoices):
        PRIVATE = "private", "Private (Raikar)"
        GUTHI = "guthi", "Guthi"
        OTHER = "other", "Other"

    seller = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="properties")
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="properties",
                                 limit_choices_to={"kind": "property_type"})
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=14, decimal_places=2, validators=[MinValueValidator(0)])  # NPR
    land_area = models.DecimalField(max_digits=12, decimal_places=3, null=True, blank=True,
                                    validators=[MinValueValidator(0)])
    area_unit = models.CharField(max_length=10, choices=AreaUnit.choices, default=AreaUnit.SQFT)
    building_area = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True,
                                        validators=[MinValueValidator(0)])
    bedrooms = models.PositiveSmallIntegerField(default=0)
    bathrooms = models.PositiveSmallIntegerField(default=0)
    province = models.CharField(max_length=50, blank=True)
    district = models.CharField(max_length=100)
    municipality = models.CharField(max_length=100)
    ward = models.PositiveSmallIntegerField(null=True, blank=True)
    address = models.CharField(max_length=255, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    features = models.JSONField(default=list, blank=True,
                                help_text="List of short feature tags, e.g. [\"parking\", \"garden\"]")
    ownership_type = models.CharField(max_length=10, choices=Ownership.choices, default=Ownership.PRIVATE)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.APPROVED, db_index=True)
    rejection_reason = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "properties"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["district", "municipality"]),
            models.Index(fields=["status", "price"]),
        ]

    def __str__(self):
        return self.title


class PropertyImage(models.Model):
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="properties/%Y/%m/")
    caption = models.CharField(max_length=150, blank=True)
    is_primary = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_primary", "uploaded_at"]


class FavoriteProperty(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="favorites")
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="favorited_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "property"], name="unique_favorite")]
        ordering = ["-created_at"]
