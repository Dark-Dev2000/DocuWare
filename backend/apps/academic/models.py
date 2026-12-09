"""Modèles du référentiel académique (contrat §4.3, §4.4, §4.5)."""

from django.core.exceptions import ValidationError
from django.db import models

from apps.core.choices import Visibilite


class Departement(models.Model):
    """Département — racine du référentiel (ex. GIT, GMSI, QHSEI, GI-SI)."""

    code = models.CharField("code", max_length=20, unique=True)
    nom = models.CharField("nom", max_length=120)

    class Meta:
        verbose_name = "Département"
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} — {self.nom}"


class Filiere(models.Model):
    """Filière rattachée à un département — type_cursus TC1/TC2/INGENIEUR (D3)."""

    class TypeCursus(models.TextChoices):
        TC1 = "TC1", "Tronc commun 1"
        TC2 = "TC2", "Tronc commun 2"
        INGENIEUR = "INGENIEUR", "Cycle ingénieur"

    code = models.CharField("code", max_length=20, unique=True)
    nom = models.CharField("nom", max_length=120)
    type_cursus = models.CharField(
        "type de cursus", max_length=10, choices=TypeCursus.choices
    )
    departement = models.ForeignKey(
        Departement,
        on_delete=models.PROTECT,  # référentiel : un département utilisé est protégé
        related_name="filieres",
    )

    class Meta:
        verbose_name = "Filière"
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} ({self.type_cursus})"

    def clean(self):
        # A7 : une filière TRONC_COMMUN est forcément de type TC1/TC2
        if (
            self.departement_id
            and self.departement.code.lower().startswith("tronc")
            and self.type_cursus == self.TypeCursus.INGENIEUR
        ):
            raise ValidationError(
                "Une filière du département Tronc Commun doit être TC1 ou TC2."
            )


class Promotion(models.Model):
    """Promotion : niveau + année académique au sein d'une filière (ex. 3, 2026-2027)."""

    niveau = models.PositiveSmallIntegerField("niveau")
    annee_academique = models.CharField(
        "année académique", max_length=9
    )  # ex. 2026-2027
    filiere = models.ForeignKey(
        Filiere,
        on_delete=models.PROTECT,  # référentiel historique : pas de suppression en cascade
        related_name="promotions",
    )

    class Meta:
        verbose_name = "Promotion"
        ordering = ["-annee_academique", "niveau"]
        constraints = [
            models.UniqueConstraint(
                fields=["filiere", "niveau", "annee_academique"],
                name="uniq_promotion_filiere_niveau_annee",
            ),
        ]

    def __str__(self):
        return f"{self.filiere.code} N{self.niveau} {self.annee_academique}"


class Module(models.Model):
    """Module d'enseignement — indexation fine d'un dépôt (contrat §4.3)."""

    code = models.CharField("code", max_length=20)
    nom = models.CharField("nom", max_length=120)
    niveau = models.PositiveSmallIntegerField("niveau")
    filiere = models.ForeignKey(
        Filiere,
        on_delete=models.PROTECT,  # référentiel historique
        related_name="modules",
    )

    class Meta:
        verbose_name = "Module"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["filiere", "code"], name="uniq_module_filiere_code"
            ),
        ]

    def __str__(self):
        return f"{self.code} — {self.nom}"


class TypeDocument(models.Model):
    """Type de document (8 types de référence, P4) + visibilité par défaut du formulaire."""

    code = models.CharField("code", max_length=40, unique=True)
    libelle = models.CharField("libellé", max_length=80)
    visibilite_defaut = models.CharField(
        "visibilité par défaut",
        max_length=12,
        choices=Visibilite.choices,
        default=Visibilite.PROMOTION,
    )

    class Meta:
        verbose_name = "Type de document"
        ordering = ["code"]

    def __str__(self):
        return f"{self.code}"


class Extension(models.Model):
    """Extension autorisée + MIME attendu (P2 : pdf, docx, doc, pptx, xlsx, txt, png, jpg, jpeg)."""

    code = models.CharField("code", max_length=10, unique=True)
    mime_type = models.CharField("type MIME", max_length=120)

    class Meta:
        verbose_name = "Extension"
        ordering = ["code"]

    def __str__(self):
        return f".{self.code} ({self.mime_type})"


class RegleTypeExtension(models.Model):
    """Association type de document ↔ extension autorisée (vérifiée à chaque upload RB3)."""

    type_document = models.ForeignKey(
        TypeDocument, on_delete=models.PROTECT, related_name="regles"
    )
    extension = models.ForeignKey(
        Extension, on_delete=models.PROTECT, related_name="regles"
    )

    class Meta:
        verbose_name = "Règle type/extension"
        ordering = ["type_document__code", "extension__code"]
        constraints = [
            models.UniqueConstraint(
                fields=["type_document", "extension"], name="uniq_regle_type_extension"
            ),
        ]

    def __str__(self):
        return f"{self.type_document.code}:{self.extension.code}"
