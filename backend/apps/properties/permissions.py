from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.accounts.permissions import IsSeller


class IsOwnerOrAdmin(BasePermission):
    """Object-level rule: only the listing's seller (or an admin) may change it."""

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        return request.user.is_platform_admin or obj.seller_id == request.user.id


class SellerWriteOrReadOnly(IsSeller):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return super().has_permission(request, view)
