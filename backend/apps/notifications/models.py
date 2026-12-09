"""Modèle NOTIFICATION (contrat §4.9) — types du contrat, compteur non lus."""

from django.conf import settings
from django.db import models


class Notification(models.Model):
    """Notification in-app — écrite en base pour chaque événement du contrat."""

    class Type(models.TextChoices):
        DEPOT_VALIDE = "DEPOT_VALIDE", "Dépôt validé"
        DEPOT_REJETE = "DEPOT_REJETE", "Dépôt rejeté"
        RELANCE_MODERATEUR = "RELANCE_MODERATEUR", "Relance modérateur"
        NOUVEAU_DOCUMENT = "NOUVEAU_DOCUMENT", "Nouveau document"
        AVERTISSEMENT = "AVERTISSEMENT", "Avertissement"
        ANNONCE = "ANNONCE", "Annonce"
        CONTESTATION = "CONTESTATION", "Contestation"
        COMPTE_SUSPENDU = "COMPTE_SUSPENDU", "Compte suspendu"

    type = models.CharField("type", max_length=20, choices=Type.choices)
    contenu = models.TextField("contenu")
    date_envoi = models.DateTimeField("date d'envoi", auto_now_add=True)
    lu = models.BooleanField("lue", default=False)
    lien = models.CharField("lien (page front)", max_length=200, null=True, blank=True)
    id_destinataire = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,  # les notifications personnelles suivent le compte
        related_name="notifications",
    )

    class Meta:
        verbose_name = "Notification"
        ordering = ["-date_envoi"]
        constraints = [
            models.CheckConstraint(
                check=models.Q(
                    type__in=[
                        "DEPOT_VALIDE",
                        "DEPOT_REJETE",
                        "RELANCE_MODERATEUR",
                        "NOUVEAU_DOCUMENT",
                        "AVERTISSEMENT",
                        "ANNONCE",
                        "CONTESTATION",
                        "COMPTE_SUSPENDU",
                    ]
                ),
                name="chk_notification_type",
            ),
        ]
        indexes = [
            models.Index(fields=["type", "lu"]),
            models.Index(fields=["id_destinataire", "lu"]),
        ]

    def __str__(self):
        return f"{self.type} → {self.id_destinataire_id}"
