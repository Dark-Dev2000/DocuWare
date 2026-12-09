"""Vues transverses : santé (ops), journal (admin), endpoints réservés v2 (501),
et route d'infrastructure /media-prive/ (développement uniquement)."""

from django.conf import settings
from django.db import connection
from django.http import FileResponse
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.core.exceptions import ErreurMetier
from apps.core.models import JournalActivite
from apps.core.permissions import EstAdmin
from apps.core.reponses import reponse_succes
from apps.core.serializers import JournalSerialiseur
from apps.core.services import maintenant
from apps.core.stockage import (
    obtenir_stockage,
    verifier_jeton_fichier,
    verifier_stockage,
)

VERSION_API = "1.1.0"


class VueSante(APIView):
    """GET /sante — vérifie l'API, la base et le stockage (checks de déploiement)."""

    permission_classes = [AllowAny]

    def get(self, request):
        base_ok = "erreur"
        try:
            with connection.cursor() as curseur:
                curseur.execute("SELECT 1")
            base_ok = "ok"
        except Exception:
            base_ok = "erreur"
        stockage_ok = "ok" if verifier_stockage() else "erreur"
        return reponse_succes(
            {
                "api": "ok",
                "base_de_donnees": base_ok,
                "stockage": stockage_ok,
                "version_api": VERSION_API,
                "horodatage": maintenant().isoformat().replace("+00:00", "Z"),
            }
        )


class VueJournal(generics.ListAPIView):
    """GET /journal — Admin uniquement (RB14). Filtres action, id_utilisateur,
    date_debut, date_fin ; tri recent (défaut) / ancien."""

    permission_classes = [EstAdmin]
    serializer_class = JournalSerialiseur
    pagination_class = None  # gestion manuelle pour respecter le tri du contrat

    def get_queryset(self):
        requete = self.request
        queryset = JournalActivite.objects.all()
        action = requete.query_params.get("action")
        if action:
            queryset = queryset.filter(action=action)
        id_utilisateur = requete.query_params.get("id_utilisateur")
        if id_utilisateur:
            if not str(id_utilisateur).isdigit():
                raise ErreurMetier(
                    "VALIDATION_ERREUR",
                    statut=400,
                    erreurs={"id_utilisateur": ["Entier attendu."]},
                )
            queryset = queryset.filter(utilisateur_id=int(id_utilisateur))
        for param, champ in (
            ("date_debut", "date_action__gte"),
            ("date_fin", "date_action__lte"),
        ):
            valeur = requete.query_params.get(param)
            if valeur:
                from django.utils.dateparse import parse_datetime

                dt = parse_datetime(valeur)
                if dt is None:
                    raise ErreurMetier(
                        "VALIDATION_ERREUR",
                        statut=400,
                        erreurs={param: ["Date ISO 8601 attendue."]},
                    )
                queryset = queryset.filter(**{champ: dt})
        tri = requete.query_params.get("tri", "recent")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent, ancien."]},
            )
        return queryset.order_by("-date_action" if tri == "recent" else "date_action")

    def get(self, request, *args, **kwargs):
        from apps.core.pagination import EnveloppePagination

        queryset = self.get_queryset()
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        donnees = JournalSerialiseur(page, many=True).data
        return paginateur.get_paginated_response(donnees)


class VueAssistantIA(APIView):
    """GET /api/v2/ia/assistant — réservé v2 (D1/D14) : 501 NOT_IMPLEMENTED."""

    permission_classes = [AllowAny]

    def get(self, request):
        raise ErreurMetier(
            "NOT_IMPLEMENTED",
            statut=501,
            message=(
                "L'assistant IA est prévu pour la version 2 de DocuWare "
                "et n'est pas disponible en MVP."
            ),
        )


class VueWebhookTelegram(APIView):
    """POST /api/v2/telegram/webhook — réservé v2 (D1/D14) : 501 NOT_IMPLEMENTED."""

    permission_classes = [AllowAny]

    def post(self, request):
        raise ErreurMetier(
            "NOT_IMPLEMENTED",
            statut=501,
            message=(
                "Le bot Telegram est prévu pour la version 2 de DocuWare "
                "et n'est pas disponible en MVP."
            ),
        )


class VueMediaPrive(APIView):
    """Route d'INFRASTRUCTURE (développement uniquement) : flux du fichier
    privé protégé par un jeton signé de 5 minutes. En production, les URL
    signées du stockage objet remplacent cette route (404 si STOCKAGE_MODE != local)."""

    permission_classes = [AllowAny]  # la protection est le jeton signé

    def get(self, request, chemin: str):
        if settings.STOCKAGE_MODE != "local":
            raise ErreurMetier("INTROUVABLE", statut=404)
        jeton = request.query_params.get("jeton", "")
        chemin_verifie, inline = verifier_jeton_fichier(jeton)
        if chemin_verifie != chemin:
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Jeton d'accès au fichier invalide.",
            )
        stockage = obtenir_stockage()
        try:
            fichier = stockage.storage.open(chemin, "rb")
        except FileNotFoundError:
            raise ErreurMetier("INTROUVABLE", statut=404)
        reponse = FileResponse(fichier)
        disposition = "inline" if inline else "attachment"
        reponse["Content-Disposition"] = (
            f"{disposition}; filename=\"{chemin.rsplit('/', 1)[-1]}\""
        )
        return reponse
