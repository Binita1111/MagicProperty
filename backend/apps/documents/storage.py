from django.conf import settings
from django.core.files.storage import FileSystemStorage


class PrivateStorage(FileSystemStorage):
    """Stores files outside MEDIA_ROOT and refuses to build any URL, so a link can never leak by accident."""

    def url(self, name):
        raise ValueError("Private documents have no public URL. Use the authenticated download endpoint.")


def get_private_storage():
    return PrivateStorage(location=settings.PRIVATE_MEDIA_ROOT)
