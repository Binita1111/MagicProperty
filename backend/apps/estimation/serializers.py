from rest_framework import serializers

from . import services
from .models import BUILDING_TYPES, DISCLAIMER, QUALITIES, CostEstimate, CostRate


class CostRateSerializer(serializers.ModelSerializer):
    class Meta:
        model = CostRate
        fields = ["id", "category", "district", "building_type", "quality", "basis", "rate_npr", "source",
                  "effective_date", "is_active", "last_updated"]
        read_only_fields = ["last_updated"]

    def validate_source(self, v):
        if not v.strip():
            raise serializers.ValidationError("Every rate must record its source.")
        return v.strip()


class EstimateInputSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=150, required=False, allow_blank=True)
    district = serializers.CharField(max_length=100)
    municipality = serializers.CharField(max_length=100, required=False, allow_blank=True)
    building_type = serializers.ChoiceField(choices=BUILDING_TYPES)
    built_up_area_sqft = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=1, max_value=1_000_000)
    floors = serializers.IntegerField(min_value=1, max_value=50, default=1)
    quality = serializers.ChoiceField(choices=QUALITIES)
    material_cost = serializers.DecimalField(max_digits=16, decimal_places=2, min_value=0, required=False)
    labor_cost = serializers.DecimalField(max_digits=16, decimal_places=2, min_value=0, required=False)

    def create(self, validated):
        user = self.context["request"].user
        result = services.calculate_estimate(
            validated["district"], validated["building_type"], validated["built_up_area_sqft"], validated["floors"],
            validated["quality"], validated.get("material_cost"), validated.get("labor_cost"))
        if result["priced_lines"] == 0:
            raise serializers.ValidationError(
                "No cost rates are configured for these inputs yet. Ask an administrator to add rates, "
                "or enter your own material and labor costs.")
        return CostEstimate.objects.create(user=user, total_cost=result["total_cost"], breakdown=result["breakdown"],
                                           warnings=result["warnings"], **validated)


class EstimateSerializer(serializers.ModelSerializer):
    disclaimer = serializers.SerializerMethodField()
    currency = serializers.SerializerMethodField()

    class Meta:
        model = CostEstimate
        fields = ["id", "title", "district", "municipality", "building_type", "built_up_area_sqft", "floors",
                  "quality", "material_cost", "labor_cost", "total_cost", "currency", "breakdown", "warnings",
                  "disclaimer", "created_at"]
        read_only_fields = fields

    def get_disclaimer(self, obj) -> str:
        return DISCLAIMER

    def get_currency(self, obj) -> str:
        return "NPR"
