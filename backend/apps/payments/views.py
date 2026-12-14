import logging
from urllib.parse import quote

from django.conf import settings
from django.http import HttpResponseRedirect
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
from .providers import GatewayError, InvalidWebhook, PaymentsUnavailable, REGISTRY, available_providers
from .serializers import CreatePaymentSerializer, PaymentSerializer, ProductSerializer

logger = logging.getLogger(__name__)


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
    filterset_fields = ["status", "purpose", "provider", "reference"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Payment.objects.none()
        qs = Payment.objects.select_related("product")
        u = self.request.user
        return qs if u.is_platform_admin else qs.filter(user=u)

    def get_serializer_class(self):
        return CreatePaymentSerializer if self.action == "create" else PaymentSerializer

    @extend_schema(request=CreatePaymentSerializer, responses={201: inline_serializer("PaymentCreated", {
        "payment": PaymentSerializer(), "checkout_url": serializers.URLField(),
        "checkout": serializers.DictField(help_text="{method: GET|POST, url, fields} - redirect the browser exactly like this")})})
    def create(self, request, *args, **kwargs):
        s = CreatePaymentSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        try:
            payment, checkout = services.create_payment(
                request.user, s.validated_data["product"], s.validated_data.get("related_type", ""),
                s.validated_data.get("related_id"), s.validated_data.get("provider"))
        except services.DuplicatePayment as dup:
            return Response({"detail": dup.message, "payment": PaymentSerializer(dup.payment).data}, status=409)
        except PaymentsUnavailable:
            return Response({"detail": "Payments are currently unavailable."}, status=503)
        except GatewayError as exc:
            return Response({"detail": str(exc)}, status=502)
        return Response({"payment": PaymentSerializer(payment).data, "checkout_url": checkout["checkout_url"],
                         "checkout": checkout.get("checkout")}, status=201)

    @extend_schema(request=None, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        """Re-check the status with the payment provider. Any body sent by the client is ignored."""
        payment = self.get_object()
        try:
            payment = services.refresh_from_provider(payment)
        except PaymentsUnavailable:
            return Response({"detail": "Payments are currently unavailable."}, status=503)
        except GatewayError as exc:  # the payment stays pending; we never guess
            return Response({"detail": str(exc), "payment": PaymentSerializer(payment).data}, status=502)
        return Response(PaymentSerializer(payment).data)

    @extend_schema(request=None, responses={200: OpenApiResponse(description="Receipt for a successful payment")})
    @action(detail=True, methods=["get"])
    def receipt(self, request, pk=None):
        """Printable receipt. Only available once the gateway has confirmed the payment."""
        p = self.get_object()
        if p.status != Payment.Status.SUCCEEDED:
            raise ValidationError("A receipt is only available for successful payments.")
        return Response({
            "receipt_number": f"MP-{p.pk:06d}", "reference": p.reference, "transaction_id": p.transaction_id,
            "provider": p.provider, "product": p.product.name, "description": p.product.description,
            "amount": str(p.amount), "currency": p.currency, "paid_at": p.completed_at,
            "payer": {"name": p.user.get_full_name() or p.user.email, "email": p.user.email},
            "related_type": p.related_type, "related_id": p.related_id, "issued_by": "MagicProperty",
        })

    @extend_schema(request=None, responses=PaymentSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        payment = self.get_object()
        if payment.user_id != request.user.id:
            raise ValidationError("Only the payer can cancel.")
        if payment.status != Payment.Status.PENDING:
            raise ValidationError("Only pending payments can be cancelled.")
        try:  # the customer may have paid in another tab: ask the gateway before cancelling
            payment = services.refresh_from_provider(payment)
        except (GatewayError, PaymentsUnavailable):
            pass
        if payment.status != Payment.Status.PENDING:
            return Response({"detail": f"This payment is already {payment.status}, so it cannot be cancelled.",
                             "payment": PaymentSerializer(payment).data}, status=409)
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


@extend_schema(tags=["Payments"], request=None, responses={200: OpenApiResponse(description="Enabled payment methods")})
class ProvidersView(APIView):
    """Which payment methods the checkout screen may offer (enabled AND configured)."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response(available_providers())


@extend_schema(tags=["Payments"], request=None, responses={302: OpenApiResponse(description="Redirect to the frontend result page")})
class CallbackView(APIView):
    """Where eSewa / Khalti send the customer's browser after paying. Nothing in the query string is trusted:
    the status comes only from a server-to-server call to the gateway, then the browser is sent to the result page."""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "webhook"

    def get_throttles(self):
        return [ScopedRateThrottle()]

    def get(self, request, provider, reference):
        payment = Payment.objects.filter(reference=reference, provider=provider).first()
        if payment is None:
            logger.warning("Payment callback for unknown reference (provider=%s)", provider)
            return HttpResponseRedirect(f"{settings.FRONTEND_URL.rstrip('/')}/payments")
        if provider == "esewa" and request.GET.get("data"):
            try:  # forged redirects are detected and logged; the decision below does not depend on them
                REGISTRY["esewa"]().read_callback_data(request.GET["data"])
            except InvalidWebhook as exc:
                logger.warning("eSewa callback for payment %s failed validation: %s", payment.pk, exc)
        try:
            services.refresh_from_provider(payment)
        except (GatewayError, PaymentsUnavailable) as exc:
            logger.warning("Could not confirm payment %s with %s: %s", payment.pk, provider, exc)
        return HttpResponseRedirect(f"{settings.FRONTEND_URL.rstrip('/')}/payments/result/{quote(reference)}")
