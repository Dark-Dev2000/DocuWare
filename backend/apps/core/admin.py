from django.contrib import admin

from apps.core.models import JournalActivite


@admin.register(JournalActivite)
class JournalAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "action",
        "cible_type",
        "cible_id",
        "utilisateur",
        "date_action",
    )
    search_fields = ("action", "details")
    list_filter = ("action",)
