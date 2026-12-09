"""Permissions de l'application users — délégation aux classes transverses du
core (hiérarchie de rôles et contrôle du statut du compte, C4)."""

from apps.core.permissions import (  # noqa: F401 — réexport pour lisibilité
    EstAdmin,
    EstAuthentifie,
    EstEnseignant,
    EstEtudiant,
    EstModerateur,
)
