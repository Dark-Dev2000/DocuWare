"""Modèles COMMENTAIRE et REQUETE_MODERATEUR (contrat §4.11, §4.13)."""

from django.conf import settings
from django.db import models

from apps.documents.models import Document


class Commentaire(models.Model):
    """Commentaire modéré AVANT affichage (RB9) — seuls les VALIDE sont servis."""

    class StatutModeration(models.TextChoices):
        EN_ATTENTE = "EN_ATTENTE", "En attente"
        VALIDE = "VALIDE", "Validé"
        REJETE = "REJETE", "Rejeté"

    contenu = models.TextField("contenu (2000 max)", max_length=2000)
    date_depot = models.DateTimeField("déposé le", auto_now_add=True)
    statut_moderation = models.CharField(
        "statut de modération",
        max_length=10,
        choices=StatutModeration.choices,
        default=StatutModeration.EN_ATTENTE,
    )
    id_document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="commentaires"
    )
    id_auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # les commentaires personnels suivent le compte
        related_name="commentaires",
    )

    class Meta:
        verbose_name = "Commentaire"
        ordering = ["-date_depot"]
        constraints = [
            models.CheckConstraint(
                check=models.Q(
                    statut_moderation__in=["EN_ATTENTE", "VALIDE", "REJETE"]
                ),
                name="chk_commentaire_statut",
            ),
        ]

    def __str__(self):
        return f"Commentaire #{self.id} ({self.statut_moderation})"


class RequeteModerateur(models.Model):
    """Requête vers l'admin (RB12/I2) : suppression document/compte ou
    contestation de rejet par l'auteur (fenêtre 48 h)."""

    class Type(models.TextChoices):
        SUPPRESSION_DOCUMENT = "SUPPRESSION_DOCUMENT", "Suppression de document"
        SUPPRESSION_COMPTE = "SUPPRESSION_COMPTE", "Suppression de compte"
        CONTESTATION_REJET = "CONTESTATION_REJET", "Contestation de rejet"

    class Statut(models.TextChoices):
        EN_ATTENTE = "EN_ATTENTE", "En attente"
        TRAITEE = "TRAITEE", "Traitéée"
        REJETEE = "REJETEE", "Rejetée"

    type = models.CharField("type", max_length=20, choices=Type.choices)
    motif = models.TextField("motif")
    statut = models.CharField(
        "statut", max_length=10, choices=Statut.choices, default=Statut.EN_ATTENTE
    )
    decision_admin = models.CharField(
        "décision admin",
        max_length=7,
        choices=[("VALIDE", "Validé"), ("REJETE", "Rejeté")],
        null=True,
        blank=True,
    )
    commentaire_admin = models.TextField("commentaire admin", blank=True, default="")
    date_creation = models.DateTimeField("créée le", auto_now_add=True)
    id_moderateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # émetteur (null pour une contestation d'auteur)
        null=True,
        blank=True,
        related_name="requetes_emises",
    )
    id_document = models.ForeignKey(
        Document,
        on_delete=models.SET_NULL,  # le document peut être supprimé par la décision
        null=True,
        blank=True,
        related_name="requetes",
    )
    id_utilisateur_cible = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="requetes_subies",
    )

    class Meta:
        verbose_name = "Requête de modérateur"
        ordering = ["-date_creation"]
        constraints = [
            models.CheckConstraint(
                check=models.Q(
                    type__in=[
                        "SUPPRESSION_DOCUMENT",
                        "SUPPRESSION_COMPTE",
                        "CONTESTATION_REJET",
                    ]
                ),
                name="chk_requete_type",
            ),
            models.CheckConstraint(
                check=models.Q(statut__in=["EN_ATTENTE", "TRAITEE", "REJETEE"]),
                name="chk_requete_statut",
            ),
        ]
        indexes = [models.Index(fields=["statut", "date_creation"])]

    def __str__(self):
        return f"{self.type} ({self.statut})"
