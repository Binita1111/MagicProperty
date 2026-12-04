
from rest_framework.permissions import BasePermission, SAFE_METHODS


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        # Anyone can read properties
        if request.method in SAFE_METHODS:
            return True

        # Only authenticated staff can modify properties
        return (
            request.user.is_authenticated
            and request.user.is_staff
        )
