from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APITestCase

from apps.categories.models import Category

User = get_user_model()
PW = "Str0ng-Pass-9271"


class BaseAPITest(APITestCase):
    def make_user(self, email, role="buyer", **kw):
        return User.objects.create_user(email=email, password=PW, role=role, **kw)

    def client_for(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def setUp(self):
        from django.core.cache import cache
        cache.clear()  # rate-limit counters and the AI circuit breaker live in the cache: never let one test throttle another
        self.seller = self.make_user("seller@x.com", "seller")
        self.seller2 = self.make_user("seller2@x.com", "seller")
        self.buyer = self.make_user("buyer@x.com", "buyer")
        self.provider_user = self.make_user("pro@x.com", "provider")
        self.admin = self.make_user("admin@x.com", "admin", is_staff=True)
        self.house = Category.objects.create(name="House", slug="house", kind="property_type")
        self.mason = Category.objects.create(name="Mason", slug="mason", kind="provider_type")

    def property_payload(self, **kw):
        d = {"title": "Nice house", "category": self.house.id, "price": "9500000",
             "district": "Kathmandu", "municipality": "Budhanilkantha", "bedrooms": 3, "bathrooms": 2,
             "land_area": "4", "area_unit": "aana"}
        d.update(kw)
        return d
