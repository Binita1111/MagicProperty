from django.contrib import admin

from .models import CostEstimate, CostRate


@admin.register(CostRate)
class CostRateAdmin(admin.ModelAdmin):
    list_display = ["category", "district", "building_type", "quality", "basis", "rate_npr", "source",
                    "effective_date", "is_active", "last_updated"]
    list_filter = ["category", "is_active", "building_type", "quality"]
    search_fields = ["district", "source"]


@admin.register(CostEstimate)
class CostEstimateAdmin(admin.ModelAdmin):
    list_display = ["id", "user", "district", "building_type", "built_up_area_sqft", "total_cost", "created_at"]
    list_filter = ["building_type", "quality"]
    search_fields = ["user__email", "district"]
    readonly_fields = ["breakdown", "warnings", "total_cost", "created_at"]
