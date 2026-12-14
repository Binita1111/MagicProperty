from django.apps import AppConfig


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.accounts"

    def ready(self):
        from config.production_checks import register_checks

        register_checks()  # adds MagicProperty's production findings to `manage.py check --deploy`
