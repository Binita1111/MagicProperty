from rest_framework import serializers

from apps.properties.models import Property
from apps.services.models import ServiceProvider

from .models import Payment, PaymentProduct


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentProduct
        fields = ["id", "code", "name", "description", "purpose", "amount", "is_active"]


class PaymentSerializer(serializers.ModelSerializer):
    product_code = serializers.CharField(source="product.code", read_only=True)
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = Payment
        fields = ["id", "reference", "product_code", "product_name", "purpose", "amount", "currency", "provider", "transaction_id",
                  "status", "failure_reason", "related_type", "related_id", "created_at", "completed_at"]
        read_only_fields = fields


class CreatePaymentSerializer(serializers.Serializer):
    product = serializers.SlugRelatedField(slug_field="code", queryset=PaymentProduct.objects.filter(is_active=True))
    related_type = serializers.ChoiceField(choices=["property", "provider"], required=False)
    related_id = serializers.IntegerField(required=False, min_value=1)
    provider = serializers.CharField(required=False, max_length=30, help_text="Gateway code from GET /payments/providers/")
    # NOTE: no amount field. The price always comes from the product on the server.

    def validate_provider(self, value):
        from .providers import enabled_names
        if value not in enabled_names():
            raise serializers.ValidationError("This payment method is not available.")
        return value

    def validate(self, attrs):
        t, i = attrs.get("related_type"), attrs.get("related_id")
        if bool(t) != bool(i):
            raise serializers.ValidationError("related_type and related_id must be given together.")
        user = self.context["request"].user
        if t == "property" and not Property.objects.filter(pk=i, seller=user).exists():
            raise serializers.ValidationError("You can only pay for your own property.")
        if t == "provider" and not ServiceProvider.objects.filter(pk=i, user=user).exists():
            raise serializers.ValidationError("You can only pay for your own professional profile.")
        return attrs
