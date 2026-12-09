from django.apps import AppConfig


class NotificationsConfig(AppConfig):
    """Notifications in-app + emails transactionnels (SMTP Brevo/Resend)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.notifications"
    verbose_name = "Notifications"
