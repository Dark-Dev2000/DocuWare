from django.apps import AppConfig


class DocumentsConfig(AppConfig):
    """Documents, versions, validations et accès restreints (RB3 à RB8)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.documents"
    verbose_name = "Documents et versions"
