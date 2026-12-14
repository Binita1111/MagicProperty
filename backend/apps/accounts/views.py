import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics, permissions, serializers, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from django.db.models import Sum

from apps.chatbot.models import Conversation
from apps.documents.models import Document
from apps.estimation.models import CostEstimate
from apps.inquiries.models import PropertyInquiry
from apps.payments.models import Payment
from apps.projects.models import ConstructionProject
from apps.reviews.models import Review
from apps.properties.models import Property

logger = logging.getLogger(__name__)
from apps.services.models import ServiceProvider, ServiceRequest

from apps.notifications.models import Notification
from apps.notifications import emails
from apps.notifications.services import notify

from . import verification
from .models import AuditLog, log_action
from .permissions import IsPlatformAdmin
from .serializers import (
    AdminUserSerializer, ChangePasswordSerializer, PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer, RegisterSerializer, UserSerializer,
)

User = get_user_model()


def _revoke_user_refresh_tokens(user):
    """Blacklist every outstanding refresh token after a credential change."""
    for outstanding in OutstandingToken.objects.filter(user=user):
        try:
            RefreshToken(outstanding.token).blacklist()
        except TokenError:
            # Expired or malformed tokens cannot be used to refresh a session.
            continue


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def get_throttles(self):
        from rest_framework.throttling import ScopedRateThrottle
        return [ScopedRateThrottle()]

    def perform_create(self, serializer):
        user = serializer.save()
        verification.send_verification_email(user, welcome=True)  # never raises: a mail problem must not fail registration


class LoginView(TokenObtainPairView):
    throttle_scope = "auth"

    def get_throttles(self):
        from rest_framework.throttling import ScopedRateThrottle
        return [ScopedRateThrottle()]


class RefreshView(TokenRefreshView):
    pass


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=inline_serializer("LogoutRequest", {"refresh": serializers.CharField()}), responses={204: None})
    def post(self, request):
        try:
            token = RefreshToken(request.data.get("refresh", ""))
            # A logged-in user may only revoke their own refresh token. Without this
            # check, any authenticated user could invalidate another user's session.
            if str(token.get("user_id")) != str(request.user.pk):
                return Response({"detail": "Invalid or expired refresh token."}, status=400)
            token.blacklist()
        except (TokenError, TypeError, ValueError):
            return Response({"detail": "Invalid or expired refresh token."}, status=400)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ChangePasswordSerializer

    @extend_schema(request=ChangePasswordSerializer, responses={200: inline_serializer("Detail", {"detail": serializers.CharField()})})
    def post(self, request):
        s = ChangePasswordSerializer(data=request.data, context={"request": request})
        s.is_valid(raise_exception=True)
        request.user.set_password(s.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        _revoke_user_refresh_tokens(request.user)
        notify(request.user, Notification.Kind.ACCOUNT, "Your password was changed",
               "If this was not you, reset your password immediately.")
        return Response({"detail": "Password changed."})


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def get_throttles(self):
        from rest_framework.throttling import ScopedRateThrottle
        return [ScopedRateThrottle()]

    @extend_schema(request=PasswordResetRequestSerializer, responses={200: inline_serializer("Detail2", {"detail": serializers.CharField()})})
    def post(self, request):
        s = PasswordResetRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=s.validated_data["email"], is_active=True).first()
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            link = f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"
            # send_email never raises (SMTP down/misconfigured is logged), so the response is identical for every email
            emails.send_email(user.email, "Reset your MagicProperty password", "Reset your password",
                              ["We received a request to reset the password for your MagicProperty account.",
                               "The link below lets you choose a new password. It can be used once and expires soon."],
                              greeting=emails.greeting_for(user), button=("Choose a new password", link),
                              note="If you did not ask for this, ignore this email: your password stays the same.", essential=True)
        # Same answer either way, so attackers cannot discover which emails exist.
        return Response({"detail": "If that email exists, a reset link has been sent."})


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def get_throttles(self):
        from rest_framework.throttling import ScopedRateThrottle
        return [ScopedRateThrottle()]

    @extend_schema(request=PasswordResetConfirmSerializer, responses={200: inline_serializer("Detail3", {"detail": serializers.CharField()})})
    def post(self, request):
        s = PasswordResetConfirmSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(s.validated_data["uid"])))
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            return Response({"detail": "Invalid reset link."}, status=400)
        if not default_token_generator.check_token(user, s.validated_data["token"]):
            return Response({"detail": "Invalid or expired reset link."}, status=400)
        user.set_password(s.validated_data["new_password"])
        user.save(update_fields=["password"])
        _revoke_user_refresh_tokens(user)
        notify(user, Notification.Kind.ACCOUNT, "Your password was reset",
               "If this was not you, contact us and reset your password again immediately.")
        return Response({"detail": "Password has been reset."})


class AdminUserViewSet(viewsets.ModelViewSet):
    """Admin only: list, view, edit role/active status. Deleting is disabled; deactivate instead."""

    queryset = User.objects.all().order_by("-date_joined")
    serializer_class = AdminUserSerializer
    permission_classes = [IsPlatformAdmin]
    http_method_names = ["get", "patch", "head", "options"]
    filterset_fields = ["role", "is_active"]
    search_fields = ["email", "first_name", "last_name"]

    def perform_update(self, serializer):
        old = (serializer.instance.role, serializer.instance.is_active)
        user = serializer.save()
        log_action(self.request.user, "update_user", user.email)
        if old != (user.role, user.is_active):
            notify(user, Notification.Kind.ACCOUNT, "Your account was updated by an administrator",
                   f"Role: {user.role}. Active: {user.is_active}.")


class AdminStatsView(APIView):
    permission_classes = [IsPlatformAdmin]

    @staticmethod
    def _chatbot():
        from apps.chatbot import ai_client
        from apps.chatbot.models import Message

        replies = Message.objects.filter(role=Message.Role.ASSISTANT)
        totals = replies.aggregate(i=Sum("input_tokens"), o=Sum("output_tokens"))
        return {**ai_client.describe(), "ai_answers": replies.filter(is_fallback=False).count(),
                "fallback_answers": replies.filter(is_fallback=True).count(),
                "input_tokens": totals["i"] or 0, "output_tokens": totals["o"] or 0}

    @extend_schema(responses=inline_serializer("PlatformStats", {"users": serializers.IntegerField()}))
    def get(self, request):
        return Response({
            "users": User.objects.count(),
            "users_by_role": {r: User.objects.filter(role=r).count() for r, _ in User.Role.choices},
            "properties": {s: Property.objects.filter(status=s).count() for s, _ in Property.Status.choices},
            "providers": ServiceProvider.objects.count(),
            "unverified_providers": ServiceProvider.objects.filter(is_verified=False).count(),
            "service_requests": ServiceRequest.objects.count(),
            "inquiries": PropertyInquiry.objects.count(),
            "reviews": {"total": Review.objects.count(), "hidden": Review.objects.filter(is_hidden=True).count()},
            "documents": Document.objects.count(),
            "estimates": CostEstimate.objects.count(),
            "projects": ConstructionProject.objects.count(),
            "conversations": Conversation.objects.count(),
            "chatbot": self._chatbot(),
            "payments": {s: Payment.objects.filter(status=s).count() for s, _ in Payment.Status.choices},
            "revenue_npr": str(Payment.objects.filter(status="succeeded").aggregate(t=Sum("amount"))["t"] or 0),
            "recent_admin_actions": list(
                AuditLog.objects.values("action", "target", "created_at")[:10]
            ),
        })


class VerifyEmailView(APIView):
    """POST {token}: marks the email address as confirmed. Safe to repeat."""
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def get_throttles(self):
        from rest_framework.throttling import ScopedRateThrottle
        return [ScopedRateThrottle()]

    @extend_schema(request=inline_serializer("VerifyEmailIn", {"token": serializers.CharField()}),
                   responses={200: inline_serializer("VerifyEmailOut", {"detail": serializers.CharField(), "email_verified": serializers.BooleanField()})})
    def post(self, request):
        user = verification.read_token(str(request.data.get("token", "")), User)
        if user is None:
            return Response({"detail": "This confirmation link is invalid or has expired. Log in and request a new one."}, status=400)
        if not user.email_verified:
            user.email_verified = True
            user.save(update_fields=["email_verified"])
        return Response({"detail": "Your email address is confirmed.", "email_verified": True})


class ResendVerificationView(APIView):
    """POST: sends a fresh confirmation link to the logged-in user."""
    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "auth"

    def get_throttles(self):
        from rest_framework.throttling import ScopedRateThrottle
        return [ScopedRateThrottle()]

    @extend_schema(request=None, responses={200: inline_serializer("ResendOut", {"detail": serializers.CharField()})})
    def post(self, request):
        if request.user.email_verified:
            return Response({"detail": "Your email address is already confirmed."}, status=400)
        verification.send_verification_email(request.user)
        return Response({"detail": "A new confirmation link has been sent."})
