import os

from django.conf import settings
from django.db.models import Q
from rest_framework import serializers

from .models import Document

# extension -> (content type we will serve it as, magic-bytes check)
ALLOWED = {
    ".pdf": ("application/pdf", lambda h: h.startswith(b"%PDF")),
    ".png": ("image/png", lambda h: h.startswith(b"\x89PNG\r\n\x1a\n")),
    ".jpg": ("image/jpeg", lambda h: h.startswith(b"\xff\xd8\xff")),
    ".jpeg": ("image/jpeg", lambda h: h.startswith(b"\xff\xd8\xff")),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", lambda h: h.startswith(b"PK\x03\x04")),
}
LEGAL_NOTE = ("Documents and templates on this platform are provided for convenience only and are not legal "
              "advice. Have important contracts reviewed by a qualified lawyer.")


def validate_upload(f):
    """Check extension, size and real file signature. Returns the content type to store."""
    ext = os.path.splitext(f.name)[1].lower()
    if ext not in ALLOWED:
        raise serializers.ValidationError("Allowed file types: PDF, DOCX, PNG, JPG.")
    if f.size == 0:
        raise serializers.ValidationError("The file is empty.")
    if f.size > settings.MAX_DOCUMENT_SIZE_MB * 1024 * 1024:
        raise serializers.ValidationError(f"File must be under {settings.MAX_DOCUMENT_SIZE_MB} MB.")
    head = f.read(8)
    f.seek(0)
    content_type, signature_ok = ALLOWED[ext]
    if not signature_ok(head):
        raise serializers.ValidationError("File content does not match its extension.")
    return content_type


def visible_documents(user):
    qs = Document.objects.select_related("category", "owner", "property")
    if user.is_platform_admin:
        return qs
    return qs.filter(Q(owner=user) | Q(shared_with=user) | Q(is_template=True, category__is_active=True)).distinct()


def can_download(user, doc):
    return visible_documents(user).filter(pk=doc.pk).exists()
