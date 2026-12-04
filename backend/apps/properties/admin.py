from django.contrib import admin

from .models import FavoriteProperty, Property, PropertyImage


class ImageInline(admin.TabularInline):
    model = PropertyImage
    extra = 0


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = ["title", "seller", "district", "price", "status"]
    list_filter = ["status", "district", "category"]
    search_fields = ["title", "seller__email", "district", "municipality"]
    actions = ["approve", "reject"]
    inlines = [ImageInline]

    @admin.action(description="Approve selected properties")
    def approve(self, request, qs):
        qs.update(status=Property.Status.APPROVED, rejection_reason="")

    @admin.action(description="Reject selected properties")
    def reject(self, request, qs):
        qs.update(status=Property.Status.REJECTED, rejection_reason="Rejected by administrator")


admin.site.register(FavoriteProperty)
