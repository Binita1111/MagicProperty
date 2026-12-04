"""Delivery channels. The database row is always written; extra channels are optional add-ons.

To add real-time (WebSocket) or SMS later: write a class with a send(notification) method
and list its dotted path in settings.NOTIFICATION_EXTRA_CHANNELS. Nothing else changes.
"""
import logging

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger(__name__)


class BaseChannel:
    def send(self, notification):
        raise NotImplementedError


class EmailChannel(BaseChannel):
    """Emails the user. Disabled unless 'apps.notifications.channels.EmailChannel' is configured."""

    def send(self, notification):
        send_mail(notification.title, notification.message or notification.title, None, [notification.user.email])
