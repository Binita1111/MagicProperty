from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.notifications.models import Notification
from apps.notifications.services import notify

from .models import PropertyInquiry
from .serializers import InquirySerializer, RespondSerializer


class InquiryViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                     viewsets.GenericViewSet):
    """Buyers see inquiries they sent; sellers see inquiries on their properties."""

    serializer_class = InquirySerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["status", "property"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return PropertyInquiry.objects.none()
        u = self.request.user
        qs = PropertyInquiry.objects.select_related("property", "buyer")
        if u.is_platform_admin:
            return qs
        if self.request.query_params.get("box") == "received":
            return qs.filter(property__seller=u)
        if self.request.query_params.get("box") == "sent":
            return qs.filter(buyer=u)
        return qs.filter(Q(buyer=u) | Q(property__seller=u))

    def perform_create(self, serializer):
        inq = serializer.save(buyer=self.request.user)
        notify(inq.property.seller, Notification.Kind.NEW_INQUIRY, "New inquiry on your property",
               f"Someone asked about \"{inq.property.title}\".", related=("inquiry", inq.pk))

    @action(detail=True, methods=["post"])
    def respond(self, request, pk=None):
        inquiry = self.get_object()
        if inquiry.property.seller_id != request.user.id and not request.user.is_platform_admin:
            raise PermissionDenied("Only the property's seller can respond.")
        if inquiry.status == PropertyInquiry.Status.CLOSED:
            raise ValidationError("This inquiry is closed and cannot receive further responses.")
        s = RespondSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            inquiry.mark_responded(s.validated_data["response"])
        except DjangoValidationError as exc:
            # The model-level check also protects against concurrent or non-API updates.
            raise ValidationError(exc.messages) from exc
        notify(inquiry.buyer, Notification.Kind.INQUIRY_RESPONSE, "The seller responded to your inquiry",
               f"About \"{inquiry.property.title}\".", related=("inquiry", inquiry.pk))
        return Response(self.get_serializer(inquiry).data)

    @action(detail=True, methods=["post"])
    def close(self, request, pk=None):
        inquiry = self.get_object()
        if inquiry.property.seller_id != request.user.id and inquiry.buyer_id != request.user.id:
            raise PermissionDenied()
        inquiry.status = PropertyInquiry.Status.CLOSED
        inquiry.save(update_fields=["status"])
        return Response(self.get_serializer(inquiry).data)
