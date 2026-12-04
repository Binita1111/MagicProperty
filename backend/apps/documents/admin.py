from django.contrib import admin

from .models import Document, DocumentCategory


@admin.register(DocumentCategory)
class DocumentCategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "kind", "is_active"]
    list_filter = ["kind", "is_active"]
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ["title", "owner", "category", "is_template", "size", "created_at"]
    list_filter = ["is_template", "category"]
    search_fields = ["title", "owner__email", "original_name"]
    readonly_fields = ["original_name", "content_type", "size", "created_at"]
