import json

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.payments import services
from apps.payments.models import Payment
from apps.payments.providers.sandbox import sign


class Command(BaseCommand):
    help = "DEV ONLY: send a correctly signed sandbox webhook for a payment reference."

    def add_arguments(self, parser):
        parser.add_argument("reference")
        parser.add_argument("--status", choices=["succeeded", "failed"], default="succeeded")

    def handle(self, *args, **o):
        if settings.PAYMENT_MODE != "sandbox" or not settings.PAYMENT_WEBHOOK_SECRET:
            raise CommandError("Sandbox mode with PAYMENT_WEBHOOK_SECRET is required.")
        pay = Payment.objects.filter(reference=o["reference"]).first()
        if not pay:
            raise CommandError("No such payment.")
        body = json.dumps({"event_id": f"sim-{pay.reference}-{o['status']}", "reference": pay.reference,
                           "status": o["status"], "amount": str(pay.amount), "currency": pay.currency}).encode()
        code, detail = services.process_webhook("sandbox", {"X-Signature": sign(body, settings.PAYMENT_WEBHOOK_SECRET)}, body)
        self.stdout.write(f"{code}: {detail}")
