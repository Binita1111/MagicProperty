import django_filters as df

from .models import Property


class PropertyFilter(df.FilterSet):
    district = df.CharFilter(lookup_expr="iexact")
    municipality = df.CharFilter(lookup_expr="icontains")
    min_price = df.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = df.NumberFilter(field_name="price", lookup_expr="lte")
    min_land_area = df.NumberFilter(field_name="land_area", lookup_expr="gte")
    max_land_area = df.NumberFilter(field_name="land_area", lookup_expr="lte")
    min_bedrooms = df.NumberFilter(field_name="bedrooms", lookup_expr="gte")
    mine = df.BooleanFilter(method="filter_mine")

    class Meta:
        model = Property
        fields = ["category", "status", "province", "ownership_type", "seller"]

    def filter_mine(self, qs, name, value):
        u = self.request.user
        return qs.filter(seller=u) if value and u.is_authenticated else qs
