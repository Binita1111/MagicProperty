"""Runs the Django development server with the OUTBOUND eSewa/Khalti HTTP calls replaced by an in-memory fake, for the browser E2E suite.
No application code is changed. A payment reference listed in GATEWAY_PAID_FILE counts as "paid at the gateway"; the test appends to that file
to play the customer. Run from the backend folder (start-backend.sh does this). NEVER use against real data.
"""
import os
import sys

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
sys.path.insert(0, os.getcwd())
import django  # noqa: E402

django.setup()
from apps.payments.providers import http as phttp  # noqa: E402

PAID = os.environ.get("GATEWAY_PAID_FILE", "/tmp/e2e/paid.txt")
PORT = os.environ.get("PORT", "8000")


def paid():
    try:
        return set(open(PAID).read().split())
    except FileNotFoundError:
        return set()


def fake(method, url, *, headers=None, body=None, params=None, timeout=15):
    if "esewa" in url and "/transaction/status" in url:
        ref = params["transaction_uuid"]
        base = {"product_code": params["product_code"], "transaction_uuid": ref, "total_amount": float(params["total_amount"])}
        return 200, {**base, "status": "COMPLETE", "ref_id": "ES" + ref[:8].upper()} if ref in paid() else {**base, "status": "NOT_FOUND"}
    if "khalti" in url and url.endswith("/epayment/initiate/"):
        assert headers["Authorization"].startswith("key "), "the secret must be sent as a header"
        pidx = "PIDX" + body["purchase_order_id"][:12]
        return 200, {"pidx": pidx, "payment_url": f"https://test-pay.khalti.com/?pidx={pidx}", "expires_at": "2099-01-01T00:00:00"}
    if "khalti" in url and url.endswith("/epayment/lookup/"):
        pidx = body["pidx"]
        if any(r.startswith(pidx[4:]) for r in paid()):
            from apps.payments.models import Payment
            p = Payment.objects.get(provider_reference=pidx)
            return 200, {"pidx": pidx, "total_amount": int(p.amount * 100), "status": "Completed", "transaction_id": "KT" + pidx[4:].upper(), "fee": 0, "refunded": False}
        return 200, {"pidx": pidx, "total_amount": 0, "status": "Initiated"}
    raise AssertionError(f"unexpected gateway call {method} {url}")


phttp.request_json = fake
from django.core.management import execute_from_command_line  # noqa: E402

execute_from_command_line(["manage.py", "runserver", f"127.0.0.1:{PORT}", "--noreload"])
