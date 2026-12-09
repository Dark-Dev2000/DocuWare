"""Helpers de réponse uniforme (enveloppe succès du contrat §2.3)."""

from rest_framework.response import Response


def reponse_succes(donnees, statut=200):
    """Construit l'enveloppe {succes, donnees} des réponses non paginées."""
    return Response({"succes": True, "donnees": donnees}, status=statut)


def reponse_pagination(paginateur, data):
    """Construit l'enveloppe paginée à partir du résultat du paginateur DRF."""
    return Response(paginateur.get_paginated_response(data), status=200)
