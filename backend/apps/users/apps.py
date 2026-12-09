from django.apps import AppConfig


class UsersConfig(AppConfig):
    """Comptes, rôles, codes de vérification, périmètres et avertissements."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.users"
    verbose_name = "Utilisateurs et rôles"
