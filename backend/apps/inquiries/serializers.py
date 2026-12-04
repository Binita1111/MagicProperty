from rest_framework import serializers

from apps.properties.models import Property

from .models import PropertyInquiry


class InquirySerializer(serializers.ModelSerializer):
    property_title = serializers.CharField(source="property.title", read_only=True)
    buyer_email = serializers.EmailField(source="buyer.email", read_only=True)

    class Meta:
        model = PropertyInquiry
        fields = ["id", "property", "property_title", "buyer", "buyer_email", "message", "contact_phone",
                  "status", "response", "responded_at", "created_at"]
        read_only_fields = ["buyer", "status", "response", "responded_at", "created_at"]

    def validate_property(self, prop):
        if prop.status != Property.Status.APPROVED:
            raise serializers.ValidationError("This property is not available for inquiries.")
        if prop.seller_id == self.context["request"].user.id:
            raise serializers.ValidationError("You cannot send an inquiry on your own listing.")
        return prop


class RespondSerializer(serializers.Serializer):
    response = serializers.CharField(max_length=2000)
