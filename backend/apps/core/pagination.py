"""Pagination du contrat : page / taille_page (défaut 20, max 100) + bloc meta."""

from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from apps.core.erreurs import ErreurMetier


class EnveloppePagination(PageNumberPagination):
    """Toutes les listes paginées renvoient {succes, donnees, meta.pagination}."""

    page_size = 20
    page_query_param = "page"
    page_size_query_param = "taille_page"
    max_page_size = 100

    def get_page_size(self, request):
        """taille_page : défaut 20, max 100 — toute autre valeur → 400 (§2.5)."""
        brut = request.query_params.get(self.page_size_query_param)
        if brut is None:
            return self.page_size
        if not brut.isdigit() or not (1 <= int(brut) <= self.max_page_size):
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                message="La taille de page demandée est invalide (maximum 100).",
                erreurs={"taille_page": ["Valeur entre 1 et 100 attendue."]},
            )
        return int(brut)

    def get_paginated_response(self, data):
        taille_page = self.get_page_size(self.request)
        return Response(
            {
                "succes": True,
                "donnees": data,
                "meta": {
                    "pagination": {
                        "page": self.page.number,
                        "pages": self.page.paginator.num_pages,
                        "total": self.page.paginator.count,
                        "taille_page": taille_page,
                    }
                },
            },
            status=200,
        )
