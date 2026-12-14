from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import CallbackView, PaymentViewSet, ProductViewSet, ProvidersView, WebhookView

router = DefaultRouter()
router.register("products", ProductViewSet, basename="payment-product")
router.register("", PaymentViewSet, basename="payment")
urlpatterns = [
    path("providers/", ProvidersView.as_view()),
    path("callback/<str:provider>/<slug:reference>/", CallbackView.as_view()),
    path("webhook/<str:provider>/", WebhookView.as_view()),
] + router.urls
