from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrReadOnly

from .models import CostEstimate, CostRate
from .serializers import CostRateSerializer, EstimateInputSerializer, EstimateSerializer


@extend_schema(tags=["Cost estimation"])
class CostRateViewSet(viewsets.ModelViewSet):
    """Logged-in users can READ rates (so sources and dates are transparent). Only admins change them."""

    serializer_class = CostRateSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["category", "district", "building_type", "quality", "is_active"]
    pagination_class = None

    def get_permissions(self):
        return [IsAuthenticated()] if self.request.method == "GET" else super().get_permissions()

    def get_queryset(self):
        qs = CostRate.objects.all()
        u = self.request.user
        return qs if u.is_authenticated and u.is_platform_admin else qs.filter(is_active=True)


@extend_schema(tags=["Cost estimation"])
class EstimateViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                      mixins.DestroyModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    filterset_fields = ["district", "building_type", "quality"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return CostEstimate.objects.none()
        return CostEstimate.objects.filter(user=self.request.user)

    def get_serializer_class(self):
        return EstimateInputSerializer if self.action == "create" else EstimateSerializer

    @extend_schema(request=EstimateInputSerializer, responses={201: EstimateSerializer})
    def create(self, request, *args, **kwargs):
        s = EstimateInputSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        estimate = s.save()
        return Response(EstimateSerializer(estimate).data, status=201)
