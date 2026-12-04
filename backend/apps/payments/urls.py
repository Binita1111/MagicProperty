from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import PaymentViewSet, ProductViewSet, WebhookView

router = DefaultRouter()
router.register("products", ProductViewSet, basename="payment-product")
router.register("", PaymentViewSet, basename="payment")
urlpatterns = [path("webhook/<str:provider>/", WebhookView.as_view())] + router.urls
