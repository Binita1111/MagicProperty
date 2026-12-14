from django.contrib import admin

from .models import District, Municipality

admin.site.register(District, list_display=("name", "province"), list_filter=("province",), search_fields=("name",))
admin.site.register(Municipality, list_display=("name", "district"), list_filter=("district__province",), search_fields=("name", "district__name"))
