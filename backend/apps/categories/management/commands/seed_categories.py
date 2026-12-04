from django.core.management.base import BaseCommand
from django.utils.text import slugify

from apps.categories.models import Category

K = Category.Kind
DATA = {
    K.PROVIDER_TYPE: ["Mistry / Mason", "Broker", "Valuator", "Legal Services", "Finance", "Contractor",
                      "Architect", "Engineer", "Supplier"],
    K.MATERIAL: ["Cement", "Steel / Rebar", "Bricks", "Sand and Aggregate", "Tiles", "Paint", "Plumbing", "Electrical"],
    K.PROPERTY_TYPE: ["Land", "House", "Apartment", "Commercial", "Agricultural"],
    K.FEATURE: ["Contracts", "Estimating and Costing", "Supervision", "Work Itineraries"],
}


class Command(BaseCommand):
    help = "Create the starting categories (safe to run many times)."

    def handle(self, *args, **opts):
        n = 0
        for kind, names in DATA.items():
            for name in names:
                _, created = Category.objects.get_or_create(
                    slug=slugify(name), defaults={"name": name, "kind": kind})
                n += created
        if opts.get("verbosity", 1):
            self.stdout.write(self.style.SUCCESS(f"{n} categories created."))
