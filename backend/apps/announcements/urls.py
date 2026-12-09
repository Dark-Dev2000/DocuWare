from django.urls import path

from apps.announcements.views import VueAnnonceDetail, VueAnnoncesListe

urlpatterns = [
    path("", VueAnnoncesListe.as_view(), name="annonces"),
    path("/<int:id_annonce>", VueAnnonceDetail.as_view(), name="annonce-detail"),
]
