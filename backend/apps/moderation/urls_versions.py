from django.urls import path

from apps.moderation.views import VueDecisionVersion

# §3.5 — POST /versions/{id}/decision : la vue vit dans le module moderation
# mais est montée sous /versions/ à côté des routes documents (montage à
# l'étape moderation pour préserver l'empilement des branches).
urlpatterns = [
    path(
        "versions/<int:id_version>/decision",
        VueDecisionVersion.as_view(),
        name="version-decision",
    ),
]
