from django.contrib import admin

from .models import Review


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ["id", "author", "property", "provider", "rating", "is_hidden", "created_at"]
    list_filter = ["is_hidden", "rating"]
    search_fields = ["author__email", "comment"]
    actions = ["hide_selected", "unhide_selected"]

    @admin.action(description="Hide selected reviews")
    def hide_selected(self, request, qs):
        qs.update(is_hidden=True)

    @admin.action(description="Unhide selected reviews")
    def unhide_selected(self, request, qs):
        qs.update(is_hidden=False)
