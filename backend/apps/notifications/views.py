"""Vues Notifications (§3.7) : liste paginée, lecture individuelle, lecture totale."""

from rest_framework.views import APIView

from apps.core.exceptions import ErreurMetier
from apps.core.permissions import EstAuthentifie
from apps.core.reponses import reponse_succes
from apps.notifications.models import Notification
from apps.notifications.serializers import NotificationSerialiseur


class VueNotificationsListe(APIView):
    """GET /notifications — du destinataire, filtre lu= (true/false), tri recent."""

    permission_classes = [EstAuthentifie]

    def get(self, request):
        from apps.core.pagination import EnveloppePagination

        queryset = Notification.objects.filter(id_destinataire=request.user)
        lu = request.query_params.get("lu")
        if lu is not None:
            if lu.lower() not in {"true", "false"}:
                raise ErreurMetier(
                    "VALIDATION_ERREUR",
                    statut=400,
                    erreurs={"lu": ["Valeurs autorisées : true, false."]},
                )
            queryset = queryset.filter(lu=lu.lower() == "true")
        tri = request.query_params.get("tri", "recent")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent."]},
            )
        queryset = queryset.order_by("-date_envoi" if tri == "recent" else "date_envoi")
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            NotificationSerialiseur(page, many=True).data
        )


class VueNotificationLecture(APIView):
    """POST /notifications/{id}/lecture — destinataire uniquement."""

    permission_classes = [EstAuthentifie]

    def post(self, request, id_notification):
        notification = Notification.objects.filter(
            id=id_notification, id_destinataire=request.user
        ).first()
        if notification is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        notification.lu = True
        notification.save(update_fields=["lu"])
        return reponse_succes(NotificationSerialiseur(notification).data)


class VueLectureTotale(APIView):
    """POST /notifications/lecture-totale — marque toutes les notifications comme lues."""

    permission_classes = [EstAuthentifie]

    def post(self, request):
        total = Notification.objects.filter(
            id_destinataire=request.user, lu=False
        ).update(lu=True)
        return reponse_succes({"marquees_lues": total})
