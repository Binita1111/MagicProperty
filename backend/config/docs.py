from django.conf import settings
from rest_framework.permissions import BasePermission


class DocsEnabled(BasePermission):
    """The API schema / Swagger page list every endpoint. They are on in development and off in production unless API_DOCS_ENABLED=True."""

    def has_permission(self, request, view):
        return bool(settings.API_DOCS_ENABLED)
