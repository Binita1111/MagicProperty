from rest_framework import serializers

from .models import Conversation, Message
from .services import DISCLAIMER


class MessageSerializer(serializers.ModelSerializer):
    ai_generated = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ["id", "role", "content", "is_fallback", "ai_generated", "references", "created_at"]

    def get_ai_generated(self, obj) -> bool:
        return obj.role == Message.Role.ASSISTANT and not obj.is_fallback


class ConversationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Conversation
        fields = ["id", "title", "created_at", "updated_at"]
        read_only_fields = ["title", "created_at", "updated_at"]


class ConversationDetailSerializer(ConversationSerializer):
    messages = MessageSerializer(many=True, read_only=True)
    disclaimer = serializers.SerializerMethodField()

    class Meta(ConversationSerializer.Meta):
        fields = ConversationSerializer.Meta.fields + ["messages", "disclaimer"]

    def get_disclaimer(self, obj) -> str:
        return DISCLAIMER


class SendMessageSerializer(serializers.Serializer):
    content = serializers.CharField(max_length=2000, trim_whitespace=True)
