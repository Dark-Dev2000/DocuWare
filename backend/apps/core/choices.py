"""Énumérations partagées par plusieurs applications (contrat §4)."""

from django.db.models import TextChoices


class Visibilite(TextChoices):
    """Visibilités d'un document (D7) — PUBLIC, FILIERE, PROMOTION,
    DEPARTEMENT, RESTREINT."""

    PUBLIC = "PUBLIC", "Public"
    FILIERE = "FILIERE", "Filière"
    PROMOTION = "PROMOTION", "Promotion"
    DEPARTEMENT = "DEPARTEMENT", "Département"
    RESTREINT = "RESTREINT", "Restreint"


class StatutDocument(TextChoices):
    """Statut d'un document ou d'une version (EN_ATTENTE → VALIDE/REJETE → ARCHIVE)."""

    EN_ATTENTE = "EN_ATTENTE", "En attente"
    VALIDE = "VALIDE", "Validé"
    REJETE = "REJETE", "Rejeté"
    ARCHIVE = "ARCHIVE", "Archivé"


class OrigineDocument(TextChoices):
    """Origine d'un document — CREATION réservée v2 (D7, aucun endpoint MVP ne la produit)."""

    IMPORT = "IMPORT", "Import"
    CREATION = "CREATION", "Création"
    SCAN = "SCAN", "Scan"
