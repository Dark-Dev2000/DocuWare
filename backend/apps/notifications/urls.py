from django.urls import path

from apps.notifications.views import (
    VueLectureTotale,
    VueNotificationLecture,
    VueNotificationsListe,
)

urlpatterns = [
    path("", VueNotificationsListe.as_view(), name="notifications"),
    path(
        "/<int:id_notification>/lecture",
        VueNotificationLecture.as_view(),
        name="notification-lecture",
    ),
    path(
        "/lecture-totale",
        VueLectureTotale.as_view(),
        name="notifications-lecture-totale",
    ),
]
