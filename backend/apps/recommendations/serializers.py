from rest_framework import serializers

from apps.properties.serializers import PropertySerializer
from apps.services.serializers import ServiceProviderSerializer


class RecommendationParamsSerializer(serializers.Serializer):
    category = serializers.IntegerField(required=False)
    district = serializers.CharField(required=False, max_length=100)
    municipality = serializers.CharField(required=False, max_length=100)
    min_price = serializers.DecimalField(required=False, max_digits=14, decimal_places=2, min_value=0)
    max_price = serializers.DecimalField(required=False, max_digits=14, decimal_places=2, min_value=0)
    bedrooms = serializers.IntegerField(required=False, min_value=0, max_value=50)
    min_area = serializers.DecimalField(required=False, max_digits=12, decimal_places=3, min_value=0)
    features = serializers.CharField(required=False, help_text="Comma-separated, e.g. parking,garden")
    min_experience = serializers.IntegerField(required=False, min_value=0, max_value=80)
    limit = serializers.IntegerField(required=False, min_value=1, max_value=50, default=10)

    def validate(self, attrs):
        lo, hi = attrs.get("min_price"), attrs.get("max_price")
        if lo is not None and hi is not None and lo > hi:
            raise serializers.ValidationError("min_price cannot be greater than max_price.")
        if "features" in attrs:
            attrs["features"] = [f.strip().lower() for f in attrs["features"].split(",") if f.strip()]
        return attrs


class PropertyRecommendationSerializer(serializers.Serializer):
    score = serializers.FloatField()
    reasons = serializers.ListField(child=serializers.CharField())
    property = PropertySerializer()


class ProviderRecommendationSerializer(serializers.Serializer):
    score = serializers.FloatField()
    reasons = serializers.ListField(child=serializers.CharField())
    provider = ServiceProviderSerializer()
class PropertyRecommendationResponseSerializer(serializers.Serializer):
    disclaimer = serializers.CharField()
    count = serializers.IntegerField()
    results = PropertyRecommendationSerializer(many=True)


class ProviderRecommendationResponseSerializer(serializers.Serializer):
    disclaimer = serializers.CharField()
    count = serializers.IntegerField()
    results = ProviderRecommendationSerializer(many=True)