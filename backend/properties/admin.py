

from django.contrib import admin
from .models import Property


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "title",
        "property_type",
        "location",
        "price",
        "created_at",
    ]

    search_fields = ["title", "location"]
    list_filter = ["property_type"]
