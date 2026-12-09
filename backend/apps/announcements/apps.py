from django.apps import AppConfig


class AnnouncementsConfig(AppConfig):
    """Annonces ciblées (RB10) : PUBLIC/PROMOTION/FILIERE/DEPARTEMENT (A6)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.announcements"
    verbose_name = "Annonces"
