# Generated for MagicProperty interest registration.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL)]

    operations = [
        migrations.CreateModel(
            name="InterestRegistration",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("full_name", models.CharField(max_length=120)),
                ("email", models.EmailField(db_index=True, max_length=254)),
                ("phone", models.CharField(blank=True, max_length=25)),
                ("role", models.CharField(choices=[("buyer", "Buyer"), ("seller", "Seller"), ("owner", "Property Owner"), ("investor", "Investor"), ("broker", "Broker / Agent"), ("valuer", "Property Valuer"), ("engineer", "Engineer"), ("designer", "Architect / Designer"), ("contractor", "Contractor"), ("supplier", "Material Supplier"), ("legal", "Legal Professional"), ("property_manager", "Property Manager"), ("financial_institution", "Financial Institution"), ("other", "Other")], max_length=32)),
                ("location", models.CharField(blank=True, max_length=120)),
                ("message", models.TextField(blank=True)),
                ("status", models.CharField(choices=[("new", "New"), ("contacted", "Contacted"), ("converted", "Converted"), ("closed", "Closed")], db_index=True, default="new", max_length=16)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("submitted_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="interest_registrations", to=settings.AUTH_USER_MODEL)),
            ],
            options={"verbose_name": "Interest registration", "verbose_name_plural": "Interest registrations", "ordering": ["-created_at"]},
        ),
    ]
