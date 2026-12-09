"""Sérialiseur SCAN_JOB (contrat §3.6, §4.16)."""

from rest_framework import serializers

from apps.scan.models import ScanJob


class ScanJobSerialiseur(serializers.ModelSerializer):
    id_document = serializers.IntegerField(source="id_document_id", read_only=True)

    class Meta:
        model = ScanJob
        fields = [
            "id",
            "statut",
            "date_creation",
            "date_fin",
            "pages_total",
            "texte_extrait",
            "suggestions",
            "id_document",
        ]


class ScanCreationSerialiseur(serializers.Serializer):
    """Métadonnées partielles du scan (titre/type optionnels — A5, l'OCR suggère)."""

    titre = serializers.CharField(max_length=150, required=False, allow_blank=True)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    id_type = serializers.IntegerField(required=False, allow_null=True)
    id_promotion = serializers.IntegerField(required=False, allow_null=True)
    id_module = serializers.IntegerField(required=False, allow_null=True)
    id_departement = serializers.IntegerField(required=False, allow_null=True)
    visibilite = serializers.ChoiceField(
        choices=["PUBLIC", "FILIERE", "PROMOTION", "DEPARTEMENT", "RESTREINT"]
    )
    annee_academique = serializers.RegexField(r"^\d{4}-\d{4}$")

    def validate_id_type(self, valeur):
        if valeur in (None, ""):
            return None
        from apps.academic.models import TypeDocument

        type_document = TypeDocument.objects.filter(id=valeur).first()
        if type_document is None:
            raise serializers.ValidationError("Type de document introuvable.")
        return type_document

    def validate_id_promotion(self, valeur):
        if valeur in (None, ""):
            return None
        from apps.academic.models import Promotion

        promotion = Promotion.objects.filter(id=valeur).first()
        if promotion is None:
            raise serializers.ValidationError("Promotion introuvable.")
        return promotion

    def validate_id_module(self, valeur):
        if valeur in (None, ""):
            return None
        from apps.academic.models import Module

        module = Module.objects.filter(id=valeur).first()
        if module is None:
            raise serializers.ValidationError("Module introuvable.")
        return module

    def validate_id_departement(self, valeur):
        if valeur in (None, ""):
            return None
        from apps.academic.models import Departement

        departement = Departement.objects.filter(id=valeur).first()
        if departement is None:
            raise serializers.ValidationError("Département introuvable.")
        return departement
