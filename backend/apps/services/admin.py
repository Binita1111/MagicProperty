from django.contrib import admin

from .models import ServiceListing, ServiceLocation, ServiceProvider, ServiceRequest


class LocationInline(admin.TabularInline):
    model = ServiceLocation
    extra = 0


@admin.register(ServiceProvider)
class ProviderAdmin(admin.ModelAdmin):
    list_display = ["display_name", "user", "experience_years", "is_verified", "created_at"]
    list_filter = ["is_verified", "categories"]
    search_fields = ["display_name", "user__email"]
    actions = ["verify", "unverify"]
    inlines = [LocationInline]

    @admin.action(description="Mark selected providers as verified")
    def verify(self, request, qs):
        qs.update(is_verified=True)

    @admin.action(description="Remove verification")
    def unverify(self, request, qs):
        qs.update(is_verified=False)


@admin.register(ServiceListing)
class ListingAdmin(admin.ModelAdmin):
    list_display = ["title", "provider", "category", "price_from", "is_active"]
    list_filter = ["is_active", "category"]
    search_fields = ["title", "provider__display_name"]


@admin.register(ServiceRequest)
class RequestAdmin(admin.ModelAdmin):
    list_display = ["id", "listing", "requester", "status", "created_at"]
    list_filter = ["status"]
    search_fields = ["requester__email", "listing__title"]
