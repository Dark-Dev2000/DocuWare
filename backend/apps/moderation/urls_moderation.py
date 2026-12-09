from django.urls import path

from apps.moderation.views import (
    VueAvertissementCreation,
    VueCommentairesModeration,
    VuePerimetreDetail,
    VuePerimetres,
    VueRequeteDetail,
    VueRequetesListe,
)

urlpatterns = [
    path(
        "/avertissements",
        VueAvertissementCreation.as_view(),
        name="moderation-avertissements",
    ),
    path(
        "/commentaires",
        VueCommentairesModeration.as_view(),
        name="moderation-commentaires",
    ),
    path("/requetes", VueRequetesListe.as_view(), name="moderation-requetes"),
    path(
        "/requetes/<int:id_requete>",
        VueRequeteDetail.as_view(),
        name="moderation-requete-detail",
    ),
    path("/perimetres", VuePerimetres.as_view(), name="moderation-perimetres"),
    path(
        "/perimetres/<int:id_perimetre>",
        VuePerimetreDetail.as_view(),
        name="moderation-perimetre-detail",
    ),
]
