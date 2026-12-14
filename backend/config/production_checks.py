"""Production safety net.

assert_production_ready()  is called by wsgi.py / asgi.py: the server REFUSES TO START with an unsafe configuration.
register_checks()          adds the softer findings to `manage.py check --deploy` as warnings/errors.
Neither runs for the development server, tests or management commands, so local work is unaffected.
"""
from django.conf import settings
from django.core.checks import Error, Warning, register
from django.core.exceptions import ImproperlyConfigured

PLACEHOLDER_HINTS = ("replace", "change-me", "changeme", "insecure", "secret-key", "your-secret", "example", "django-insecure", "xxxx", "password")
DEMO_EMAILS = ("admin@demo.np", "buyer@demo.np")  # created by `seed_demo` with a PUBLISHED password


def fatal_problems():
    """Things that make a production deployment unsafe. Empty list = OK."""
    if settings.DEBUG:
        return []
    out = []
    key = settings.SECRET_KEY
    if len(key) < 50 or any(h in key.lower() for h in PLACEHOLDER_HINTS) or len(set(key)) < 12:
        out.append("SECRET_KEY is too short or looks like a placeholder. Generate one: python -c \"import secrets; print(secrets.token_urlsafe(64))\". "
                   "It signs every login token: anyone who knows it can impersonate any user.")
    if "*" in settings.ALLOWED_HOSTS:
        out.append("ALLOWED_HOSTS contains '*'. List your real domain names.")
    if any("md5" in h.lower() for h in settings.PASSWORD_HASHERS):
        out.append("The weak MD5 password hasher is active.")
    if settings.PAYMENT_MODE == "live" and "sandbox" in settings.PAYMENT_PROVIDERS:
        out.append("PAYMENT_MODE=live but the fake 'sandbox' payment provider is enabled.")
    return out


def assert_production_ready():
    problems = fatal_problems()
    if problems:
        raise ImproperlyConfigured("Refusing to start with an unsafe production configuration:\n - " + "\n - ".join(problems))


def register_checks():
    @register("security", deploy=True)
    def magicproperty_deploy_checks(app_configs, **kwargs):
        found = [Error(p, id="magicproperty.E001") for p in fatal_problems()]
        if not settings.EMAIL_HOST:
            found.append(Warning("EMAIL_HOST is empty: emails (including password-reset and confirmation LINKS) are printed to the server log instead of sent.",
                                 hint="Set the EMAIL_* variables; run `manage.py check_email you@example.com`.", id="magicproperty.W001"))
        for name in ("FRONTEND_URL", "BACKEND_PUBLIC_URL"):
            if not str(getattr(settings, name, "")).startswith("https://"):
                found.append(Warning(f"{name} is not an https:// URL. Links in emails and payment redirects must use HTTPS.", id="magicproperty.W002"))
        if any(o.startswith("http://") and "localhost" not in o and "127.0.0.1" not in o for o in settings.CORS_ALLOWED_ORIGINS):
            found.append(Warning("CORS_ALLOWED_ORIGINS contains a plain-http origin.", id="magicproperty.W003"))
        if settings.API_DOCS_ENABLED:
            found.append(Warning("API_DOCS_ENABLED is on: the full API map is public. Turn it off for production.", id="magicproperty.W004"))
        if "sandbox" in settings.PAYMENT_PROVIDERS and not settings.PAYMENT_WEBHOOK_SECRET:
            found.append(Warning("The sandbox payment provider is enabled without PAYMENT_WEBHOOK_SECRET.", id="magicproperty.W005"))
        try:
            from apps.accounts.models import User
            demo = list(User.objects.filter(email__in=DEMO_EMAILS).values_list("email", flat=True))
            if demo and not settings.DEBUG:
                found.append(Error(f"Demo accounts with a published password exist: {', '.join(demo)}. Delete them before going live.", id="magicproperty.E002"))
        except Exception:  # noqa: BLE001 - database not ready (e.g. before migrate): skip this check
            pass
        return found
