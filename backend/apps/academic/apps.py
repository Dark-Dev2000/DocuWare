from django.apps import AppConfig


class AcademicConfig(AppConfig):
    """Référentiel académique : départements, filières, promotions, modules,
    types de documents, extensions et règles d'upload."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.academic"
    verbose_name = "Référentiels académiques"
