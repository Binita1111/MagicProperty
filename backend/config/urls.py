from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from .docs import DocsEnabled

from apps.accounts.views import AdminStatsView, AdminUserViewSet
from apps.properties.views import FavoriteListView
from rest_framework.routers import DefaultRouter

admin_router = DefaultRouter()
admin_router.register("users", AdminUserViewSet, basename="admin-user")

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/categories/", include("apps.categories.urls")),
    path("api/locations/", include("apps.locations.urls")),
    path("api/properties/", include("apps.properties.urls")),
    path("api/favorites/", FavoriteListView.as_view({"get": "list"})),
    path("api/services/", include("apps.services.urls")),
    path("api/inquiries/", include("apps.inquiries.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
    path("api/reviews/", include("apps.reviews.urls")),
    path("api/recommendations/", include("apps.recommendations.urls")),
    path("api/chatbot/", include("apps.chatbot.urls")),
    path("api/documents/", include("apps.documents.urls")),
    path("api/estimates/", include("apps.estimation.urls")),
    path("api/projects/", include("apps.projects.urls")),
    path("api/payments/", include("apps.payments.urls")),
    path("api/interest/", include("apps.interest.urls")),
    path("api/admin/stats/", AdminStatsView.as_view()),
    path("api/admin/", include(admin_router.urls)),
    path("api/schema/", SpectacularAPIView.as_view(permission_classes=[DocsEnabled], authentication_classes=[]), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema", permission_classes=[DocsEnabled], authentication_classes=[])),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
