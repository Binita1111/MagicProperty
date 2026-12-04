from rest_framework import serializers

from apps.categories.models import Category
from apps.reviews.services import rating_summary

from .models import ServiceListing, ServiceLocation, ServiceProvider, ServiceRequest


class ServiceLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceLocation
        fields = ["id", "district", "municipality"]


class ServiceListingSerializer(serializers.ModelSerializer):
    provider_name = serializers.CharField(source="provider.display_name", read_only=True)
    provider_user = serializers.IntegerField(source="provider.user_id", read_only=True)
    provider_verified = serializers.BooleanField(source="provider.is_verified", read_only=True)
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = ServiceListing
        fields = ["id", "provider", "provider_name", "provider_user", "provider_verified", "category",
                  "category_name", "title", "description", "price_from", "is_active", "created_at"]
        read_only_fields = ["provider", "created_at"]

    def validate_category(self, value):
        if not value.is_active or value.kind not in ("provider_type", "material"):
            raise serializers.ValidationError("Choose an active service category.")
        return value


class ServiceProviderSerializer(serializers.ModelSerializer):
    locations = ServiceLocationSerializer(many=True, required=False)
    categories = serializers.PrimaryKeyRelatedField(queryset=Category.objects.filter(kind="provider_type", is_active=True), many=True)
    listings = ServiceListingSerializer(many=True, read_only=True)
    rating_avg = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = ServiceProvider
        fields = ["id", "user", "display_name", "bio", "qualifications", "experience_years", "categories",
                  "locations", "listings", "is_verified", "rating_avg", "review_count", "created_at"]
        read_only_fields = ["user", "is_verified", "created_at"]

    def get_rating_avg(self, obj) -> float | None:
        return rating_summary(obj)["rating_avg"]

    def get_review_count(self, obj) -> int:
        return rating_summary(obj)["review_count"]

    def _set_locations(self, provider, locations):
        provider.locations.all().delete()
        for loc in locations:
            ServiceLocation.objects.get_or_create(provider=provider, **loc)

    def create(self, validated):
        locations = validated.pop("locations", [])
        cats = validated.pop("categories")
        provider = ServiceProvider.objects.create(**validated)
        provider.categories.set(cats)
        self._set_locations(provider, locations)
        return provider

    def update(self, instance, validated):
        locations = validated.pop("locations", None)
        cats = validated.pop("categories", None)
        for k, v in validated.items():
            setattr(instance, k, v)
        instance.save()
        if cats is not None:
            instance.categories.set(cats)
        if locations is not None:
            self._set_locations(instance, locations)
        return instance


class ServiceRequestSerializer(serializers.ModelSerializer):
    listing_title = serializers.CharField(source="listing.title", read_only=True)

    class Meta:
        model = ServiceRequest
        fields = ["id", "listing", "listing_title", "message", "district", "status", "requester", "created_at"]
        read_only_fields = ["status", "requester", "created_at"]

    def validate_listing(self, value):
        if not value.is_active or not value.provider.user.is_active:
            raise serializers.ValidationError("This service is not available.")
        if value.provider.user_id == self.context["request"].user.id:
            raise serializers.ValidationError("You cannot request your own service.")
        return value


class RequestStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["accepted", "rejected", "completed", "cancelled"])
