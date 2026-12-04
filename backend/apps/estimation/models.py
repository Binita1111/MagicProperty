from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

COST_CATEGORIES = [
    ("materials", "Materials"), ("labor", "Labor"), ("foundation", "Foundation"), ("structure", "Structure"),
    ("electrical", "Electrical"), ("plumbing", "Plumbing"), ("finishing", "Finishing"),
    ("doors_windows", "Doors and windows"), ("external_works", "External works"),
]
BUILDING_TYPES = [("residential", "Residential house"), ("apartment", "Apartment building"),
                  ("commercial", "Commercial building"), ("industrial", "Industrial building")]
QUALITIES = [("basic", "Basic"), ("standard", "Standard"), ("premium", "Premium")]

DISCLAIMER = ("This is an INDICATIVE estimate calculated from rates configured on the platform. It is not a "
              "quotation, bill of quantities or guarantee of final cost. Actual costs depend on design, site "
              "conditions, material prices and contractor terms. Obtain written quotations from contractors.")


class CostRate(models.Model):
    """A configurable rate. Blank district / building_type / quality means 'applies to any'.

    The platform ships NO prices. Administrators enter rates and must record where each came from.
    """

    class Basis(models.TextChoices):
        BUILTUP = "per_sqft_builtup", "NPR per sq ft of total built-up area"
        FOOTPRINT = "per_sqft_footprint", "NPR per sq ft of footprint (built-up area / floors)"
        PER_FLOOR = "per_floor", "NPR per floor"
        LUMP_SUM = "lump_sum", "NPR lump sum"

    category = models.CharField(max_length=20, choices=COST_CATEGORIES)
    district = models.CharField(max_length=100, blank=True, help_text="Blank = default for all locations")
    building_type = models.CharField(max_length=20, choices=BUILDING_TYPES, blank=True)
    quality = models.CharField(max_length=10, choices=QUALITIES, blank=True)
    basis = models.CharField(max_length=20, choices=Basis.choices, default=Basis.BUILTUP)
    rate_npr = models.DecimalField(max_digits=14, decimal_places=2, validators=[MinValueValidator(0)])
    source = models.CharField(max_length=255, help_text="Where this rate came from (survey, supplier list, govt schedule...)")
    effective_date = models.DateField(help_text="Date the rate was valid on")
    is_active = models.BooleanField(default=True)
    last_updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["category", "district", "building_type", "quality"]
        constraints = [models.UniqueConstraint(fields=["category", "district", "building_type", "quality"],
                                               name="unique_cost_rate_scope")]

    def __str__(self):
        return f"{self.category} {self.district or 'default'} {self.building_type or 'any'}/{self.quality or 'any'}"


class CostEstimate(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="cost_estimates")
    title = models.CharField(max_length=150, blank=True)
    district = models.CharField(max_length=100)
    municipality = models.CharField(max_length=100, blank=True)
    building_type = models.CharField(max_length=20, choices=BUILDING_TYPES)
    built_up_area_sqft = models.DecimalField(max_digits=12, decimal_places=2)
    floors = models.PositiveSmallIntegerField(default=1)
    quality = models.CharField(max_length=10, choices=QUALITIES)
    material_cost = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    labor_cost = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    total_cost = models.DecimalField(max_digits=16, decimal_places=2)
    breakdown = models.JSONField(default=list)   # one line per cost category, with the rate used
    warnings = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
