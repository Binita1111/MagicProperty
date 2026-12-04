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
from apps.notifications.services import notify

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
        # Publish valid listings immediately. The seller identity always comes from
        # the authenticated request, and status is read-only in the serializer.
        serializer.save(seller=self.request.user, status=Property.Status.APPROVED)

    def perform_update(self, serializer):
        # Valid seller edits remain visible instead of returning to the approval queue.
        # Admin updates preserve the existing status unless changed by an admin action.
        extra = {}
        if not self.request.user.is_platform_admin:
            extra["status"] = Property.Status.APPROVED
            extra["rejection_reason"] = ""
        serializer.save(**extra)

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
        requested_status = s.validated_data["status"]
        if not request.user.is_platform_admin:
            if prop.status == Property.Status.REJECTED:
                raise PermissionDenied("Rejected listings cannot be reactivated. Please contact support.")
            if requested_status == Property.Status.APPROVED and prop.status != Property.Status.INACTIVE:
                raise PermissionDenied("Only inactive listings can be reactivated.")
            if requested_status == Property.Status.SOLD and prop.status != Property.Status.APPROVED:
                raise PermissionDenied("Only published listings can be marked sold.")
        prop.status = s.validated_data["status"]
        prop.save(update_fields=["status"])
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
