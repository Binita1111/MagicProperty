from django.conf import settings
from django.db import models


class InterestRegistration(models.Model):
    class Role(models.TextChoices):
        BUYER = "buyer", "Buyer"
        SELLER = "seller", "Seller"
        OWNER = "owner", "Property Owner"
        INVESTOR = "investor", "Investor"
        BROKER = "broker", "Broker / Agent"
        VALUER = "valuer", "Property Valuer"
        ENGINEER = "engineer", "Engineer"
        DESIGNER = "designer", "Architect / Designer"
        CONTRACTOR = "contractor", "Contractor"
        SUPPLIER = "supplier", "Material Supplier"
        LEGAL = "legal", "Legal Professional"
        PROPERTY_MANAGER = "property_manager", "Property Manager"
        FINANCIAL_INSTITUTION = "financial_institution", "Financial Institution"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        NEW = "new", "New"
        CONTACTED = "contacted", "Contacted"
        CONVERTED = "converted", "Converted"
        CLOSED = "closed", "Closed"

    full_name = models.CharField(max_length=120)
    email = models.EmailField(max_length=254, db_index=True)
    phone = models.CharField(max_length=25, blank=True)
    role = models.CharField(max_length=32, choices=Role.choices)
    location = models.CharField(max_length=120, blank=True)
    message = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.NEW, db_index=True)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="interest_registrations",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Interest registration"
        verbose_name_plural = "Interest registrations"

    def __str__(self):
        return f"{self.full_name} — {self.get_role_display()}"
