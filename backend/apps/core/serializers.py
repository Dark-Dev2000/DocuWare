"""Sérialiseurs transverses (journal)."""

from rest_framework import serializers

from apps.core.models import JournalActivite


class JournalSerialiseur(serializers.ModelSerializer):
    utilisateur = serializers.SerializerMethodField()

    class Meta:
        model = JournalActivite
        fields = [
            "id",
            "action",
            "cible_type",
            "cible_id",
            "utilisateur",
            "date_action",
            "details",
        ]

    def get_utilisateur(self, obj):
        if obj.utilisateur_id is None:
            return None
        return {
            "id": obj.utilisateur.id,
            "nom": obj.utilisateur.nom,
            "prenom": obj.utilisateur.prenom,
            "role": obj.utilisateur.role,
        }
