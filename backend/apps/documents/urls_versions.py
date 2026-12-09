from django.urls import path

from apps.documents.views import (
    VueVersionApercu,
    VueVersionDetail,
    VueVersionTelechargement,
)

urlpatterns = [
    path(
        "versions/<int:id_version>", VueVersionDetail.as_view(), name="version-detail"
    ),
    path(
        "versions/<int:id_version>/telechargement",
        VueVersionTelechargement.as_view(),
        name="version-telechargement",
    ),
    path(
        "versions/<int:id_version>/apercu",
        VueVersionApercu.as_view(),
        name="version-apercu",
    ),
]
