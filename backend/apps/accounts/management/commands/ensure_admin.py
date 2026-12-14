"""Create (or repair) the administrator account WITHOUT any built-in password.

    ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-unique-passphrase' python manage.py ensure_admin
    python manage.py ensure_admin --email you@example.com        # prompts for the password (not echoed)

- An existing account keeps its password unless you pass --reset-password.
- The password must pass Django's validators (length, common-password and similarity checks) and is never printed.
"""
import getpass
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email

User = get_user_model()


class Command(BaseCommand):
    help = "Create or repair the administrator account (no default password)."

    def add_arguments(self, parser):
        parser.add_argument("--email", default=os.environ.get("ADMIN_EMAIL", ""))
        parser.add_argument("--reset-password", action="store_true", help="set a new password for an existing account")

    def handle(self, *args, **opts):
        email = (opts["email"] or "").strip().lower()
        try:
            validate_email(email)
        except ValidationError as exc:
            raise CommandError("Provide a valid --email (or ADMIN_EMAIL).") from exc
        user = User.objects.filter(email__iexact=email).first()
        need_password = user is None or opts["reset_password"]
        password = None
        if need_password:
            password = os.environ.get("ADMIN_PASSWORD") or (getpass.getpass("Admin password: ") if os.isatty(0) else "")
            if not password:
                raise CommandError("No password given. Set ADMIN_PASSWORD or run interactively.")
            try:
                validate_password(password, user=User(email=email))
            except ValidationError as exc:
                raise CommandError("Password rejected: " + " ".join(exc.messages)) from exc
        if user is None:
            user = User.objects.create_superuser(email=email, password=password)
            self.stdout.write(self.style.SUCCESS(f"Administrator {email} created."))
        else:
            fixes = []
            for field, want in (("role", "admin"), ("is_staff", True), ("is_superuser", True), ("is_active", True)):
                if getattr(user, field) != want:
                    setattr(user, field, want)
                    fixes.append(field)
            if password:
                user.set_password(password)
                fixes.append("password")
            user.save()
            self.stdout.write(self.style.SUCCESS(f"Administrator {email} already existed; updated: {', '.join(fixes) or 'nothing (already correct)'}."))
        if not user.email_verified:
            User.objects.filter(pk=user.pk).update(email_verified=True)  # the operator's own address: no confirmation email needed
