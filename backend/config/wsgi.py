import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
application = get_wsgi_application()

from config.production_checks import assert_production_ready  # noqa: E402

assert_production_ready()  # refuse to serve with a weak SECRET_KEY, wildcard hosts, etc.
