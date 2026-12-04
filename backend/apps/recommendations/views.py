from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import engine
from .serializers import (
    PropertyRecommendationSerializer, ProviderRecommendationSerializer, RecommendationParamsSerializer,
)
from .serializers import (
    PropertyRecommendationResponseSerializer,
    ProviderRecommendationResponseSerializer,
)

DISCLAIMER = ("Recommendations are generated from simple matching rules on listing data. "
              "They are not financial or investment advice and do not guarantee returns.")


class _Base(APIView):
    permission_classes = [AllowAny]  # anonymous visitors get default (cold-start) recommendations

    def params(self, request):
        s = RecommendationParamsSerializer(data=request.query_params)
        s.is_valid(raise_exception=True)
        data = dict(s.validated_data)
        limit = data.pop("limit", 10)
        return data, limit


@extend_schema(tags=["Recommendations"], parameters=[OpenApiParameter(n, required=False) for n in
               ("category", "district", "municipality", "min_price", "max_price", "bedrooms", "min_area",
                "features", "limit")], responses=PropertyRecommendationResponseSerializer)
class PropertyRecommendationView(_Base):
    """GET /api/recommendations/properties/ : scored suggestions with human-readable reasons."""

    def get(self, request):
        params, limit = self.params(request)
        scored = engine.get_property_recommender().recommend(request.user, params, limit)
        ctx = {"request": request}
        from apps.properties.serializers import PropertySerializer
        results = [{"score": round(s.score, 1), "reasons": s.reasons,
                    "property": PropertySerializer(s.obj, context=ctx).data} for s in scored]
        return Response({"disclaimer": DISCLAIMER, "count": len(results), "results": results})


@extend_schema(tags=["Recommendations"], parameters=[OpenApiParameter(n, required=False) for n in
               ("category", "district", "min_experience", "limit")],
               responses=ProviderRecommendationResponseSerializer)
class ProviderRecommendationView(_Base):
    def get(self, request):
        params, limit = self.params(request)
        scored = engine.get_provider_recommender().recommend(request.user, params, limit)
        from apps.services.serializers import ServiceProviderSerializer
        results = [{"score": round(s.score, 1), "reasons": s.reasons,
                    "provider": ServiceProviderSerializer(s.obj, context={"request": request}).data} for s in scored]
        return Response({"disclaimer": DISCLAIMER, "count": len(results), "results": results})
    
