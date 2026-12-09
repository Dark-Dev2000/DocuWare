"""Sérialiseur NOTIFICATION (contrat §3.7)."""

from rest_framework import serializers

from apps.notifications.models import Notification


class NotificationSerialiseur(serializers.ModelSerializer):
    id_destinataire = serializers.IntegerField(
        source="id_destinataire_id", read_only=True
    )

    class Meta:
        model = Notification
        fields = [
            "id",
            "type",
            "contenu",
            "date_envoi",
            "lu",
            "lien",
            "id_destinataire",
        ]
