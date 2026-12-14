"""DEMONSTRATION pricing: illustrative cost rates and example payment products so the estimator and Payments page have something to show.

    python manage.py seed_demo_pricing

These numbers are NOT real market rates and the prices are NOT a business decision. Every rate is labelled "ILLUSTRATIVE DEMO RATE" in its
`source` field (users see that label in their estimate), so nothing can be mistaken for a quotation. For a real launch, replace them in
Dashboard -> Cost rates and Dashboard -> Products. Safe to repeat; existing rows are never changed.
"""
from datetime import date
from decimal import Decimal

from django.core.management.base import BaseCommand

from apps.estimation.models import CostRate
from apps.payments.models import PaymentProduct

SOURCE = "ILLUSTRATIVE DEMO RATE - not a real quotation; replace with local supplier / municipal rates"
# (category, {quality: NPR per sq ft of built-up area})
RATES = [
    ("materials", {"basic": 1800, "standard": 2300, "premium": 3200}),
    ("labor", {"basic": 600, "standard": 800, "premium": 1100}),
    ("electrical", {"basic": 150, "standard": 220, "premium": 350}),
    ("plumbing", {"basic": 120, "standard": 180, "premium": 300}),
    ("finishing", {"basic": 450, "standard": 700, "premium": 1300}),
    ("doors_windows", {"basic": 250, "standard": 400, "premium": 700}),
]
PRODUCTS = [
    ("demo-featured-property", "Featured property listing (demo)", "featured_property", "1500.00", "Example product: highlight one property. Demo price."),
    ("demo-premium-provider", "Premium professional listing (demo)", "premium_provider", "2500.00", "Example product for professionals. Demo price."),
    ("demo-estimate-report", "Detailed estimate report (demo)", "premium_estimate", "500.00", "Example product. Demo price."),
]


class Command(BaseCommand):
    help = "Create ILLUSTRATIVE demo cost rates and example payment products (idempotent). Not for real pricing."

    def handle(self, *args, **opts):
        today, r_new, p_new = date.today(), 0, 0
        for category, by_quality in RATES:
            for quality, rate in by_quality.items():
                _, made = CostRate.objects.get_or_create(
                    category=category, basis="per_sqft_builtup", district="", building_type="residential", quality=quality, source=SOURCE,
                    defaults={"rate_npr": Decimal(rate), "effective_date": today, "is_active": True})
                r_new += made
        for code, name, purpose, amount, description in PRODUCTS:
            _, made = PaymentProduct.objects.get_or_create(code=code, defaults={"name": name, "purpose": purpose, "amount": Decimal(amount),
                                                                                  "description": description, "is_active": True})
            p_new += made
        self.stdout.write(self.style.WARNING("These are ILLUSTRATIVE demo values, not real rates or prices."))
        self.stdout.write(f"cost rates: {r_new} created ({CostRate.objects.count()} total); payment products: {p_new} created ({PaymentProduct.objects.count()} total)")
