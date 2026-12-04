from rest_framework.routers import DefaultRouter

from .views import CostRateViewSet, EstimateViewSet

router = DefaultRouter()
router.register("rates", CostRateViewSet, basename="cost-rate")  # first, so "rates" isn't read as an estimate id
router.register("", EstimateViewSet, basename="estimate")
urlpatterns = router.urls
