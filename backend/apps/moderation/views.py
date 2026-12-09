"""Vues Modération (§3.5, §3.9)."""

from rest_framework.views import APIView

from apps.core.exceptions import ErreurMetier
from apps.core.pagination import EnveloppePagination
from apps.core.permissions import EstAdmin, EstAuthentifie, EstModerateur
from apps.core.reponses import reponse_succes
from apps.moderation import services
from apps.moderation.models import Commentaire, RequeteModerateur
from apps.moderation.serializers import (
    AvertissementCreationSerialiseur,
    BannetteSerialiseur,
    CommentaireSerialiseur,
    DecisionSerialiseur,
    PerimetreCreationSerialiseur,
    PerimetreSerialiseur,
    RequeteCreationSerialiseur,
    RequeteDecisionSerialiseur,
    RequeteSerialiseur,
)
from apps.users.models import Utilisateur
from apps.users.serializers import AvertissementSerialiseur


class VueBannette(APIView):
    """GET /validation/bannette — versions EN_ATTENTE du périmètre (tri ancien
    par défaut), filtre statut pour les onglets."""

    permission_classes = [EstModerateur]

    def get(self, request):
        statut = request.query_params.get("statut")
        if statut and statut not in {"EN_ATTENTE", "VALIDE", "REJETE"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={
                    "statut": ["Valeurs autorisées : EN_ATTENTE, VALIDE, REJETE."]
                },
            )
        tri = request.query_params.get("tri", "ancien")
        if tri not in {"ancien", "recent"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : ancien, recent."]},
            )
        queryset = services.bannette_versions(request.user, statut=statut)
        queryset = queryset.order_by("date_depot" if tri == "ancien" else "-date_depot")
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            BannetteSerialiseur(page, many=True).data
        )


class VueDecisionVersion(APIView):
    """POST /versions/{id}/decision — modérateur DU PÉRIMÈTRE (RB4/RB5)."""

    permission_classes = [EstModerateur]

    def post(self, request, id_version):
        from apps.documents.models import VersionDocument
        from apps.documents.serializers import VersionDetailSerialiseur
        from apps.documents.services import decision_version

        version = (
            VersionDocument.objects.select_related(
                "id_document", "id_document__id_type"
            )
            .filter(id=id_version)
            .first()
        )
        if version is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        serialiseur = DecisionSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        validation = decision_version(
            version,
            request.user,
            serialiseur.validated_data["decision"],
            serialiseur.validated_data.get("motif", ""),
        )
        document = version.id_document
        return reponse_succes(
            {
                "validation": {
                    "id": validation.id,
                    "decision": validation.decision,
                    "motif": validation.motif,
                    "date_decision": validation.date_decision,
                    "id_version": version.id,
                    "moderateur": {
                        "id": request.user.id,
                        "nom": request.user.nom,
                        "prenom": request.user.prenom,
                    },
                },
                "document": {
                    "id": document.id,
                    "statut": document.statut,
                    "date_expiration_rejet": document.date_expiration_rejet,
                    "nombre_rejets_consecutifs": document.nombre_rejets_consecutifs,
                },
                "version": VersionDetailSerialiseur(version).data,
            }
        )


class VueCommentairesModeration(APIView):
    """GET /moderation/commentaires — file EN_ATTENTE du périmètre (tri ancien)."""

    permission_classes = [EstModerateur]

    def get(self, request):
        tri = request.query_params.get("tri", "ancien")
        if tri not in {"ancien", "recent"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : ancien, recent."]},
            )
        queryset = services.bannette_commentaires(request.user)
        queryset = queryset.order_by("date_depot" if tri == "ancien" else "-date_depot")
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            CommentaireSerialiseur(page, many=True).data
        )


class VueDecisionCommentaire(APIView):
    """POST /commentaires/{id}/decision — modérateur du périmètre (RB9)."""

    permission_classes = [EstModerateur]

    def post(self, request, id_commentaire):
        commentaire = (
            Commentaire.objects.select_related("id_document")
            .filter(id=id_commentaire)
            .first()
        )
        if commentaire is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        serialiseur = DecisionSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        commentaire = services.decision_commentaire(
            request.user,
            commentaire,
            serialiseur.validated_data["decision"],
            serialiseur.validated_data.get("motif", ""),
        )
        return reponse_succes(CommentaireSerialiseur(commentaire).data)


class VueAvertissementCreation(APIView):
    """POST /moderation/avertissements — au 3e : suspension automatique (RB11)."""

    permission_classes = [EstModerateur]

    def post(self, request):
        serialiseur = AvertissementCreationSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        cible = Utilisateur.objects.filter(
            id=serialiseur.validated_data["id_utilisateur"]
        ).first()
        if cible is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        avertissement, compteur, suspendu = services.avertir_utilisateur(
            request.user, cible, serialiseur.validated_data["motif"]
        )
        return reponse_succes(
            {
                "avertissement": AvertissementSerialiseur(avertissement).data,
                "compteur_avertissements": compteur,
                "compte_suspendu": suspendu,
            },
            statut=201,
        )


class VueRequetesListe(APIView):
    """GET /moderation/requetes — Admin, filtre statut ; POST — modérateur/auteur."""

    permission_classes = [EstAuthentifie]

    def get(self, request):
        if request.user.role != "ADMINISTRATEUR":
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Vous n'avez pas les droits requis pour cette action.",
            )
        statut = request.query_params.get("statut")
        if statut and statut not in {"EN_ATTENTE", "TRAITEE", "REJETEE"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={
                    "statut": ["Valeurs autorisées : EN_ATTENTE, TRAITEE, REJETEE."]
                },
            )
        tri = request.query_params.get("tri", "recent")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent, ancien."]},
            )
        queryset = RequeteModerateur.objects.select_related(
            "id_document", "id_moderateur", "id_utilisateur_cible"
        )
        if statut:
            queryset = queryset.filter(statut=statut)
        queryset = queryset.order_by(
            "-date_creation" if tri == "recent" else "date_creation"
        )
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            RequeteSerialiseur(page, many=True).data
        )

    def post(self, request):
        serialiseur = RequeteCreationSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        requete = services.creer_requete(request.user, serialiseur.validated_data)
        return reponse_succes(RequeteSerialiseur(requete).data, statut=201)


class VueRequeteDetail(APIView):
    """PATCH /moderation/requetes/{id} — décision de l'admin (RB12)."""

    permission_classes = [EstAdmin]

    def patch(self, request, id_requete):
        requete = (
            RequeteModerateur.objects.select_related(
                "id_document", "id_moderateur", "id_utilisateur_cible"
            )
            .filter(id=id_requete)
            .first()
        )
        if requete is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        serialiseur = RequeteDecisionSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        requete = services.decider_requete(
            request.user,
            requete,
            serialiseur.validated_data["decision"],
            serialiseur.validated_data.get("commentaire", ""),
        )
        return reponse_succes(RequeteSerialiseur(requete).data)


class VuePerimetres(APIView):
    """GET/POST /moderation/perimetres — Admin (RB2/A7)."""

    permission_classes = [EstAdmin]

    def get(self, request):
        from apps.users.models import PerimetreModerateur

        tri = request.query_params.get("tri", "recent")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent."]},
            )
        queryset = PerimetreModerateur.objects.select_related("utilisateur").order_by(
            "-date_designation"
        )
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            PerimetreSerialiseur(page, many=True).data
        )

    def post(self, request):
        serialiseur = PerimetreCreationSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        perimetre = services.designer_perimetre(
            request.user, serialiseur.validated_data
        )
        return reponse_succes(PerimetreSerialiseur(perimetre).data, statut=201)


class VuePerimetreDetail(APIView):
    """DELETE /moderation/perimetres/{id} — Admin."""

    permission_classes = [EstAdmin]

    def delete(self, request, id_perimetre):
        from apps.users.models import PerimetreModerateur

        perimetre = PerimetreModerateur.objects.filter(id=id_perimetre).first()
        if perimetre is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        services.retirer_perimetre(request.user, perimetre)
        return reponse_succes({"message": "Périmètre retiré."})
