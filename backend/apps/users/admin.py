from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from apps.users.models import (
    Avertissement,
    CodeVerification,
    EnseignantModule,
    PerimetreModerateur,
    Utilisateur,
)


@admin.register(Utilisateur)
class UtilisateurAdmin(BaseUserAdmin):
    list_display = (
        "matricule",
        "email",
        "nom",
        "prenom",
        "role",
        "statut_compte",
        "email_verifie",
    )
    list_filter = ("role", "statut_compte")
    search_fields = ("matricule", "email", "nom", "prenom")
    ordering = ("-date_creation",)
    fieldsets = (
        (None, {"fields": ("matricule", "email", "password")}),
        (
            "Profil",
            {
                "fields": (
                    "nom",
                    "prenom",
                    "role",
                    "statut_compte",
                    "email_verifie",
                    "id_promotion",
                    "id_departement",
                )
            },
        ),
        (
            "Permissions",
            {"fields": ("is_staff", "is_superuser", "groups", "user_permissions")},
        ),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": (
                    "matricule",
                    "email",
                    "nom",
                    "prenom",
                    "role",
                    "password1",
                    "password2",
                ),
            },
        ),
    )


@admin.register(PerimetreModerateur)
class PerimetreAdmin(admin.ModelAdmin):
    list_display = ("utilisateur", "type_perimetre", "id_cible", "date_designation")


admin.site.register(Avertissement)
admin.site.register(CodeVerification)

admin.site.register(EnseignantModule)
