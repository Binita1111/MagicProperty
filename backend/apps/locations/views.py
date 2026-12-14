from rest_framework import generics
from rest_framework.permissions import AllowAny

from .models import District, Municipality
from .serializers import DistrictSerializer, MunicipalitySerializer


class _Public(generics.ListAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    pagination_class = None  # a short, static reference list: send it all


class DistrictList(_Public):
    """All districts, A-Z, with their province. Public."""
    serializer_class = DistrictSerializer
    queryset = District.objects.all()


class MunicipalityList(_Public):
    """Known municipalities; ?district=<name> narrows to one district. Public. The list is partial: free text is also accepted."""
    serializer_class = MunicipalitySerializer

    def get_queryset(self):
        qs = Municipality.objects.select_related("district")
        d = self.request.query_params.get("district")
        return qs.filter(district__name__iexact=d) if d else qs
