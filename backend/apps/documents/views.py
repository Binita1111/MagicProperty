from django.contrib.auth import get_user_model
from django.http import FileResponse
from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.permissions import IsAdminOrReadOnly
from apps.notifications.models import Notification
from apps.notifications.services import notify

from . import services
from .models import Document, DocumentCategory
from .serializers import DocumentCategorySerializer, DocumentSerializer, ShareSerializer, UpdateSerializer

User = get_user_model()


@extend_schema(tags=["Documents"])
class DocumentCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = DocumentCategorySerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = None
    filterset_fields = ["kind"]

    def get_queryset(self):
        qs = DocumentCategory.objects.all()
        u = self.request.user
        return qs if (u.is_authenticated and u.is_platform_admin) else qs.filter(is_active=True)

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticated()]
        return super().get_permissions()


@extend_schema(tags=["Documents"])
class DocumentViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    filterset_fields = ["category", "is_template", "property"]
    search_fields = ["title", "description", "original_name"]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.action == "download" else super().get_throttles()

    throttle_scope = "download"

    def get_serializer_class(self):
        return UpdateSerializer if self.action in ("partial_update", "update") else DocumentSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Document.objects.none()
        qs = services.visible_documents(self.request.user)
        if self.request.query_params.get("mine"):
            qs = qs.filter(owner=self.request.user)
        return qs

    def _require_owner(self, doc):
        if doc.owner_id != self.request.user.id and not self.request.user.is_platform_admin:
            raise NotFound()  # same answer as "doesn't exist": don't reveal that it exists

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    def perform_update(self, serializer):
        self._require_owner(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        self._require_owner(instance)
        instance.file.delete(save=False)
        instance.delete()

    @extend_schema(responses={(200, "application/octet-stream"): bytes})
    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        doc = self.get_object()  # queryset already limited to documents this user may see
        try:
            handle = doc.file.open("rb")
        except FileNotFoundError:
            raise NotFound("The stored file is missing.")
        resp = FileResponse(handle, as_attachment=True, filename=doc.original_name, content_type=doc.content_type)
        resp["X-Content-Type-Options"] = "nosniff"
        resp["Cache-Control"] = "private, no-store"
        return resp

    @extend_schema(request=ShareSerializer, responses=DocumentSerializer)
    @action(detail=True, methods=["post"])
    def share(self, request, pk=None):
        doc = self.get_object()
        self._require_owner(doc)
        s = ShareSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        target = User.objects.filter(email__iexact=s.validated_data["email"], is_active=True).first()
        if not target or target == doc.owner:
            raise ValidationError("No other active user found with that email.")
        doc.shared_with.add(target)
        notify(target, Notification.Kind.SYSTEM, "A document was shared with you", doc.title, related=("document", doc.pk))
        return Response({"shared_with": doc.shared_with.count()})

    @extend_schema(request=ShareSerializer, responses=DocumentSerializer)
    @action(detail=True, methods=["post"])
    def unshare(self, request, pk=None):
        doc = self.get_object()
        self._require_owner(doc)
        s = ShareSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        doc.shared_with.remove(*User.objects.filter(email__iexact=s.validated_data["email"]))
        return Response({"shared_with": doc.shared_with.count()})
