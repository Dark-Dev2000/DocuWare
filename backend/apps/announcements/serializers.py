"""Sérialiseurs ANNONCE (contrat §3.8)."""

from rest_framework import serializers

from apps.announcements.models import Annonce


class AnnonceSerialiseur(serializers.ModelSerializer):
    auteur = serializers.SerializerMethodField()

    class Meta:
        model = Annonce
        fields = [
            "id",
            "titre",
            "contenu",
            "date_publication",
            "auteur",
            "type_cible",
            "id_cible",
        ]

    def get_auteur(self, obj):
        if obj.auteur is None:
            return None
        return {"id": obj.auteur.id, "nom": obj.auteur.nom, "prenom": obj.auteur.prenom}


class AnnonceCreationSerialiseur(serializers.Serializer):
    titre = serializers.CharField(max_length=150)
    contenu = serializers.CharField()
    type_cible = serializers.ChoiceField(
        choices=["PUBLIC", "PROMOTION", "FILIERE", "DEPARTEMENT"]
    )
    id_cible = serializers.IntegerField(required=False, allow_null=True)
