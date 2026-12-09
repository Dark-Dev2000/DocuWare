from django.contrib import admin

from apps.documents.models import Document, DocumentAcces, Validation, VersionDocument


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "titre",
        "statut",
        "visibilite",
        "origine",
        "id_auteur",
        "date_creation",
    )
    list_filter = ("statut", "visibilite", "origine")


@admin.register(VersionDocument)
class VersionDocumentAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "id_document",
        "numero_version",
        "statut",
        "taille_octets",
        "date_depot",
    )
    list_filter = ("statut",)


@admin.register(Validation)
class ValidationAdmin(admin.ModelAdmin):
    list_display = ("id", "decision", "id_version", "id_moderateur", "date_decision")


admin.site.register(DocumentAcces)
