import logging

from django.conf import settings
from django.utils.module_loading import import_string

from .models import Notification

logger = logging.getLogger(__name__)
K = Notification.Kind


def notify(user, kind, title, message="", related=None):
    """Create a notification for `user` and push it through any extra channels.

    `related` is an optional (type_string, id) tuple. A failing extra channel never breaks the caller.
    """
    if user is None or not user.is_active:
        return None
    related_type, related_id = related if related else ("", None)
    n = Notification.objects.create(
        user=user, kind=kind, title=title[:150], message=message, related_type=related_type, related_id=related_id
    )
    for path in getattr(settings, "NOTIFICATION_EXTRA_CHANNELS", []):
        try:
            import_string(path)().send(n)
        except Exception:  # noqa: BLE001 - delivery must never crash a request
            logger.exception("Notification channel %s failed", path)
    return n


def mark_all_read(user):
    return Notification.objects.filter(user=user, is_read=False).update(is_read=True)


def notify_admins(kind, title, message="", related=None):
    """Tell every active administrator (in-app and, per their settings, by email). Never raises."""
    from django.contrib.auth import get_user_model
    from django.db.models import Q

    User = get_user_model()
    for admin in User.objects.filter(Q(is_staff=True) | Q(role="admin"), is_active=True):
        try:
            notify(admin, kind, title, message, related)
        except Exception:  # noqa: BLE001
            logger.exception("Could not notify administrator %s", admin.pk)
