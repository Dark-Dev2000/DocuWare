from django.contrib import admin

from apps.scan.models import ScanJob


@admin.register(ScanJob)
class ScanJobAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "statut",
        "pages_total",
        "id_document",
        "id_utilisateur",
        "date_creation",
    )
    list_filter = ("statut",)
