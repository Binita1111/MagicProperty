
from django.db import models


class Property(models.Model):
    PROPERTY_TYPES = [
        ("house", "House"),
        ("land", "Land"),
        ("apartment", "Apartment"),
        ("commercial", "Commercial"),
    ]

    title = models.CharField(max_length=200)

    property_type = models.CharField(
        max_length=20,
        choices=PROPERTY_TYPES
    )

    location = models.CharField(max_length=200)

    price = models.DecimalField(
        max_digits=14,
        decimal_places=2
    )

    description = models.TextField()

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    def __str__(self):
        return self.title
