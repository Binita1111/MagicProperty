from django.db.models import Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import log_action
from apps.accounts.permissions import IsPlatformAdmin
from apps.notifications.models import Notification
from apps.notifications.services import notify, notify_admins

from .filters import PropertyFilter
from .models import FavoriteProperty, Property, PropertyImage
from .permissions import IsOwnerOrAdmin, SellerWriteOrReadOnly
from .serializers import (
    PropertyImageSerializer, PropertySerializer, RejectSerializer, SellerStatusSerializer,
)


class PropertyViewSet(viewsets.ModelViewSet):
    serializer_class = PropertySerializer
    filterset_class = PropertyFilter
    search_fields = ["title", "description", "district", "municipality", "address"]
    ordering_fields = ["price", "created_at", "land_area"]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_permissions(self):
        if self.action in ("approve", "reject"):
            return [IsPlatformAdmin()]
        if self.action in ("favorite",):
            return [IsAuthenticated()]
        return [SellerWriteOrReadOnly(), IsOwnerOrAdmin()]

    def get_queryset(self):
        qs = Property.objects.select_related("seller", "category").prefetch_related("images")
        u = self.request.user
        if u.is_authenticated and u.is_platform_admin:
            return qs
        public = Q(status=Property.Status.APPROVED)
        if u.is_authenticated:
            return qs.filter(public | Q(seller=u))
        return qs.filter(public)

    def perform_create(self, serializer):
        prop = serializer.save(seller=self.request.user)  # seller comes from the token, not the request body
        notify_admins(Notification.Kind.SYSTEM, "New property awaiting approval", f'"{prop.title}" was submitted for review.', related=("moderation", prop.pk))

    def perform_update(self, serializer):
        # Edits by a seller go back to moderation so approved text can't be swapped out unseen.
        extra = {}
        was_pending = serializer.instance.status == Property.Status.PENDING
        if not self.request.user.is_platform_admin:
            extra["status"] = Property.Status.PENDING
        prop = serializer.save(**extra)
        if extra and not was_pending:  # an edit sent a live/rejected listing back to moderation
            notify_admins(Notification.Kind.SYSTEM, "Property edited: review needed", f'"{prop.title}" was edited and needs approval again.', related=("moderation", prop.pk))

    def perform_destroy(self, instance):
        # Deactivate rather than erase, so inquiries/history stay consistent.
        instance.status = Property.Status.INACTIVE
        instance.save(update_fields=["status"])

    # ---- seller actions ----
    @action(detail=True, methods=["post"], url_path="images")
    def upload_image(self, request, pk=None):
        prop = self.get_object()
        self.check_object_permissions(request, prop)
        s = PropertyImageSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        s.save(property=prop)
        return Response(s.data, status=201)

    @action(detail=True, methods=["delete"], url_path=r"images/(?P<image_id>\d+)")
    def delete_image(self, request, pk=None, image_id=None):
        prop = self.get_object()
        self.check_object_permissions(request, prop)
        deleted, _ = PropertyImage.objects.filter(property=prop, pk=image_id).delete()
        return Response(status=204 if deleted else 404)

    @action(detail=True, methods=["post"], url_path="set-status")
    def set_status(self, request, pk=None):
        prop = self.get_object()
        self.check_object_permissions(request, prop)
        s = SellerStatusSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if prop.status in (Property.Status.PENDING, Property.Status.REJECTED) and \
                s.validated_data["status"] != "inactive" and not request.user.is_platform_admin:
            raise PermissionDenied("Only approved listings can be marked sold.")
        prop.status = s.validated_data["status"]
        prop.save(update_fields=["status"])
        if prop.status == Property.Status.PENDING:  # resubmitted by the seller
            notify_admins(Notification.Kind.SYSTEM, "Property resubmitted for approval", f'"{prop.title}" is waiting for review.', related=("moderation", prop.pk))
        return Response(PropertySerializer(prop, context={"request": request}).data)

    # ---- admin actions ----
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        prop = self.get_object()
        prop.status, prop.rejection_reason = Property.Status.APPROVED, ""
        prop.save(update_fields=["status", "rejection_reason"])
        log_action(request.user, "approve_property", f"property:{prop.pk}")
        notify(prop.seller, Notification.Kind.PROPERTY_APPROVED, "Your property was approved",
               f"\"{prop.title}\" is now visible to buyers.", related=("property", prop.pk))
        return Response(PropertySerializer(prop, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        prop = self.get_object()
        s = RejectSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        prop.status, prop.rejection_reason = Property.Status.REJECTED, s.validated_data["reason"]
        prop.save(update_fields=["status", "rejection_reason"])
        log_action(request.user, "reject_property", f"property:{prop.pk}")
        notify(prop.seller, Notification.Kind.PROPERTY_REJECTED, "Your property was rejected",
               f"\"{prop.title}\": {prop.rejection_reason}", related=("property", prop.pk))
        return Response(PropertySerializer(prop, context={"request": request}).data)

    # ---- favorites ----
    @action(detail=True, methods=["post", "delete"])
    def favorite(self, request, pk=None):
        prop = self.get_object()
        if request.method == "POST":
            _, created = FavoriteProperty.objects.get_or_create(user=request.user, property=prop)
            return Response({"favorited": True}, status=201 if created else 200)
        FavoriteProperty.objects.filter(user=request.user, property=prop).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FavoriteListView(viewsets.ReadOnlyModelViewSet):
    """GET /api/favorites/ : the logged-in user's saved properties."""

    serializer_class = PropertySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Property.objects.none()
        return Property.objects.filter(
            favorited_by__user=self.request.user, status=Property.Status.APPROVED
        ).select_related("seller", "category").prefetch_related("images")
