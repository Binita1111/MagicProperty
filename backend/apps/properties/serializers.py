from django.conf import settings
from rest_framework import serializers

from apps.reviews.services import rating_summary

from .models import Property, PropertyImage

ALLOWED_EXT = {"jpg", "jpeg", "png", "webp"}


class PropertyImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = PropertyImage
        fields = ["id", "image", "caption", "is_primary"]

    def validate_image(self, f):
        ext = f.name.rsplit(".", 1)[-1].lower()
        if ext not in ALLOWED_EXT:
            raise serializers.ValidationError("Only JPG, PNG or WEBP images are allowed.")
        if f.size > settings.MAX_IMAGE_SIZE_MB * 1024 * 1024:
            raise serializers.ValidationError(f"Image must be under {settings.MAX_IMAGE_SIZE_MB} MB.")
        # A small file can still decode to gigabytes (decompression bomb): cap the pixel count and allow only real photo formats.
        from PIL import Image, UnidentifiedImageError
        try:
            with Image.open(f) as img:
                fmt, (w, h) = img.format, img.size
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError, ValueError) as exc:
            raise serializers.ValidationError("This file is not a valid image.") from exc
        finally:
            f.seek(0)
        if fmt not in ("JPEG", "PNG", "WEBP"):
            raise serializers.ValidationError("Only JPG, PNG or WEBP images are allowed.")
        if w * h > settings.MAX_IMAGE_PIXELS:
            raise serializers.ValidationError(f"Image is too large ({w}x{h}). Please resize it to under {settings.MAX_IMAGE_PIXELS // 1_000_000} megapixels.")
        return f


class PropertySerializer(serializers.ModelSerializer):
    images = PropertyImageSerializer(many=True, read_only=True)
    seller_name = serializers.SerializerMethodField()
    is_favorite = serializers.SerializerMethodField()
    category_name = serializers.CharField(source="category.name", read_only=True)
    rating_avg = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id", "title", "description", "category", "category_name", "price", "land_area", "area_unit",
            "building_area", "bedrooms", "bathrooms", "province", "district", "municipality", "ward",
            "address", "latitude", "longitude", "features", "ownership_type", "status", "rejection_reason",
            "seller", "seller_name", "images", "is_favorite", "rating_avg", "review_count", "created_at", "updated_at",
        ]
        # status and seller can never be set by the client directly
        read_only_fields = ["status", "rejection_reason", "seller", "created_at", "updated_at"]

    def get_rating_avg(self, obj) -> float | None:
        return rating_summary(obj)["rating_avg"]

    def get_review_count(self, obj) -> int:
        return rating_summary(obj)["review_count"]

    def validate_features(self, value):
        if not isinstance(value, list) or len(value) > 20 or \
                not all(isinstance(v, str) and 0 < len(v) <= 40 for v in value):
            raise serializers.ValidationError("Provide a list of up to 20 short text tags.")
        return [v.strip().lower() for v in value]

    def get_seller_name(self, obj) -> str:
        return obj.seller.get_full_name() or obj.seller.email.split("@")[0]

    def get_is_favorite(self, obj) -> bool:
        u = self.context["request"].user if "request" in self.context else None
        if not (u and u.is_authenticated):
            return False
        return obj.favorited_by.filter(user=u).exists()

    def validate_category(self, value):
        if value.kind != "property_type" or not value.is_active:
            raise serializers.ValidationError("Choose a valid property type category.")
        return value


class SellerStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["sold", "inactive", "pending"])


class RejectSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255)
