"""Permissions : contrôle du statut du compte (C4) et classes par rôle (RB2).

- EstAuthentifie : classe de permission par défaut — refuse les comptes
  suspendus à CHAQUE requête (403 COMPTE_SUSPENDU), même avec un access
  token encore valide.
- EstEnseignant / EstModerateur / EstAdmin : hiérarchie de rôles.
- EstEtudiant : tout compte actif authentifié (les endpoints « Étudiant+ »).
"""

from rest_framework.permissions import BasePermission, IsAuthenticated

from apps.core.erreurs import ErreurMetier


class EstAuthentifie(BasePermission):
    """Compte connecté et non suspendu — contrôle à chaque requête (C4)."""

    def has_permission(self, request, view):
        if not IsAuthenticated().has_permission(request, view):
            return False
        if request.user.statut_compte == "SUSPENDU":
            raise ErreurMetier(
                "COMPTE_SUSPENDU", statut=403, message="Ce compte est suspendu."
            )
        return True


class EstEtudiant(EstAuthentifie):
    """Tout rôle authentifié (étudiant, enseignant, modérateur, admin)."""

    def has_permission(self, request, view):
        return super().has_permission(request, view)


class EstEnseignant(EstAuthentifie):
    """Rôles ENSEIGNANT, MODERATEUR ou ADMINISTRATEUR."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.user.role not in {"ENSEIGNANT", "MODERATEUR", "ADMINISTRATEUR"}:
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Vous n'avez pas les droits requis pour cette action.",
            )
        return True


class EstModerateur(EstAuthentifie):
    """Rôles MODERATEUR ou ADMINISTRATEUR."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.user.role not in {"MODERATEUR", "ADMINISTRATEUR"}:
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Vous n'avez pas les droits requis pour cette action.",
            )
        return True


class EstAdmin(EstAuthentifie):
    """Rôle ADMINISTRATEUR uniquement."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.user.role != "ADMINISTRATEUR":
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Vous n'avez pas les droits requis pour cette action.",
            )
        return True
