from django.contrib import admin

from apps.notifications.models import Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("id", "type", "id_destinataire", "lu", "date_envoi")
    list_filter = ("type", "lu")
