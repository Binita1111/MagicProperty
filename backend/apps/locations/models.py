from django.db import models


class District(models.Model):
    """One of Nepal's 77 districts. Properties and providers store the district NAME (so existing data keeps working);
    this table is the canonical list the dropdowns and filters are built from."""

    name = models.CharField(max_length=60, unique=True)
    province = models.CharField(max_length=30, db_index=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.province})"


class Municipality(models.Model):
    """A city / municipality inside a district. The seeded list is PARTIAL (well-known urban municipalities); administrators can add more.
    Listing forms still accept free text for the area, so a missing entry never blocks a seller."""

    district = models.ForeignKey(District, on_delete=models.CASCADE, related_name="municipalities")
    name = models.CharField(max_length=80)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "municipalities"
        constraints = [models.UniqueConstraint(fields=["district", "name"], name="unique_municipality_per_district")]

    def __str__(self):
        return f"{self.name}, {self.district.name}"
