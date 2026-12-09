from django.apps import AppConfig


class CoreConfig(AppConfig):
    """Infrastructure transverse : enveloppe, exceptions, journal, stockage."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"
    verbose_name = "Core (infrastructure)"
