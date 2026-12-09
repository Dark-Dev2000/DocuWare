"""Sérialiseurs DOCUMENT / VERSION (contrat §3.4, §4.6, §4.7).

Le chemin de stockage interne n'est JAMAIS exposé (chemin_fichier — §4.7)."""

from rest_framework import serializers

from apps.core.choices import Visibilite
from apps.documents.models import Document, VersionDocument


class TypeCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    code = serializers.CharField(read_only=True)
    libelle = serializers.CharField(read_only=True)


class AuteurCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    nom = serializers.CharField(read_only=True)
    prenom = serializers.CharField(read_only=True)


class PromotionCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    niveau = serializers.IntegerField(read_only=True)
    annee_academique = serializers.CharField(read_only=True)


class ModuleCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    code = serializers.CharField(read_only=True)
    nom = serializers.CharField(read_only=True)


class DepartementCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    code = serializers.CharField(read_only=True)
    nom = serializers.CharField(read_only=True)


class VersionCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    numero_version = serializers.IntegerField(read_only=True)
    taille_octets = serializers.IntegerField(read_only=True)


class DocumentListeSerialiseur(serializers.ModelSerializer):
    type = TypeCourteSerialiseur(source="id_type", read_only=True)
    auteur = AuteurCourteSerialiseur(source="id_auteur", read_only=True)
    promotion = PromotionCourteSerialiseur(source="id_promotion", read_only=True)
    module = ModuleCourteSerialiseur(source="id_module", read_only=True)
    departement = DepartementCourteSerialiseur(source="id_departement", read_only=True)
    version_courante = VersionCourteSerialiseur(
        source="id_version_courante", read_only=True
    )

    class Meta:
        model = Document
        fields = [
            "id",
            "titre",
            "statut",
            "visibilite",
            "origine",
            "annee_academique",
            "type",
            "auteur",
            "promotion",
            "module",
            "departement",
            "version_courante",
            "date_expiration_rejet",
            "date_creation",
        ]


class DocumentDetailSerialiseur(DocumentListeSerialiseur):
    """Fiche complète : métadonnées, version courante, historique de statuts."""

    description = serializers.CharField(read_only=True)
    nombre_rejets_consecutifs = serializers.IntegerField(read_only=True)
    destinataires = serializers.SerializerMethodField()
    nb_versions = serializers.SerializerMethodField()

    class Meta(DocumentListeSerialiseur.Meta):
        fields = DocumentListeSerialiseur.Meta.fields + [
            "description",
            "nombre_rejets_consecutifs",
            "destinataires",
            "nb_versions",
            "date_mise_a_jour",
        ]

    def get_destinataires(self, obj):
        if obj.visibilite != Visibilite.RESTREINT:
            return []
        return list(obj.acces_restreints.values_list("id_utilisateur_id", flat=True))

    def get_nb_versions(self, obj):
        return obj.versions.count()


class VersionSerialiseur(serializers.ModelSerializer):
    """Historique des versions — le chemin de stockage n'est jamais exposé."""

    id_document = serializers.IntegerField(source="id_document_id", read_only=True)
    auteur = AuteurCourteSerialiseur(source="id_auteur", read_only=True)

    class Meta:
        model = VersionDocument
        fields = [
            "id",
            "numero_version",
            "hash_sha256",
            "taille_octets",
            "commentaire",
            "date_depot",
            "statut",
            "id_document",
            "auteur",
            "date_expiration_rejet",
        ]


class VersionDetailSerialiseur(VersionSerialiseur):
    titre_document = serializers.CharField(source="id_document.titre", read_only=True)

    class Meta(VersionSerialiseur.Meta):
        fields = VersionSerialiseur.Meta.fields + ["titre_document"]
