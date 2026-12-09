"""Sérialiseurs Modération (contrat §3.5, §3.9)."""

from rest_framework import serializers

from apps.documents.models import VersionDocument
from apps.moderation.models import Commentaire, RequeteModerateur


class CommentaireSerialiseur(serializers.ModelSerializer):
    id_document = serializers.IntegerField(source="id_document_id", read_only=True)
    auteur = serializers.SerializerMethodField()

    class Meta:
        model = Commentaire
        fields = [
            "id",
            "contenu",
            "date_depot",
            "statut_moderation",
            "id_document",
            "auteur",
        ]

    def get_auteur(self, obj):
        if obj.id_auteur is None:
            return None
        return {
            "id": obj.id_auteur.id,
            "nom": obj.id_auteur.nom,
            "prenom": obj.id_auteur.prenom,
        }


class CommentaireCreationSerialiseur(serializers.Serializer):
    contenu = serializers.CharField(max_length=2000, min_length=1)


class BannetteSerialiseur(serializers.ModelSerializer):
    document = serializers.SerializerMethodField()
    auteur = serializers.SerializerMethodField()

    class Meta:
        model = VersionDocument
        fields = ["id", "numero_version", "date_depot", "statut", "document", "auteur"]

    def get_document(self, obj):
        document = obj.id_document
        return {
            "id": document.id,
            "titre": document.titre,
            "visibilite": document.visibilite,
            "statut": document.statut,
            "type": {
                "id": document.id_type.id,
                "code": document.id_type.code,
                "libelle": document.id_type.libelle,
            },
        }

    def get_auteur(self, obj):
        if obj.id_auteur is None:
            return None
        return {
            "id": obj.id_auteur.id,
            "nom": obj.id_auteur.nom,
            "prenom": obj.id_auteur.prenom,
        }


class RequeteSerialiseur(serializers.ModelSerializer):
    moderateur = serializers.SerializerMethodField()
    utilisateur_cible = serializers.SerializerMethodField()
    document = serializers.SerializerMethodField()

    class Meta:
        model = RequeteModerateur
        fields = [
            "id",
            "type",
            "motif",
            "statut",
            "decision_admin",
            "commentaire_admin",
            "date_creation",
            "moderateur",
            "document",
            "utilisateur_cible",
        ]

    def _resume(self, utilisateur):
        if utilisateur is None:
            return None
        return {
            "id": utilisateur.id,
            "nom": utilisateur.nom,
            "prenom": utilisateur.prenom,
        }

    def get_moderateur(self, obj):
        return self._resume(obj.id_moderateur)

    def get_utilisateur_cible(self, obj):
        return self._resume(obj.id_utilisateur_cible)

    def get_document(self, obj):
        if obj.id_document_id is None:
            return None
        return {"id": obj.id_document_id, "titre": obj.id_document.titre}


class RequeteCreationSerialiseur(serializers.Serializer):
    type = serializers.ChoiceField(
        choices=["SUPPRESSION_DOCUMENT", "SUPPRESSION_COMPTE", "CONTESTATION_REJET"]
    )
    motif = serializers.CharField(min_length=1)
    id_document = serializers.IntegerField(required=False, allow_null=True)
    id_utilisateur_cible = serializers.IntegerField(required=False, allow_null=True)


class RequeteDecisionSerialiseur(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["VALIDE", "REJETE"])
    commentaire = serializers.CharField(required=False, allow_blank=True, default="")


class AvertissementCreationSerialiseur(serializers.Serializer):
    id_utilisateur = serializers.IntegerField()
    motif = serializers.CharField(min_length=1)


class DecisionSerialiseur(serializers.Serializer):
    decision = serializers.ChoiceField(choices=["VALIDE", "REJETE"])
    motif = serializers.CharField(required=False, allow_blank=True, default="")


class PerimetreSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    id_utilisateur = serializers.IntegerField(source="utilisateur_id", read_only=True)
    type_perimetre = serializers.CharField(read_only=True)
    id_cible = serializers.IntegerField(read_only=True)
    date_designation = serializers.DateTimeField(read_only=True)
    moderateur = serializers.SerializerMethodField()

    def get_moderateur(self, obj):
        return {
            "id": obj.utilisateur.id,
            "nom": obj.utilisateur.nom,
            "prenom": obj.utilisateur.prenom,
            "role": obj.utilisateur.role,
        }


class PerimetreCreationSerialiseur(serializers.Serializer):
    id_utilisateur = serializers.IntegerField()
    type_perimetre = serializers.ChoiceField(
        choices=["FILIERE", "DEPARTEMENT", "TRONC_COMMUN"]
    )
    id_cible = serializers.IntegerField()
