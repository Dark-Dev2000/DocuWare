from django.apps import AppConfig


class ModerationConfig(AppConfig):
    """Bannette, décisions, commentaires modérés, avertissements, requêtes,
    périmètres (RB4, RB5, RB9, RB11, RB12)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.moderation"
    verbose_name = "Modération"
