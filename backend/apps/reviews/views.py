from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS, BasePermission, IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from apps.accounts.models import log_action
from apps.accounts.permissions import IsPlatformAdmin
from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import Review
from .serializers import ModerationSerializer, ReviewSerializer


class AuthorOrAdmin(BasePermission):
    """Authors edit/delete their own review. Admins may delete (moderate) any review but not edit its text."""

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        if request.method == "DELETE":
            return obj.author_id == request.user.id or request.user.is_platform_admin
        return obj.author_id == request.user.id


@extend_schema(tags=["Reviews"])
class ReviewViewSet(viewsets.ModelViewSet):
    serializer_class = ReviewSerializer
    filterset_fields = ["property", "provider", "rating", "author"]
    ordering_fields = ["created_at", "rating"]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_permissions(self):
        if self.action in ("hide", "unhide"):
            return [IsPlatformAdmin()]
        return [IsAuthenticatedOrReadOnly(), AuthorOrAdmin()]

    def get_queryset(self):
        qs = Review.objects.select_related("author")
        u = self.request.user
        if u.is_authenticated and u.is_platform_admin:
            return qs
        if u.is_authenticated:  # public sees visible reviews; authors also see their own hidden ones
            from django.db.models import Q
            return qs.filter(Q(is_hidden=False) | Q(author=u))
        return qs.filter(is_hidden=False)

    def perform_create(self, serializer):
        review = serializer.save(author=self.request.user)
        if review.property_id:
            owner, label, link = review.property.seller, review.property.title, ("property", review.property_id)
        else:
            owner, label, link = review.provider.user, review.provider.display_name, ("provider", review.provider_id)
        notify(owner, Notification.Kind.NEW_REVIEW, "New review received",
               f"{review.rating}/5 stars on {label}.", related=link)

    @extend_schema(request=ModerationSerializer, responses=ReviewSerializer)
    @action(detail=True, methods=["post"])
    def hide(self, request, pk=None):
        review = self.get_object()
        s = ModerationSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        review.is_hidden, review.moderation_note = True, s.validated_data.get("note", "")
        review.save(update_fields=["is_hidden", "moderation_note"])
        log_action(request.user, "hide_review", f"review:{review.pk}")
        return Response(self.get_serializer(review).data)

    @extend_schema(request=None, responses=ReviewSerializer)
    @action(detail=True, methods=["post"])
    def unhide(self, request, pk=None):
        review = self.get_object()
        review.is_hidden, review.moderation_note = False, ""
        review.save(update_fields=["is_hidden", "moderation_note"])
        log_action(request.user, "unhide_review", f"review:{review.pk}")
        return Response(self.get_serializer(review).data)
