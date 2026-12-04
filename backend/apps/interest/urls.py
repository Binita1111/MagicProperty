from rest_framework.routers import DefaultRouter

from .views import InterestRegistrationViewSet

router = DefaultRouter()
router.register("", InterestRegistrationViewSet, basename="interest-registration")

urlpatterns = router.urls
