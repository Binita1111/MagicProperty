from django.urls import path

from .views import DistrictList, MunicipalityList

urlpatterns = [path("districts/", DistrictList.as_view()), path("municipalities/", MunicipalityList.as_view())]
