from django.urls import path

from . import views

urlpatterns = [
    path("properties/", views.PropertyRecommendationView.as_view()),
    path("providers/", views.ProviderRecommendationView.as_view()),
]
