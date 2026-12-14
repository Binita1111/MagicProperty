from django.urls import path

from . import views

urlpatterns = [
    path("register/", views.RegisterView.as_view()),
    path("login/", views.LoginView.as_view()),
    path("token/refresh/", views.RefreshView.as_view()),
    path("logout/", views.LogoutView.as_view()),
    path("me/", views.MeView.as_view()),
    path("verify-email/", views.VerifyEmailView.as_view()),
    path("verify-email/resend/", views.ResendVerificationView.as_view()),
    path("password/change/", views.ChangePasswordView.as_view()),
    path("password/reset/", views.PasswordResetRequestView.as_view()),
    path("password/reset/confirm/", views.PasswordResetConfirmView.as_view()),
]
