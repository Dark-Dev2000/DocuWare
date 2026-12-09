"""Validateur de complexité du mot de passe (contrat §2.11).

8 caractères minimum, 72 maximum, au moins une majuscule, une minuscule,
un chiffre et un caractère spécial — violation → 400 VALIDATION_ERREUR
(détail par champ).
"""

import re

from django.conf import settings
from django.core.exceptions import ValidationError


class ValidatorComplexe:
    """Complexité : majuscule + minuscule + chiffre + caractère spécial."""

    def validate(self, mot_de_passe, utilisateur=None):
        erreurs = []
        if len(mot_de_passe) > settings.MOT_DE_PASSE_MAX:
            erreurs.append(
                f"Le mot de passe ne doit pas dépasser {settings.MOT_DE_PASSE_MAX} caractères."
            )
        if not re.search(r"[A-Z]", mot_de_passe):
            erreurs.append("Le mot de passe doit contenir au moins une majuscule.")
        if not re.search(r"[a-z]", mot_de_passe):
            erreurs.append("Le mot de passe doit contenir au moins une minuscule.")
        if not re.search(r"\d", mot_de_passe):
            erreurs.append("Le mot de passe doit contenir au moins un chiffre.")
        if not re.search(r"[^A-Za-z0-9]", mot_de_passe):
            erreurs.append(
                "Le mot de passe doit contenir au moins un caractère spécial."
            )
        if erreurs:
            raise ValidationError(erreurs)

    def get_help_text(self):
        return (
            "8 caractères minimum, au moins une majuscule, une minuscule, "
            "un chiffre et un caractère spécial."
        )
