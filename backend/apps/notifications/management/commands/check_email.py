"""Send one real test email using the current EMAIL_* settings. Prints the configuration (never the password).

    python manage.py check_email you@example.com
"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.core.exceptions import ValidationError

from apps.notifications import emails


class Command(BaseCommand):
    help = "Send a test email to verify SMTP settings."

    def add_arguments(self, parser):
        parser.add_argument("to", help="recipient address")

    def handle(self, *args, **opts):
        try:
            validate_email(opts["to"])
        except ValidationError as exc:
            raise CommandError("That is not a valid email address.") from exc
        backend = settings.EMAIL_BACKEND.rsplit(".", 2)[-2]
        self.stdout.write(f"backend={backend} host={settings.EMAIL_HOST or '(none)'} port={settings.EMAIL_PORT} tls={settings.EMAIL_USE_TLS} "
                          f"ssl={settings.EMAIL_USE_SSL} user={settings.EMAIL_HOST_USER or '(none)'} password={'set' if settings.EMAIL_HOST_PASSWORD else 'NOT set'} "
                          f"from={settings.DEFAULT_FROM_EMAIL}")
        if backend == "console":
            self.stdout.write(self.style.WARNING("EMAIL_HOST is empty: emails are only printed below, not delivered."))
        ok = emails.send_email(opts["to"], "MagicProperty test email", "Email delivery works",
                               ["This is a test message from your MagicProperty server."], greeting="Hello,",
                               button=("Open MagicProperty", emails.site_url("/")), essential=True)
        self.stdout.write(self.style.SUCCESS("Handed to the mail server. Check the inbox (and spam folder).") if ok
                          else self.style.ERROR("Sending FAILED. See the error logged above (wrong host/port/credentials, blocked port, or TLS/SSL mix-up)."))
