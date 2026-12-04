import os

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.properties.models import Property

from . import services
from .models import Document, DocumentCategory

User = get_user_model()


class DocumentCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentCategory
        fields = ["id", "name", "slug", "kind", "is_active"]


class DocumentSerializer(serializers.ModelSerializer):
    file = serializers.FileField(write_only=True)
    download_url = serializers.SerializerMethodField()
    category_name = serializers.CharField(source="category.name", read_only=True)
    is_owner = serializers.SerializerMethodField()
    disclaimer = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = ["id", "title", "description", "category", "category_name", "file", "original_name", "content_type",
                  "size", "is_template", "property", "owner", "is_owner", "download_url", "disclaimer", "created_at"]
        read_only_fields = ["original_name", "content_type", "size", "owner", "created_at"]

    def get_download_url(self, obj) -> str:
        return f"/api/documents/{obj.pk}/download/"  # an authenticated API route, never a file path

    def get_is_owner(self, obj) -> bool:
        return obj.owner_id == self.context["request"].user.id

    def get_disclaimer(self, obj) -> str:
        return services.LEGAL_NOTE

    def validate_file(self, f):
        self._content_type = services.validate_upload(f)
        return f

    def validate_category(self, c):
        if not c.is_active:
            raise serializers.ValidationError("This category is not available.")
        return c

    def validate_property(self, prop):
        user = self.context["request"].user
        if prop and prop.seller_id != user.id and not user.is_platform_admin:
            raise serializers.ValidationError("You can only attach documents to your own properties.")
        return prop

    def validate_is_template(self, value):
        if value and not self.context["request"].user.is_platform_admin:
            raise serializers.ValidationError("Only administrators can publish templates.")
        return value

    def create(self, validated):
        f = validated["file"]
        validated["original_name"] = os.path.basename(f.name)[:255]
        validated["content_type"] = self._content_type
        validated["size"] = f.size
        return super().create(validated)

    def update(self, instance, validated):
        validated.pop("file", None)  # replacing the file means uploading a new document
        return super().update(instance, validated)


class UpdateSerializer(DocumentSerializer):
    file = serializers.FileField(write_only=True, required=False)


class ShareSerializer(serializers.Serializer):
    email = serializers.EmailField()
