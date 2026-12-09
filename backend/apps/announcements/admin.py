from django.contrib import admin

from apps.announcements.models import Annonce


@admin.register(Annonce)
class AnnonceAdmin(admin.ModelAdmin):
    list_display = ("titre", "auteur", "type_cible", "id_cible", "date_publication")
    list_filter = ("type_cible",)
