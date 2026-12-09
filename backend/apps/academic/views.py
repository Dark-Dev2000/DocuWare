"""Vues des référentiels (contrat §3.3) — listes non paginées, tailles bornées."""

from django.db.models import Count, Q
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.academic.models import (
    Departement,
    Extension,
    Filiere,
    Module,
    Promotion,
    RegleTypeExtension,
    TypeDocument,
)
from apps.academic.serializers import (
    DepartementSerialiseur,
    ExtensionSerialiseur,
    FiliereSerialiseur,
    ModuleSerialiseur,
    PromotionSerialiseur,
    RegleTypeExtensionSerialiseur,
    TypeDocumentSerialiseur,
)
from apps.core.exceptions import ErreurMetier
from apps.core.permissions import EstAuthentifie
from apps.core.reponses import reponse_succes


def _entier_param(requete, nom):
    """Lit un paramètre entier — 400 VALIDATION_ERREUR si invalide."""
    valeur = requete.query_params.get(nom)
    if valeur is None:
        return None
    if not valeur.isdigit():
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            erreurs={nom: ["Entier attendu."]},
        )
    return int(valeur)


class VueDepartements(APIView):
    """GET /departements — PUBLIC (A1 : alimente le formulaire d'inscription),
    avec compteurs de documents validés par département."""

    permission_classes = [AllowAny]

    def get(self, request):
        queryset = Departement.objects.annotate(
            nb_documents=Count(
                "documents", filter=Q(documents__statut="VALIDE"), distinct=True
            )
        )
        return reponse_succes(DepartementSerialiseur(queryset, many=True).data)


class VueFilieres(APIView):
    """GET /filieres?id_departement= — PUBLIC (A1)."""

    permission_classes = [AllowAny]

    def get(self, request):
        queryset = Filiere.objects.all()
        id_departement = _entier_param(request, "id_departement")
        if id_departement is not None:
            queryset = queryset.filter(departement_id=id_departement)
        return reponse_succes(FiliereSerialiseur(queryset, many=True).data)


class VuePromotions(APIView):
    """GET /promotions?id_filiere= — PUBLIC (A1)."""

    permission_classes = [AllowAny]

    def get(self, request):
        queryset = Promotion.objects.all()
        id_filiere = _entier_param(request, "id_filiere")
        if id_filiere is not None:
            queryset = queryset.filter(filiere_id=id_filiere)
        return reponse_succes(PromotionSerialiseur(queryset, many=True).data)


class VueModules(APIView):
    """GET /modules?id_filiere= — Authentifié."""

    permission_classes = [EstAuthentifie]

    def get(self, request):
        queryset = Module.objects.all()
        id_filiere = _entier_param(request, "id_filiere")
        if id_filiere is not None:
            queryset = queryset.filter(filiere_id=id_filiere)
        return reponse_succes(ModuleSerialiseur(queryset, many=True).data)


class VueReferentiels(APIView):
    """GET /referentiels — Authentifié : types (visibilite_defaut), extensions,
    règles type/extension, années académiques (formulaire d'indexation)."""

    permission_classes = [EstAuthentifie]

    def get(self, request):
        annees_promotions = (
            Promotion.objects.order_by("-annee_academique")
            .values_list("annee_academique", flat=True)
            .distinct()
        )
        return reponse_succes(
            {
                "types_documents": TypeDocumentSerialiseur(
                    TypeDocument.objects.order_by("code"), many=True
                ).data,
                "extensions": ExtensionSerialiseur(
                    Extension.objects.order_by("code"), many=True
                ).data,
                "regles_type_extension": RegleTypeExtensionSerialiseur(
                    RegleTypeExtension.objects.all(), many=True
                ).data,
                "annees_academiques": list(annees_promotions),
            }
        )
