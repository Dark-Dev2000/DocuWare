from django.urls import path

from apps.academic.views import (
    VueDepartements,
    VueFilieres,
    VueModules,
    VuePromotions,
    VueReferentiels,
)

urlpatterns = [
    path("departements", VueDepartements.as_view(), name="departements"),
    path("filieres", VueFilieres.as_view(), name="filieres"),
    path("promotions", VuePromotions.as_view(), name="promotions"),
    path("modules", VueModules.as_view(), name="modules"),
    path("referentiels", VueReferentiels.as_view(), name="referentiels"),
]
