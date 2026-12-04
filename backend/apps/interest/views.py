from rest_framework import permissions, viewsets

from apps.accounts.permissions import IsPlatformAdmin

from .models import InterestRegistration
from .serializers import InterestRegistrationSerializer


class InterestRegistrationViewSet(viewsets.ModelViewSet):
    serializer_class = InterestRegistrationSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]
    search_fields = ["full_name", "email", "phone", "location"]
    filterset_fields = ["role", "status"]
    ordering_fields = ["created_at", "status", "role"]
    ordering = ["-created_at"]

    def get_queryset(self):
        if self.request.user.is_authenticated and self.request.user.is_platform_admin:
            return InterestRegistration.objects.select_related("submitted_by").all()
        return InterestRegistration.objects.none()

    def get_permissions(self):
        if self.action == "create" or self.request.method == "OPTIONS":
            return [permissions.AllowAny()]
        return [IsPlatformAdmin()]

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        serializer.save(submitted_by=user, status=InterestRegistration.Status.NEW)
