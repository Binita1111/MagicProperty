from rest_framework import viewsets

from apps.accounts.permissions import IsAdminOrReadOnly

from .models import Category
from .serializers import CategorySerializer


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["kind", "parent", "is_active"]
    search_fields = ["name"]
    pagination_class = None

    def get_queryset(self):
        qs = Category.objects.all()
        u = self.request.user
        if not (u.is_authenticated and u.is_platform_admin):
            qs = qs.filter(is_active=True)
        return qs
