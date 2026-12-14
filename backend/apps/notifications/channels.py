"""Delivery channels. The database row is always written; extra channels are optional add-ons.
To add real-time (WebSocket) or SMS later: write a class with a send(notification) method
and list its dotted path in settings.NOTIFICATION_EXTRA_CHANNELS. Nothing else changes.
"""
import logging

from . import emails
from .models import Notification

logger = logging.getLogger(__name__)
ESSENTIAL_KINDS = {Notification.Kind.ACCOUNT}  # security/account mail ignores the user's opt-out


class BaseChannel:
    def send(self, notification):
        raise NotImplementedError


class EmailChannel(BaseChannel):
    """Emails the notification to its user (HTML + text). Honours the user's opt-out except for account/security notices."""

    def send(self, notification):
        user = notification.user
        essential = notification.kind in ESSENTIAL_KINDS
        if not user.email or not (essential or user.email_notifications):
            return
        path = emails.link_for(notification.related_type, notification.related_id) or "/notifications"
        emails.send_email(user.email, notification.title, notification.title, [notification.message],
                          greeting=emails.greeting_for(user), button=("Open MagicProperty", emails.site_url(path)), essential=essential)
