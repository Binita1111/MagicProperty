from rest_framework.permissions import SAFE_METHODS, BasePermission


class IsPlatformAdmin(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user.is_authenticated and request.user.is_platform_admin)


class IsAdminOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return bool(request.user.is_authenticated and request.user.is_platform_admin)


class HasRole(BasePermission):
    """Subclass and set `roles`. Admins always pass."""

    roles = ()

    def has_permission(self, request, view):
        u = request.user
        return bool(u.is_authenticated and (u.is_platform_admin or u.role in self.roles))


class IsSeller(HasRole):
    roles = ("seller",)


class IsProvider(HasRole):
    roles = ("provider",)
