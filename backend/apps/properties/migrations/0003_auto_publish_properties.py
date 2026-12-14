from django.db import migrations, models


def publish_existing_pending_properties(apps, schema_editor):
    Property = apps.get_model("properties", "Property")
    Property.objects.filter(status="pending").update(status="approved")


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0002_property_features"),
    ]

    operations = [
        migrations.RunPython(publish_existing_pending_properties, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="property",
            name="status",
            field=models.CharField(
                choices=[
                    ("pending", "Pending approval"),
                    ("approved", "Approved"),
                    ("rejected", "Rejected"),
                    ("sold", "Sold"),
                    ("inactive", "Inactive"),
                ],
                db_index=True,
                default="approved",
                max_length=10,
            ),
        ),
    ]
