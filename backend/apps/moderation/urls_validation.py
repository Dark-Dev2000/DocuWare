from django.urls import path

from apps.moderation.views import VueBannette

urlpatterns = [
    path("/bannette", VueBannette.as_view(), name="validation-bannette"),
]
