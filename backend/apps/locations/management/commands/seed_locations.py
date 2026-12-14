from django.core.management.base import BaseCommand
from django.db import transaction

from apps.locations.data import DISTRICTS, MUNICIPALITIES
from apps.locations.models import District, Municipality


class Command(BaseCommand):
    help = "Create Nepal's 77 districts and a partial list of well-known municipalities. Safe to repeat; never deletes or overwrites."

    @transaction.atomic
    def handle(self, *args, **opts):
        d_new = m_new = 0
        for province, names in DISTRICTS.items():
            for name in names:
                _, made = District.objects.get_or_create(name=name, defaults={"province": province})
                d_new += made
        by_name = {d.name: d for d in District.objects.all()}
        for district, towns in MUNICIPALITIES.items():
            for town in towns:
                _, made = Municipality.objects.get_or_create(district=by_name[district], name=town)
                m_new += made
        self.stdout.write(f"districts: {d_new} created ({District.objects.count()} total); municipalities: {m_new} created ({Municipality.objects.count()} total)")
