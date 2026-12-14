from django.db.models import Q
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import SAFE_METHODS, BasePermission, IsAuthenticated
from rest_framework.response import Response

from apps.accounts.models import log_action
from apps.accounts.permissions import IsPlatformAdmin, IsProvider
from apps.notifications.models import Notification
from apps.notifications.services import notify

from .filters import ListingFilter, ProviderFilter
from .models import ServiceListing, ServiceProvider, ServiceRequest
from .serializers import (
    RequestStatusSerializer, ServiceListingSerializer, ServiceProviderSerializer, ServiceRequestSerializer,
)


class ProviderOwnerOrReadOnly(IsProvider):
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return super().has_permission(request, view)

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        owner_id = obj.user_id if isinstance(obj, ServiceProvider) else obj.provider.user_id
        return request.user.is_platform_admin or owner_id == request.user.id


class ProviderViewSet(viewsets.ModelViewSet):
    serializer_class = ServiceProviderSerializer
    filterset_class = ProviderFilter
    search_fields = ["display_name", "bio", "qualifications", "categories__name"]
    ordering_fields = ["experience_years", "created_at"]
    def get_queryset(self):
        qs = ServiceProvider.objects.select_related("user").prefetch_related(
            "categories", "locations", "listings"
        ).distinct()
        user = self.request.user
        if user.is_authenticated and user.is_platform_admin:
            return qs
        return qs.filter(user__is_active=True)

    def get_permissions(self):
        if self.action == "verify":
            return [IsPlatformAdmin()]
        return [ProviderOwnerOrReadOnly()]

    def perform_create(self, serializer):
        if ServiceProvider.objects.filter(user=self.request.user).exists():
            raise ValidationError("You already have a professional profile.")
        # Professional profiles are published immediately. is_verified remains
        # a separate trust indicator and is not automatically granted.
        serializer.save(user=self.request.user)

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        provider = self.get_object()
        provider.is_verified = request.data.get("verified", True) in (True, "true", "True", 1)
        provider.save(update_fields=["is_verified"])
        log_action(request.user, "verify_provider" if provider.is_verified else "unverify_provider", f"provider:{pk}")
        notify(provider.user, Notification.Kind.ACCOUNT,
               "Your professional profile is now verified" if provider.is_verified else "Your verification was removed",
               related=("provider", provider.pk))
        return Response(self.get_serializer(provider).data)


class ListingViewSet(viewsets.ModelViewSet):
    serializer_class = ServiceListingSerializer
    filterset_class = ListingFilter
    search_fields = ["title", "description", "provider__display_name"]
    ordering_fields = ["price_from", "created_at"]

    def get_permissions(self):
        return [ProviderOwnerOrReadOnly()]

    def get_queryset(self):
        qs = ServiceListing.objects.select_related("provider").distinct()
        u = self.request.user
        if u.is_authenticated and (u.is_platform_admin or self.request.query_params.get("mine")):
            return qs if u.is_platform_admin else qs.filter(provider__user=u)
        return qs.filter(is_active=True, provider__user__is_active=True)

    def perform_create(self, serializer):
        provider = ServiceProvider.objects.filter(user=self.request.user).first()
        if not provider:
            raise ValidationError("Create your professional profile first.")
        # New service listings are published immediately after validation.
        serializer.save(provider=provider, is_active=True)


class ServiceRequestViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                            viewsets.GenericViewSet):
    serializer_class = ServiceRequestSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["status", "listing"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return ServiceRequest.objects.none()
        u = self.request.user
        qs = ServiceRequest.objects.select_related("listing", "listing__provider")
        if u.is_platform_admin:
            return qs
        return qs.filter(Q(requester=u) | Q(listing__provider__user=u))

    def perform_create(self, serializer):
        req = serializer.save(requester=self.request.user)
        notify(req.listing.provider.user, Notification.Kind.SERVICE_REQUEST, "New service request",
               f"Request for \"{req.listing.title}\".", related=("service_request", req.pk))

    @action(detail=True, methods=["post"], url_path="set-status")
    def set_status(self, request, pk=None):
        req = self.get_object()
        s = RequestStatusSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        new = s.validated_data["status"]
        is_provider = req.listing.provider.user_id == request.user.id
        is_requester = req.requester_id == request.user.id
        # Providers answer/complete; requesters may only cancel.
        if new == "cancelled" and not is_requester:
            raise PermissionDenied("Only the requester can cancel.")
        if new != "cancelled" and not is_provider:
            raise PermissionDenied("Only the service provider can do this.")
        if req.status in ("completed", "cancelled", "rejected"):
            raise ValidationError("This request is already closed.")
        req.status = new
        req.save(update_fields=["status", "updated_at"])
        other = req.requester if is_provider else req.listing.provider.user
        notify(other, Notification.Kind.SERVICE_REQUEST_UPDATE, f"Service request {new}",
               f"\"{req.listing.title}\" is now {new}.", related=("service_request", req.pk))
        return Response(self.get_serializer(req).data)
