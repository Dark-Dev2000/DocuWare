"""Vues Annonces (§3.8) : liste des annonces visibles, publication, suppression."""

from rest_framework.views import APIView

from apps.announcements.models import Annonce
from apps.announcements.serializers import (
    AnnonceCreationSerialiseur,
    AnnonceSerialiseur,
)
from apps.announcements.services import (
    annonces_visibles,
    creer_annonce,
    supprimer_annonce,
)
from apps.core.exceptions import ErreurMetier
from apps.core.pagination import EnveloppePagination
from apps.core.permissions import EstAuthentifie
from apps.core.reponses import reponse_succes


class VueAnnoncesListe(APIView):
    """GET /annonces — Authentifié : publiques + ciblées sur l'utilisateur (A6)."""

    permission_classes = [EstAuthentifie]

    def get(self, request):
        queryset = annonces_visibles(request.user)
        tri = request.query_params.get("tri", "recent")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent, ancien."]},
            )
        queryset = queryset.order_by(
            "-date_publication" if tri == "recent" else "date_publication"
        )
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            AnnonceSerialiseur(page, many=True).data
        )

    def post(self, request):
        """POST /annonces — Modérateur / Enseignant / Admin (RB10)."""
        serialiseur = AnnonceCreationSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        annonce = creer_annonce(request.user, serialiseur.validated_data)
        return reponse_succes(AnnonceSerialiseur(annonce).data, statut=201)


class VueAnnonceDetail(APIView):
    """DELETE /annonces/{id} — Admin (toutes) ou auteur (les siennes)."""

    permission_classes = [EstAuthentifie]

    def delete(self, request, id_annonce):
        annonce = Annonce.objects.filter(id=id_annonce).first()
        if annonce is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        supprimer_annonce(annonce, request.user)
        return reponse_succes({"message": "Annonce supprimée."})
