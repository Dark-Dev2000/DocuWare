from django.urls import path

from apps.core.views import VueJournal

urlpatterns = [
    path("", VueJournal.as_view(), name="journal"),
]
