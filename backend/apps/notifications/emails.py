"""All outgoing email goes through send_email(): one branded layout, never raises, optional background sending."""
import logging
import re
import threading

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string

logger = logging.getLogger(__name__)
SITE_NAME = "MagicProperty"

# related_type -> page on the website that shows it
_LINKS = {
    "property": lambda i: f"/property/{i}", "provider": lambda i: f"/professional/{i}", "inquiry": lambda i: "/dashboard/inquiries",
    "service_request": lambda i: "/dashboard/requests", "payment": lambda i: "/payments", "document": lambda i: "/documents",
    "project": lambda i: f"/projects/{i}", "moderation": lambda i: "/dashboard/moderation",
}


def site_url(path=""):
    return settings.FRONTEND_URL.rstrip("/") + path


def link_for(related_type, related_id):
    """Website path for a notification's related record, or '' when there is none."""
    make = _LINKS.get(related_type or "")
    return make(related_id) if make else ""


def _deliver(msg):
    try:
        msg.send(fail_silently=False)
        return True
    except Exception:  # noqa: BLE001 - email trouble must never break a request; the cause is in the log
        logger.exception("Email to %s could not be sent", ", ".join(msg.to))
        return False


def send_email(to, subject, heading, paragraphs=(), *, greeting="", button=None, note="", essential=False):
    """Render and send one email. Returns True if it was handed to the mail server (or queued for background sending).

    button: (label, absolute_url). essential=True marks a security/account email that is not covered by the user's opt-out
    (the footer then says why they received it). Never raises."""
    if not to:
        return False
    ctx = {"site_name": SITE_NAME, "heading": heading, "greeting": greeting, "paragraphs": [p for p in paragraphs if p],
           "button": button, "note": note, "essential": essential, "settings_url": site_url("/dashboard/account")}
    try:
        text = render_to_string("emails/message.txt", ctx)
        html = render_to_string("emails/message.html", ctx)
        msg = EmailMultiAlternatives(re.sub(r"\s+", " ", subject).strip()[:150], text, None, [to])  # no newlines: blocks header injection
        msg.attach_alternative(html, "text/html")
    except Exception:  # noqa: BLE001
        logger.exception("Could not build email %r", subject)
        return False
    if getattr(settings, "EMAIL_SEND_IN_BACKGROUND", False):
        threading.Thread(target=_deliver, args=(msg,), daemon=True).start()
        return True
    return _deliver(msg)


def greeting_for(user):
    return f"Hi {user.first_name}," if getattr(user, "first_name", "") else "Hello,"
