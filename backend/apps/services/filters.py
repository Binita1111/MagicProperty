import django_filters as df

from .models import ServiceListing, ServiceProvider


class ProviderFilter(df.FilterSet):
    category = df.NumberFilter(field_name="categories__id")
    district = df.CharFilter(field_name="locations__district", lookup_expr="iexact")
    municipality = df.CharFilter(field_name="locations__municipality", lookup_expr="icontains")
    min_experience = df.NumberFilter(field_name="experience_years", lookup_expr="gte")
    verified = df.BooleanFilter(field_name="is_verified")
    mine = df.BooleanFilter(method="filter_mine")

    class Meta:
        model = ServiceProvider
        fields = []

    def filter_mine(self, qs, name, value):
        u = self.request.user
        return qs.filter(user=u) if value and u.is_authenticated else qs


class ListingFilter(df.FilterSet):
    district = df.CharFilter(field_name="provider__locations__district", lookup_expr="iexact")
    max_price = df.NumberFilter(field_name="price_from", lookup_expr="lte")

    class Meta:
        model = ServiceListing
        fields = ["category", "provider"]
