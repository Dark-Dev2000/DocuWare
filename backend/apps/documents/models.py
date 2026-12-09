"""Modèles DOCUMENT, VERSION_DOCUMENT, VALIDATION, DOCUMENT_ACCES (contrat §4.6,
§4.7, §4.8, §4.17). Un fichier = une VERSION ; jamais de binaire en base."""

from django.conf import settings
from django.db import models

from apps.academic.models import Departement, Module, Promotion, TypeDocument
from apps.core.choices import OrigineDocument, StatutDocument, Visibilite


class Document(models.Model):
    """Fiche document — la visibilité et le statut suivent le circuit (RB4/RB5)."""

    titre = models.CharField("titre", max_length=150)
    description = models.TextField("description", blank=True, default="")
    statut = models.CharField(
        "statut",
        max_length=10,
        choices=StatutDocument.choices,
        default=StatutDocument.EN_ATTENTE,
    )
    visibilite = models.CharField(
        "visibilité",
        max_length=12,
        choices=Visibilite.choices,
        default=Visibilite.PROMOTION,
    )
    origine = models.CharField(
        "origine",
        max_length=8,
        choices=OrigineDocument.choices,
        default=OrigineDocument.IMPORT,
    )
    annee_academique = models.CharField("année académique", max_length=9)
    id_type = models.ForeignKey(
        TypeDocument,
        on_delete=models.PROTECT,
        related_name="documents",
        null=True,
        blank=True,  # nullable pour l'origine SCAN (A5 : type suggéré par l'OCR puis complété)
    )
    id_promotion = models.ForeignKey(
        Promotion,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="documents",
    )
    id_module = models.ForeignKey(
        Module,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="documents",
    )
    id_departement = models.ForeignKey(
        Departement,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="documents",
    )
    id_auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # anonymisé à la suppression du compte (D7/RB13)
        null=True,
        blank=True,
        related_name="documents",
    )
    id_version_courante = models.ForeignKey(
        "VersionDocument",
        on_delete=models.SET_NULL,  # les versions sont CASCADE côté document
        null=True,
        blank=True,
        related_name="courante_de",
    )
    date_expiration_rejet = models.DateTimeField(
        "fenêtre 48 h du rejet (I1)", null=True, blank=True
    )
    nombre_rejets_consecutifs = models.PositiveSmallIntegerField(
        "rejets consécutifs (D6) — remis à 0 à chaque validation (A4)", default=0
    )
    date_creation = models.DateTimeField("créé le", auto_now_add=True)
    date_mise_a_jour = models.DateTimeField("mis à jour le", auto_now=True)

    class Meta:
        verbose_name = "Document"
        ordering = ["-date_creation"]
        indexes = [
            models.Index(fields=["visibilite", "statut"]),
            models.Index(fields=["statut", "date_creation"]),
        ]
        constraints = [
            models.CheckConstraint(
                check=models.Q(
                    statut__in=["EN_ATTENTE", "VALIDE", "REJETE", "ARCHIVE"]
                ),
                name="chk_document_statut",
            ),
            models.CheckConstraint(
                check=models.Q(
                    visibilite__in=[
                        "PUBLIC",
                        "FILIERE",
                        "PROMOTION",
                        "DEPARTEMENT",
                        "RESTREINT",
                    ]
                ),
                name="chk_document_visibilite",
            ),
            models.CheckConstraint(
                check=models.Q(origine__in=["IMPORT", "CREATION", "SCAN"]),
                name="chk_document_origine",
            ),
        ]

    def __str__(self):
        return f"[{self.statut}] {self.titre}"


class VersionDocument(models.Model):
    """Une version = un fichier dans le stockage privé (chemin généré, hash SHA-256)."""

    numero_version = models.PositiveIntegerField("numéro de version")
    chemin_fichier = models.CharField("clé de stockage (interne)", max_length=255)
    hash_sha256 = models.CharField("empreinte SHA-256", max_length=64, db_index=True)
    taille_octets = models.PositiveBigIntegerField("taille en octets")
    commentaire = models.TextField("commentaire de version", blank=True, default="")
    date_depot = models.DateTimeField("déposée le", auto_now_add=True)
    statut = models.CharField(
        "statut",
        max_length=10,
        choices=StatutDocument.choices,
        default=StatutDocument.EN_ATTENTE,
    )
    id_document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="versions"
    )
    id_auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # anonymisé à la suppression du compte (D7)
        null=True,
        blank=True,
        related_name="versions_deposees",
    )
    date_expiration_rejet = models.DateTimeField(
        "fenêtre 48 h propre à la version (A4)", null=True, blank=True
    )

    class Meta:
        verbose_name = "Version de document"
        ordering = ["numero_version"]
        constraints = [
            models.UniqueConstraint(
                fields=["id_document", "numero_version"],
                name="uniq_version_document_numero",
            ),
            # Détection de doublons par auteur (§5.4) — la purge n'applique qu'aux
            # versions avec auteur (NULL ne crée jamais de collision).
            models.UniqueConstraint(
                fields=["id_auteur", "hash_sha256"], name="uniq_version_auteur_hash"
            ),
            models.CheckConstraint(
                check=models.Q(
                    statut__in=["EN_ATTENTE", "VALIDE", "REJETE", "ARCHIVE"]
                ),
                name="chk_version_statut",
            ),
        ]
        indexes = [models.Index(fields=["statut", "date_depot"])]

    def __str__(self):
        return f"v{self.numero_version} de {self.id_document_id}"


class Validation(models.Model):
    """Décision de modération sur une version — historique complet (§4.8)."""

    class Decision(models.TextChoices):
        VALIDE = "VALIDE", "Validé"
        REJETE = "REJETE", "Rejeté"

    decision = models.CharField("décision", max_length=7, choices=Decision.choices)
    motif = models.TextField("motif (recommandé pour un rejet)", blank=True, default="")
    date_decision = models.DateTimeField("décidé le", auto_now_add=True)
    id_version = models.ForeignKey(
        VersionDocument, on_delete=models.CASCADE, related_name="validations"
    )
    id_moderateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # l'historique des décisions est conservé
        null=True,
        blank=True,
        related_name="validations_rendues",
    )

    class Meta:
        verbose_name = "Validation"
        ordering = ["-date_decision"]
        constraints = [
            models.CheckConstraint(
                check=models.Q(decision__in=["VALIDE", "REJETE"]),
                name="chk_validation_decision",
            ),
        ]

    def __str__(self):
        return f"{self.decision} → version #{self.id_version_id}"


class DocumentAcces(models.Model):
    """Destinataires nommés d'un document RESTREINT (A2, v1.1.0)."""

    id_document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="acces_restreints"
    )
    id_utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="acces_restreints",
    )
    date_octroi = models.DateTimeField("accordé le", auto_now_add=True)

    class Meta:
        verbose_name = "Accès restreint"
        constraints = [
            models.UniqueConstraint(
                fields=["id_document", "id_utilisateur"], name="uniq_acces_restreint"
            ),
        ]

    def __str__(self):
        return f"#{self.id_document_id} → {self.id_utilisateur_id}"
