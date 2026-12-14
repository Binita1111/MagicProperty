"""Verify that the database is ready for users. Exit status 1 if anything critical is missing.

    python manage.py check_initial_data
"""
from django.core.management.base import BaseCommand, CommandError
from django.db import connection
from django.db.models import Q
from rest_framework.test import APIRequestFactory

from apps.accounts.models import User
from apps.categories.models import Category
from apps.categories.views import CategoryViewSet
from apps.documents.models import DocumentCategory
from apps.estimation.models import CostRate
from apps.locations.models import District, Municipality
from apps.locations.views import DistrictList
from apps.payments.models import PaymentProduct
from apps.projects.models import StageTemplate


class Command(BaseCommand):
    help = "Verify reference data, dropdown endpoints, the administrator account and foreign-key integrity."

    def handle(self, *args, **opts):
        problems, warnings = [], []

        def need(ok, label, detail):
            self.stdout.write(f"  {'OK  ' if ok else 'FAIL'} {label}: {detail}")
            if not ok:
                problems.append(label)

        def want(ok, label, detail):
            self.stdout.write(f"  {'OK  ' if ok else 'warn'} {label}: {detail}")
            if not ok:
                warnings.append(label)

        n = lambda qs: qs.count()
        need(n(Category.objects.filter(kind="property_type", is_active=True)) >= 1, "property types", n(Category.objects.filter(kind="property_type", is_active=True)))
        need(n(Category.objects.filter(kind="provider_type", is_active=True)) >= 1, "professional types", n(Category.objects.filter(kind="provider_type", is_active=True)))
        need(n(StageTemplate.objects.filter(is_active=True)) >= 1, "construction stage templates", n(StageTemplate.objects.filter(is_active=True)))
        need(n(DocumentCategory.objects.filter(is_active=True)) >= 1, "document categories", n(DocumentCategory.objects.filter(is_active=True)))
        need(n(District.objects.all()) == 77, "districts (expected 77)", n(District.objects.all()))
        want(n(Municipality.objects.all()) >= 1, "municipality suggestions (partial list)", n(Municipality.objects.all()))
        need(n(User.objects.filter(Q(role="admin") | Q(is_superuser=True), is_active=True)) >= 1, "active administrator", n(User.objects.filter(Q(role="admin") | Q(is_superuser=True), is_active=True)))
        want(n(CostRate.objects.filter(is_active=True)) >= 1, "cost rates (the estimator needs them)", n(CostRate.objects.filter(is_active=True)))
        want(n(PaymentProduct.objects.filter(is_active=True)) >= 1, "payment products", n(PaymentProduct.objects.filter(is_active=True)))
        illustrative = n(CostRate.objects.filter(source__startswith="ILLUSTRATIVE"))
        want(illustrative == 0, "no illustrative demo rates in use", f"{illustrative} found" if illustrative else "none")

        # the endpoints the dropdowns actually call
        rf = APIRequestFactory()
        cats = CategoryViewSet.as_view({"get": "list"})(rf.get("/api/categories/", {"kind": "property_type"}))
        need(cats.status_code == 200 and len(cats.data) >= 1, "GET /api/categories/?kind=property_type", f"HTTP {cats.status_code}, {len(cats.data)} items")
        ds = DistrictList.as_view()(rf.get("/api/locations/districts/"))
        need(ds.status_code == 200 and len(ds.data) == 77, "GET /api/locations/districts/", f"HTTP {ds.status_code}, {len(ds.data)} items")

        try:
            connection.check_constraints()
            need(True, "foreign-key integrity", "no violations")
        except Exception as exc:  # noqa: BLE001 - report any database integrity error
            need(False, "foreign-key integrity", str(exc)[:200])

        self.stdout.write("")
        if warnings:
            self.stdout.write(self.style.WARNING(f"{len(warnings)} warning(s): {', '.join(warnings)}"))
        if problems:
            raise CommandError(f"{len(problems)} problem(s): {', '.join(problems)}. Run `python manage.py seed_initial_data`.")
        self.stdout.write(self.style.SUCCESS("Initial data check passed."))
