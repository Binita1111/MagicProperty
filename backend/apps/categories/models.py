from django.db import models


class Category(models.Model):
    """One table for every kind of category, so admins can add them without code changes."""

    class Kind(models.TextChoices):
        PROPERTY_TYPE = "property_type", "Property type"
        PROVIDER_TYPE = "provider_type", "Professional / provider type"
        MATERIAL = "material", "Construction material"
        FEATURE = "feature", "Platform feature"

    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=120, unique=True)
    kind = models.CharField(max_length=20, choices=Kind.choices, db_index=True)
    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="children")
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        verbose_name_plural = "categories"
        ordering = ["kind", "name"]

    def __str__(self):
        return f"{self.name} ({self.kind})"
