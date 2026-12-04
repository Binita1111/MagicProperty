from rest_framework.routers import DefaultRouter

from .views import ListingViewSet, ProviderViewSet, ServiceRequestViewSet

router = DefaultRouter()
router.register("providers", ProviderViewSet, basename="provider")
router.register("listings", ListingViewSet, basename="service-listing")
router.register("requests", ServiceRequestViewSet, basename="service-request")
urlpatterns = router.urls
