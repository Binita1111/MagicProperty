from django.core.management import call_command
from rest_framework.test import APIClient

from apps.accounts.tests.base import BaseAPITest
from apps.categories.models import Category


class CategoryTests(BaseAPITest):
    def test_public_read_admin_write(self):
        self.assertEqual(APIClient().get("/api/categories/").status_code, 200)
        body = {"name": "Plumber", "slug": "plumber", "kind": "provider_type"}
        self.assertEqual(self.client_for(self.seller).post("/api/categories/", body, format="json").status_code, 403)
        self.assertEqual(self.client_for(self.admin).post("/api/categories/", body, format="json").status_code, 201)

    def test_inactive_hidden_and_seed_idempotent(self):
        Category.objects.filter(pk=self.mason.pk).update(is_active=False)
        names = [c["name"] for c in APIClient().get("/api/categories/").data]
        self.assertNotIn("Mason", names)
        call_command("seed_categories", verbosity=0)
        n = Category.objects.count()
        call_command("seed_categories", verbosity=0)
        self.assertEqual(Category.objects.count(), n)


class CategoryInUseTests(BaseAPITest):
    def test_category_used_by_a_property_cannot_be_deleted(self):
        from apps.properties.models import Property

        Property.objects.create(seller=self.seller, category=self.house, title="P", price=1, district="K", municipality="M")
        r = self.client_for(self.admin).delete(f"/api/categories/{self.house.pk}/")
        self.assertEqual(r.status_code, 409)
        self.assertTrue(Category.objects.filter(pk=self.house.pk).exists())
