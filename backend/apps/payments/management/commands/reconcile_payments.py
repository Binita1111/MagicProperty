from django.core.management.base import BaseCommand

from apps.payments import services


class Command(BaseCommand):
    help = "Re-check unfinished eSewa/Khalti payments with the gateway (run from cron every few minutes)."

    def add_arguments(self, parser):
        parser.add_argument("--older-than", type=int, default=5, help="only check payments older than this many minutes (default 5)")

    def handle(self, *args, **opts):
        r = services.reconcile(older_than_minutes=opts["older_than"])
        self.stdout.write(", ".join(f"{k}={v}" for k, v in r.items()))
