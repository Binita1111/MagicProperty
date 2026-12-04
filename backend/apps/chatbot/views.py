from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from . import services
from .models import Conversation
from .serializers import (
    ConversationDetailSerializer, ConversationSerializer, MessageSerializer, SendMessageSerializer,
)

MAX_MESSAGES_PER_CONVERSATION = 200


@extend_schema(tags=["Chatbot"])
class ConversationViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                          mixins.DestroyModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    throttle_scope = "chatbot"

    def get_throttles(self):
        return [ScopedRateThrottle()]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Conversation.objects.none()
        return Conversation.objects.filter(user=self.request.user)  # users can only see their own

    def get_serializer_class(self):
        return ConversationDetailSerializer if self.action == "retrieve" else ConversationSerializer

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @extend_schema(request=SendMessageSerializer, responses=inline_serializer("ChatReply", {
        "user_message": MessageSerializer(), "assistant_message": MessageSerializer(),
        "disclaimer": serializers.CharField()}))
    @action(detail=True, methods=["post"])
    def messages(self, request, pk=None):
        conv = self.get_object()
        s = SendMessageSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        if conv.messages.count() >= MAX_MESSAGES_PER_CONVERSATION:
            raise ValidationError("This conversation is full. Please start a new one.")
        user_msg, bot_msg = services.reply_to(conv, s.validated_data["content"])
        return Response({"user_message": MessageSerializer(user_msg).data,
                         "assistant_message": MessageSerializer(bot_msg).data,
                         "disclaimer": services.DISCLAIMER}, status=201)
