from django.contrib import admin

from apps.moderation.models import Commentaire, RequeteModerateur


@admin.register(Commentaire)
class CommentaireAdmin(admin.ModelAdmin):
    list_display = ("id", "id_document", "id_auteur", "statut_moderation", "date_depot")
    list_filter = ("statut_moderation",)


@admin.register(RequeteModerateur)
class RequeteAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "type",
        "statut",
        "decision_admin",
        "id_moderateur",
        "date_creation",
    )
    list_filter = ("type", "statut")
