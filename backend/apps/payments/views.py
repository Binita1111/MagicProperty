from drf_spectacular.utils import OpenApiResponse, extend_schema, inline_serializer
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminOrReadOnly

from . import services
from .models import Payment, PaymentProduct
from .providers import PaymentsUnavailable
from .serializers import CreatePaymentSerializer, PaymentSerializer, ProductSerializer


@extend_schema(tags=["Payments"])
class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = None

    def get_queryset(self):
        qs = PaymentProduct.objects.all()
        u = self.request.user
        return qs if u.is_authenticated and u.is_platform_admin else qs.filter(is_active=True)


@extend_schema(tags=["Payments"])
class PaymentViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    filterset_fields = ["status", "purpose"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Payment.objects.none()
        qs = Payment.objects.select_related("product")
        u = self.request.user
        return qs if u.is_platform_admin else qs.filter(user=u)

    def get_serializer_class(self):
        return CreatePaymentSerializer if self.action == "create" else PaymentSerializer

    @extend_schema(request=CreatePaymentSerializer, responses={201: inline_serializer("PaymentCreated", {
        "payment": PaymentSerializer(), "checkout_url": serializers.URLField()})})
    def create(self, request, *args, **kwargs):
        s = CreatePaymentSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        try:
            payment, url = services.create_payment(request.user, s.validated_data["product"],
                                                   s.validated_data.get("related_type", ""),
                                                   s.validated_data.get("related_id"))
        except PaymentsUnavailable:
            return Response({"detail": "Payments are currently unavailable."}, status=503)
        return Response({"payment": PaymentSerializer(payment).data, "checkout_url": url}, status=201)

    @extend_schema(request=None, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        """Re-check the status with the payment provider. Any body sent by the client is ignored."""
        payment = self.get_object()
        try:
            payment = services.refresh_from_provider(payment)
        except PaymentsUnavailable:
            return Response({"detail": "Payments are currently unavailable."}, status=503)
        return Response(PaymentSerializer(payment).data)

    @extend_schema(request=None, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        payment = self.get_object()
        if payment.user_id != request.user.id:
            raise ValidationError("Only the payer can cancel.")
        if payment.status != Payment.Status.PENDING:
            raise ValidationError("Only pending payments can be cancelled.")
        payment.status = Payment.Status.CANCELLED
        payment.save(update_fields=["status"])
        return Response(PaymentSerializer(payment).data)


@extend_schema(tags=["Payments"], request=None, responses={200: OpenApiResponse(description="Acknowledged")})
class WebhookView(APIView):
    """Called by the payment gateway, not by browsers. Authenticated by signature, not by login."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "webhook"

    def get_throttles(self):
        return [ScopedRateThrottle()]

    def post(self, request, provider):
        code, detail = services.process_webhook(provider, request.headers, request.body)
        return Response({"detail": detail}, status=code)
