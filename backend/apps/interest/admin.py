from django.contrib import admin

from .models import InterestRegistration


@admin.register(InterestRegistration)
class InterestRegistrationAdmin(admin.ModelAdmin):
    list_display = ["full_name", "email", "role", "location", "status", "created_at"]
    list_filter = ["role", "status", "created_at"]
    search_fields = ["full_name", "email", "phone", "location"]
    readonly_fields = ["created_at", "updated_at", "submitted_by"]
    ordering = ["-created_at"]
    list_per_page = 30
