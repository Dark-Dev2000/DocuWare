"""Modèle ANNONCE (contrat §4.10) — cibles A6 : PUBLIC/PROMOTION/FILIERE/DEPARTEMENT."""

from django.conf import settings
from django.db import models


class Annonce(models.Model):
    """Diffusion ciblée + notifications du groupe (in-app + email)."""

    class TypeCible(models.TextChoices):
        PUBLIC = "PUBLIC", "Public (tous)"
        PROMOTION = "PROMOTION", "Promotion"
        FILIERE = "FILIERE", "Filière"
        DEPARTEMENT = "DEPARTEMENT", "Département"

    titre = models.CharField("titre", max_length=150)
    contenu = models.TextField("contenu")
    date_publication = models.DateTimeField("date de publication", auto_now_add=True)
    auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,  # l'annonce survit à la suppression du compte
        null=True,
        blank=True,
        related_name="annonces",
    )
    type_cible = models.CharField(
        "type de cible", max_length=12, choices=TypeCible.choices
    )
    id_cible = models.PositiveBigIntegerField(
        "identifiant de la cible", null=True, blank=True
    )

    class Meta:
        verbose_name = "Annonce"
        ordering = ["-date_publication"]
        constraints = [
            models.CheckConstraint(
                check=models.Q(
                    type_cible__in=["PUBLIC", "PROMOTION", "FILIERE", "DEPARTEMENT"]
                ),
                name="chk_annonce_type_cible",
            ),
        ]

    def __str__(self):
        return f"{self.titre} ({self.type_cible}#{self.id_cible})"
