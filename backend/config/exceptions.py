"""Central API error handling."""
from django.db.models import ProtectedError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


def api_exception_handler(exc, context):
    """
    Deleting something that is still referenced (a category used by properties, a payment product with payments,
    a document category with documents) is a normal admin action that must be refused politely, not crash with a 500.
    """
    if isinstance(exc, ProtectedError):
        return Response(
            {"detail": "This item is still in use, so it cannot be deleted. Deactivate it instead."},
            status=status.HTTP_409_CONFLICT,
        )
    return drf_exception_handler(exc, context)
