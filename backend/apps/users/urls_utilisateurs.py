from django.urls import path

from apps.users.views import (
    VueUtilisateurAvertissements,
    VueUtilisateurDetail,
    VueUtilisateurListe,
)

urlpatterns = [
    path("", VueUtilisateurListe.as_view(), name="utilisateurs"),
    path(
        "/<int:id_utilisateur>/avertissements",
        VueUtilisateurAvertissements.as_view(),
        name="utilisateur-avertissements",
    ),
    path(
        "/<int:id_utilisateur>",
        VueUtilisateurDetail.as_view(),
        name="utilisateur-detail",
    ),
]
