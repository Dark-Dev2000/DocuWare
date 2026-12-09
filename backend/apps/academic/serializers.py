"""Sérialiseurs du référentiel académique (contrat §3.3)."""

from rest_framework import serializers

from apps.academic.models import (
    Departement,
    Extension,
    Filiere,
    Module,
    Promotion,
    RegleTypeExtension,
    TypeDocument,
)


class DepartementSerialiseur(serializers.ModelSerializer):
    nb_documents = serializers.IntegerField(read_only=True)

    class Meta:
        model = Departement
        fields = ["id", "code", "nom", "nb_documents"]


class FiliereSerialiseur(serializers.ModelSerializer):
    id_departement = serializers.IntegerField(source="departement_id", read_only=True)

    class Meta:
        model = Filiere
        fields = ["id", "code", "nom", "type_cursus", "id_departement"]


class PromotionSerialiseur(serializers.ModelSerializer):
    id_filiere = serializers.IntegerField(source="filiere_id", read_only=True)

    class Meta:
        model = Promotion
        fields = ["id", "niveau", "annee_academique", "id_filiere"]


class ModuleSerialiseur(serializers.ModelSerializer):
    id_filiere = serializers.IntegerField(source="filiere_id", read_only=True)

    class Meta:
        model = Module
        fields = ["id", "code", "nom", "niveau", "id_filiere"]


class TypeDocumentSerialiseur(serializers.ModelSerializer):
    class Meta:
        model = TypeDocument
        fields = ["id", "code", "libelle", "visibilite_defaut"]


class ExtensionSerialiseur(serializers.ModelSerializer):
    class Meta:
        model = Extension
        fields = ["id", "code", "mime_type"]


class RegleTypeExtensionSerialiseur(serializers.ModelSerializer):
    id_type_document = serializers.IntegerField(
        source="type_document_id", read_only=True
    )
    id_extension = serializers.IntegerField(source="extension_id", read_only=True)

    class Meta:
        model = RegleTypeExtension
        fields = ["id_type_document", "id_extension"]
