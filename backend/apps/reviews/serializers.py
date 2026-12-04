from rest_framework import serializers

from apps.properties.models import Property

from . import services
from .models import Review


class ReviewSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ["id", "property", "provider", "rating", "comment", "author", "author_name", "is_hidden",
                  "moderation_note", "created_at", "updated_at"]
        read_only_fields = ["author", "is_hidden", "moderation_note", "created_at", "updated_at"]

    def get_author_name(self, obj) -> str:
        return obj.author.get_full_name() or obj.author.email.split("@")[0]

    def validate(self, attrs):
        if self.instance:  # edits may change rating/comment only, never the target
            for f in ("property", "provider"):
                if f in attrs and attrs[f] != getattr(self.instance, f):
                    raise serializers.ValidationError("A review's target cannot be changed.")
            return attrs
        prop, provider = attrs.get("property"), attrs.get("provider")
        if bool(prop) == bool(provider):
            raise serializers.ValidationError("Provide exactly one of 'property' or 'provider'.")
        if prop is not None and prop.status != Property.Status.APPROVED:
            raise serializers.ValidationError("This property cannot be reviewed.")
        user = self.context["request"].user
        if Review.objects.filter(author=user, property=prop, provider=provider).exists():
            raise serializers.ValidationError("You have already reviewed this. Edit your existing review instead.")
        err = services.eligibility_error(user, prop=prop, provider=provider)
        if err:
            raise serializers.ValidationError(err)
        return attrs


class ModerationSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=255, required=False, allow_blank=True)
