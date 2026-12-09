"""Modèle JOURNAL_ACTIVITE (contrat §4.14) — RB14 : trace de tout événement métier."""

from django.conf import settings
from django.db import models


class JournalActivite(models.Model):
    """Journal d'activité — écrit via services.journaliser(), jamais supprimé par l'API."""

    action = models.CharField("action", max_length=64, db_index=True)
    cible_type = models.CharField("type de cible", max_length=64, blank=True)
    cible_id = models.BigIntegerField("identifiant de cible", null=True, blank=True)
    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # l'historique survit à la suppression du compte
        null=True,
        blank=True,
        related_name="journal",
    )
    date_action = models.DateTimeField("date de l'action", auto_now_add=True)
    details = models.TextField("détails", blank=True)

    class Meta:
        verbose_name = "Entrée de journal"
        verbose_name_plural = "Journal d'activité"
        ordering = ["-date_action"]
        indexes = [models.Index(fields=["action", "-date_action"])]

    def __str__(self):
        return f"{self.action} ({self.cible_type}#{self.cible_id})"
