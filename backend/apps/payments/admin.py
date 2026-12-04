from django.contrib import admin

from .models import Payment, PaymentEvent, PaymentProduct


@admin.register(PaymentProduct)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["code", "name", "purpose", "amount", "is_active"]
    list_filter = ["purpose", "is_active"]


class EventInline(admin.TabularInline):
    model = PaymentEvent
    extra = 0
    can_delete = False
    readonly_fields = ["provider", "event_id", "status", "payload", "note", "created_at"]


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    """Read-only: payment status must only change through verified webhooks, never by hand-editing."""

    list_display = ["reference", "user", "product", "amount", "status", "provider", "created_at"]
    list_filter = ["status", "provider", "purpose"]
    search_fields = ["reference", "provider_reference", "user__email"]
    inlines = [EventInline]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(PaymentEvent)
class EventAdmin(admin.ModelAdmin):
    list_display = ["provider", "event_id", "status", "note", "created_at"]
    list_filter = ["provider", "status"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
