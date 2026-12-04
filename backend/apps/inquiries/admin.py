from django.contrib import admin

from .models import PropertyInquiry


@admin.register(PropertyInquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = ["id", "property", "buyer", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["buyer__email", "property__title", "message"]
