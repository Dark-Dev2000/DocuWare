from django.urls import path

from apps.core.views import VueSante

urlpatterns = [
    path("", VueSante.as_view(), name="sante"),
]
