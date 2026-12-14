"""One command that prepares an empty database. Safe to run repeatedly; never deletes or overwrites anything.

    python manage.py seed_initial_data                 # structure: categories, locations, document categories, project stages
    python manage.py seed_initial_data --demo          # + ILLUSTRATIVE cost rates and example payment products (demonstration only)
    ADMIN_EMAIL=... ADMIN_PASSWORD=... python manage.py seed_initial_data      # also creates the administrator

Then run `python manage.py check_initial_data` to verify the result.
"""
import os

from django.core.management import call_command
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Seed all reference data (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="also create ILLUSTRATIVE demo cost rates and example payment products")

    def handle(self, *args, **opts):
        steps = ["seed_categories", "seed_project_stages", "seed_locations", "seed_document_categories"]
        if opts["demo"]:
            steps.append("seed_demo_pricing")
        for name in steps:
            self.stdout.write(self.style.MIGRATE_HEADING(name))
            call_command(name, stdout=self.stdout, stderr=self.stderr)
        if os.environ.get("ADMIN_EMAIL") and os.environ.get("ADMIN_PASSWORD"):
            self.stdout.write(self.style.MIGRATE_HEADING("ensure_admin"))
            call_command("ensure_admin", stdout=self.stdout, stderr=self.stderr)
        else:
            self.stdout.write("Administrator not created (set ADMIN_EMAIL and ADMIN_PASSWORD, or run `manage.py ensure_admin`).")
        if not opts["demo"]:
            self.stdout.write("Cost rates and payment products are business decisions: add them in Dashboard -> Cost rates / Products "
                              "(or use --demo for clearly-labelled illustrative values).")
