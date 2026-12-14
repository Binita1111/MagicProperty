from rest_framework import serializers

from .models import District, Municipality


class DistrictSerializer(serializers.ModelSerializer):
    class Meta:
        model = District
        fields = ["id", "name", "province"]


class MunicipalitySerializer(serializers.ModelSerializer):
    district = serializers.CharField(source="district.name")

    class Meta:
        model = Municipality
        fields = ["id", "name", "district"]
