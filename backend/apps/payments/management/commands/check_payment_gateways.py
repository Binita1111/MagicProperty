"""Probe the configured gateways from THIS machine. Moves no money and creates no payments.

    python manage.py check_payment_gateways

eSewa : asks the status API about a made-up transaction. A JSON answer (NOT_FOUND) proves the server is reachable and the
        product code is accepted. It cannot prove the signing secret: only a real checkout can (see DEPLOYMENT.md).
Khalti: calls lookup with a made-up pidx. 'Invalid token' => the secret key is wrong; any other JSON answer => key accepted.
"""
from django.conf import settings
from django.core.management.base import BaseCommand

from apps.payments.providers import GatewayError, PaymentsUnavailable, available_providers, get_provider, http
from apps.payments.providers import esewa, khalti


class Command(BaseCommand):
    help = "Check payment gateway configuration and connectivity (no money moves)."

    def handle(self, *args, **opts):
        self.stdout.write(f"PAYMENT_MODE={settings.PAYMENT_MODE}  BACKEND_PUBLIC_URL={settings.BACKEND_PUBLIC_URL}")
        self.stdout.write("Enabled and configured: " + (", ".join(p["code"] for p in available_providers()) or "none"))
        if settings.PAYMENT_MODE == "live" and not settings.BACKEND_PUBLIC_URL.startswith("https://"):
            self.stdout.write(self.style.ERROR("BACKEND_PUBLIC_URL must be https:// in live mode (gateways redirect customers back to it)."))
        for name in ("esewa", "khalti"):
            try:
                p = get_provider(name)
            except PaymentsUnavailable as exc:
                self.stdout.write(f"- {name}: not checked ({exc})")
                continue
            try:
                if name == "esewa":
                    status, data = http.request_json("GET", esewa.URLS[p.mode]["status"], params={
                        "product_code": p.product_code, "total_amount": "100", "transaction_uuid": "mp-connectivity-check"})
                    ok = status == 200 and "status" in data
                    self.stdout.write(self.style.SUCCESS(f"- esewa ({p.mode}): reachable, answered {data.get('status')}") if ok
                                      else self.style.ERROR(f"- esewa ({p.mode}): unexpected answer HTTP {status} {str(data)[:120]}"))
                else:
                    status, data = http.request_json("POST", f"{p.base}/api/v2/epayment/lookup/", headers=p._headers(), body={"pidx": "mpconnectivitycheck"})
                    bad_key = status in (401, 403) or "invalid token" in str(data).lower()
                    self.stdout.write(self.style.ERROR(f"- khalti ({p.mode}): secret key REJECTED ({str(data)[:100]})") if bad_key
                                      else self.style.SUCCESS(f"- khalti ({p.mode}): reachable, key accepted (HTTP {status})"))
            except GatewayError as exc:
                self.stdout.write(self.style.ERROR(f"- {name}: {exc}"))
