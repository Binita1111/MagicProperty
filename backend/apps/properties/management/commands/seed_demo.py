"""Optional demo data so the web frontend has something to show. Safe to run many times.

    python manage.py seed_categories
    python manage.py seed_demo

Creates demo accounts (password: DemoPass#2026) plus approved properties, provider profiles and
service listings in Kathmandu Valley. Never run this against a production database.
"""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.categories.models import Category
from apps.properties.models import Property
from apps.services.models import ServiceListing, ServiceLocation, ServiceProvider

User = get_user_model()
PASSWORD = "DemoPass#2026"

PLACES = [
    ("Lalitpur", "Imadol", 27.6620, 85.3420), ("Lalitpur", "Jhamsikhel", 27.6851, 85.3035),
    ("Lalitpur", "Pulchowk", 27.6780, 85.3170), ("Kathmandu", "Baneshwor", 27.6888, 85.3386),
    ("Kathmandu", "Baluwatar", 27.7307, 85.3235), ("Kathmandu", "Tokha", 27.7560, 85.3260),
    ("Bhaktapur", "Thimi", 27.6737, 85.3898), ("Bhaktapur", "Suryabinayak", 27.6671, 85.4343),
]
PROPERTY_KINDS = [("Land", "Land plot", 9_500_000), ("House", "Family house", 32_000_000),
                  ("Apartment", "Apartment", 14_500_000), ("Commercial", "Commercial space", 48_000_000)]
PROVIDERS = [
    ("Sujan Karki", "Civil Engineer", "Engineer", 12, "BE Civil. Structural design, estimation and site supervision."),
    ("Kriti Shakya", "Architect", "Architect", 8, "Municipality drawings, 3D modelling and space planning."),
    ("Ganesh Tamang", "Mason", "Mistry / Mason", 15, "Brick work, plastering and waterproofing."),
    ("Anil Basnet", "Property Broker", "Broker", 6, "Buying, selling and rentals across the valley."),
    ("Sabina Joshi", "Property Lawyer", "Legal Services", 10, "Registration, contract drafting and land disputes."),
]
LISTINGS = [
    ("Structural design & estimation", "Engineer", 25000, "Full structural drawings with a bill of quantities."),
    ("House plan & 3D view", "Architect", 18000, "Floor plans, elevations and a 3D walkthrough."),
    ("Plastering & waterproofing", "Mistry / Mason", 450, "Per sq. m. Labour only; materials extra."),
    ("Property purchase advisory", "Broker", 15000, "Site visits, price negotiation and paperwork support."),
    ("Land registration support", "Legal Services", 12000, "Lalpurja check, tax clearance and registration."),
]


class Command(BaseCommand):
    help = "Create demo users, properties, providers and service listings (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--force", action="store_true", help="run even though DEBUG is off (NEVER on a real production database)")

    def handle(self, *args, **opts):
        from django.conf import settings
        from django.core.management.base import CommandError

        if not settings.DEBUG and not opts["force"]:
            raise CommandError("seed_demo creates accounts (including an administrator) with a PUBLISHED password, so it is blocked when DEBUG is off. "
                               "Use `seed_initial_data` + `ensure_admin` for a real server, or pass --force on a throw-away demo machine.")
        def user(email, role, first, last="", **extra):
            u, made = User.objects.get_or_create(email=email, defaults={"role": role, "first_name": first, "last_name": last, **extra})
            if made:
                u.set_password(PASSWORD)
                u.save()
            return u

        admin = user("admin@demo.np", "admin", "Demo", "Admin", is_staff=True, is_superuser=True)
        buyer = user("buyer@demo.np", "buyer", "Bibek", "Rai", phone="9800000001")
        sellers = [user(f"seller{i}@demo.np", "seller", n, l, phone=f"98000001{i:02d}")
                   for i, (n, l) in enumerate([("Pooja", "Shrestha"), ("Santosh", "Dangol"), ("Sushma", "Bhandari")], 1)]
        cats = {c.name: c for c in Category.objects.all()}
        if not cats:
            self.stderr.write("Run `python manage.py seed_categories` first.")
            return

        made_props = 0
        for i in range(24):
            district, area, lat, lng = PLACES[i % len(PLACES)]
            cat_name, label, price = PROPERTY_KINDS[i % len(PROPERTY_KINDS)]
            _, made = Property.objects.get_or_create(
                title=f"{label} in {area} #{i + 1}", seller=sellers[i % len(sellers)],
                defaults=dict(
                    category=cats[cat_name], description=f"{label} near {area} with road access and utilities.",
                    price=price + (i * 250_000), land_area=4 + i % 6, area_unit="aana",
                    bedrooms=0 if cat_name in ("Land", "Commercial") else 2 + i % 4, bathrooms=0 if cat_name == "Land" else 1 + i % 3,
                    province="Bagmati", district=district, municipality=area, ward=1 + i % 9,
                    latitude=lat, longitude=lng, features=["parking", "road access"] if i % 2 else ["garden"],
                    status=Property.Status.APPROVED if i % 6 else Property.Status.PENDING))
            made_props += made

        made_prov = 0
        for n, (name, _prof, cat, yrs, bio) in enumerate(PROVIDERS):
            first, last = name.split(" ", 1)
            u = user(f"pro{n + 1}@demo.np", "provider", first, last, phone=f"98100001{n:02d}")
            provider, made = ServiceProvider.objects.get_or_create(
                user=u, defaults=dict(display_name=name, bio=bio, qualifications=bio, experience_years=yrs, is_verified=n % 2 == 0))
            if cat in cats:
                provider.categories.add(cats[cat])
            for district in ("Kathmandu", "Lalitpur"):
                ServiceLocation.objects.get_or_create(provider=provider, district=district, municipality="")
            title, lcat, price, desc = LISTINGS[n]
            if lcat in cats:
                ServiceListing.objects.get_or_create(provider=provider, title=title,
                                                     defaults=dict(category=cats[lcat], description=desc, price_from=price))
            made_prov += made

        self.stdout.write(self.style.SUCCESS(
            f"Demo data ready: {made_props} new properties, {made_prov} new providers. "
            f"Logins (password {PASSWORD}): admin@demo.np, buyer@demo.np, seller1@demo.np, pro1@demo.np"))
