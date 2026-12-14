from django.core.management.base import BaseCommand

from apps.documents.models import DocumentCategory
from apps.locations.data import DOCUMENT_CATEGORIES


class Command(BaseCommand):
    help = "Create the standard document categories (Lalpurja, Malpot receipt, contract templates ...). Safe to repeat; existing rows are left as the admin edited them."

    def handle(self, *args, **opts):
        made = sum(DocumentCategory.objects.get_or_create(slug=slug, defaults={"name": name, "kind": kind, "is_active": True})[1]
                   for name, slug, kind in DOCUMENT_CATEGORIES)
        self.stdout.write(f"document categories: {made} created ({DocumentCategory.objects.count()} total)")
