"""Modèle SCAN_JOB (contrat §4.16, ajout I4 enrichi A5/B4)."""

from django.conf import settings
from django.db import models

from apps.documents.models import Document


class ScanJob(models.Model):
    """Suivi du job OCR — mis à jour À LA DEMANDE à chaque GET /scan/{id} (B4)."""

    class Statut(models.TextChoices):
        EN_COURS = "EN_COURS", "En cours"
        TERMINE = "TERMINE", "Terminé"
        ECHEC = "ECHEC", "Échec"

    statut = models.CharField(
        "statut", max_length=8, choices=Statut.choices, default=Statut.EN_COURS
    )
    pages_total = models.PositiveIntegerField("pages assemblées dans le PDF")
    texte_extrait = models.TextField("texte extrait", null=True, blank=True)
    suggestions = models.JSONField(
        "suggestions d'indexation (titre_suggere, type_suggere)",
        null=True,
        blank=True,
    )
    id_externe = models.CharField(
        "identifiant du job côté microservice",
        max_length=100,
        null=True,
        blank=True,
        db_index=True,
    )
    message_erreur = models.TextField("erreur", blank=True, default="")
    id_document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="scan_jobs"
    )
    id_utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="scan_jobs"
    )
    date_creation = models.DateTimeField("créé le", auto_now_add=True)
    date_fin = models.DateTimeField("fini le", null=True, blank=True)

    class Meta:
        verbose_name = "Job de scan OCR"
        ordering = ["-date_creation"]
        constraints = [
            models.CheckConstraint(
                check=models.Q(statut__in=["EN_COURS", "TERMINE", "ECHEC"]),
                name="chk_scanjob_statut",
            ),
        ]

    def __str__(self):
        return f"ScanJob #{self.id} ({self.statut})"
