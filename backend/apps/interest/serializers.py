from rest_framework import serializers

from .models import InterestRegistration


class InterestRegistrationSerializer(serializers.ModelSerializer):
    class Meta:
        model = InterestRegistration
        fields = [
            "id",
            "full_name",
            "email",
            "phone",
            "role",
            "location",
            "message",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def get_fields(self):
        fields = super().get_fields()
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not (user and user.is_authenticated and user.is_platform_admin):
            fields["status"].read_only = True
        return fields

    def validate_full_name(self, value):
        value = " ".join(value.split())
        if len(value) < 2:
            raise serializers.ValidationError("Please enter your full name.")
        return value

    def validate_phone(self, value):
        value = value.strip()
        if value and len(value) < 7:
            raise serializers.ValidationError("Please enter a valid phone number.")
        return value

    def validate_message(self, value):
        if len(value) > 2000:
            raise serializers.ValidationError("Please keep your message under 2,000 characters.")
        return value.strip()
