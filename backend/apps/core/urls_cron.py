from django.urls import path

from apps.core.views_cron import VueCronPurgeRejets, VueCronRelanceModerateurs

urlpatterns = [
    path("/purge-rejets", VueCronPurgeRejets.as_view(), name="cron-purge-rejets"),
    path(
        "/relance-moderateurs", VueCronRelanceModerateurs.as_view(), name="cron-relance"
    ),
]
