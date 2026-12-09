"""Vues Documents/Versions (13 endpoints — §3.4). Vues MINCES : la logique est
dans services.py ; les droits sont vérifiés AVANT chaque accès (RB6)."""

from django.db.models import Case, Q, Value, When
from rest_framework.views import APIView

from apps.core.exceptions import ErreurMetier
from apps.core.pagination import EnveloppePagination
from apps.core.permissions import EstAuthentifie, EstModerateur
from apps.core.reponses import reponse_succes
from apps.documents import services
from apps.documents.models import Document, VersionDocument
from apps.documents.serializers import (
    DocumentDetailSerialiseur,
    DocumentListeSerialiseur,
    VersionDetailSerialiseur,
    VersionSerialiseur,
)

TRIS_DOCUMENTS = {"recent", "ancien", "pertinence", "titre"}


def _entier(requete, nom):
    valeur = requete.query_params.get(nom)
    if valeur is None or valeur == "":
        return None
    if not valeur.isdigit():
        raise ErreurMetier(
            "VALIDATION_ERREUR", statut=400, erreurs={nom: ["Entier attendu."]}
        )
    return int(valeur)


def _destinataires_depuis_requete(request):
    """Multipart : liste répétée ou chaîne « 1,2,3 » pour RESTREINT (A2)."""
    bruts = (
        request.data.getlist("destinataires")
        if hasattr(request.data, "getlist")
        else request.data.get("destinataires", [])
    )
    ids = []
    for brut in bruts:
        if brut in (None, ""):
            continue
        if isinstance(brut, int):
            ids.append(brut)
            continue
        for morceau in str(brut).split(","):
            morceau = morceau.strip()
            if morceau:
                if not morceau.isdigit():
                    raise ErreurMetier(
                        "VALIDATION_ERREUR",
                        statut=400,
                        erreurs={"destinataires": ["Identifiants entiers attendus."]},
                    )
                ids.append(int(morceau))
    return ids


class VueDocumentsListe(APIView):
    """GET /documents (recherche RB7) et POST /documents (dépôt RB3/RB4)."""

    permission_classes = [EstAuthentifie]

    def get(self, request):
        utilisateur = request.user
        auteur_moi = request.query_params.get("auteur") == "moi"
        statut = request.query_params.get("statut")
        est_staff = utilisateur.role in {"MODERATEUR", "ADMINISTRATEUR"}

        if statut and not est_staff and not auteur_moi:
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Le filtre statut est réservé aux modérateurs et administrateurs.",
            )
        if statut and statut not in {"EN_ATTENTE", "VALIDE", "REJETE", "ARCHIVE"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"statut": ["Valeur inconnue."]},
            )

        base = (
            Document.objects.filter(id_auteur=utilisateur)
            if auteur_moi
            else services.queryset_documents_accessibles(utilisateur)
        )
        if auteur_moi and statut:
            base = base.filter(statut=statut)
        elif auteur_moi:
            base = services.filtrer_archives(base, None)
        elif statut:
            base = base.filter(statut=statut)
        else:
            base = services.filtrer_archives(base, None)

        # Filtres de recherche multicritère (RB7, D3)
        filtres = {
            "id_type": _entier(request, "id_type"),
            "id_departement": _entier(request, "id_departement"),
            "id_filiere": _entier(request, "id_filiere"),
            "id_promotion": _entier(request, "id_promotion"),
            "id_module": _entier(request, "id_module"),
            "annee_academique": request.query_params.get("annee_academique"),
            "origine": request.query_params.get("origine"),
        }
        if filtres["id_type"] is not None:
            base = base.filter(id_type_id=filtres["id_type"])
        if filtres["id_departement"] is not None:
            base = base.filter(
                Q(id_departement_id=filtres["id_departement"])
                | Q(id_promotion__filiere__departement_id=filtres["id_departement"])
            )
        if filtres["id_filiere"] is not None:
            base = base.filter(id_promotion__filiere_id=filtres["id_filiere"])
        if filtres["id_promotion"] is not None:
            base = base.filter(id_promotion_id=filtres["id_promotion"])
        if filtres["id_module"] is not None:
            base = base.filter(id_module_id=filtres["id_module"])
        if filtres["annee_academique"]:
            base = base.filter(annee_academique=filtres["annee_academique"])
        if filtres["origine"]:
            if filtres["origine"] not in {"IMPORT", "CREATION", "SCAN"}:
                raise ErreurMetier(
                    "VALIDATION_ERREUR",
                    statut=400,
                    erreurs={
                        "origine": ["Valeurs autorisées : IMPORT, CREATION, SCAN."]
                    },
                )
            base = base.filter(origine=filtres["origine"])

        q = request.query_params.get("q")
        if q:
            base = base.filter(Q(titre__icontains=q) | Q(description__icontains=q))

        tri = request.query_params.get("tri", "recent")
        if tri not in TRIS_DOCUMENTS:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={
                    "tri": [
                        "Valeurs autorisées : recent, ancien, pertinence (si q), titre."
                    ]
                },
            )
        if tri == "pertinence" and not q:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Le tri « pertinence » exige le paramètre q."]},
            )
        if tri == "recent":
            base = base.order_by("-date_creation")
        elif tri == "ancien":
            base = base.order_by("date_creation")
        elif tri == "titre":
            base = base.order_by("titre")
        else:  # pertinence : titre exact puis titre contenant puis description
            base = base.annotate(
                rang_pertinence=Case(
                    When(titre__iexact=q, then=Value(0)),
                    When(titre__icontains=q, then=Value(1)),
                    When(description__icontains=q, then=Value(2)),
                    default=Value(3),
                )
            ).order_by("rang_pertinence", "-date_creation")

        base = base.select_related(
            "id_type",
            "id_auteur",
            "id_promotion",
            "id_module",
            "id_departement",
            "id_version_courante",
        )
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(base, request, view=self)
        return paginateur.get_paginated_response(
            DocumentListeSerialiseur(page, many=True).data
        )

    def post(self, request):
        """POST /documents — Étudiant+ (multipart, RB3)."""
        donnees = {
            "fichier": request.FILES.get("fichier"),
            "titre": request.data.get("titre"),
            "description": request.data.get("description", ""),
            "id_type": request.data.get("id_type"),
            "id_promotion": request.data.get("id_promotion"),
            "id_module": request.data.get("id_module"),
            "id_departement": request.data.get("id_departement"),
            "visibilite": request.data.get("visibilite"),
            "destinataires": _destinataires_depuis_requete(request),
            "annee_academique": request.data.get("annee_academique"),
            "commentaire_version": request.data.get("commentaire_version", ""),
        }
        serialiseur = DocumentDepotSerialiseur(data=donnees)
        serialiseur.is_valid(raise_exception=True)
        document = services.creer_document(
            request.user, serialiseur.validated_data, donnees["fichier"]
        )
        return reponse_succes(DocumentDetailSerialiseur(document).data, statut=201)


class VueDocumentDetail(APIView):
    """GET /documents/{id} (selon accès), PATCH (auteur EN_ATTENTE / admin / scan
    A5), DELETE (admin — RB13/RB12)."""

    permission_classes = [EstAuthentifie]

    def _cible(self, id_document):
        document = (
            Document.objects.filter(id=id_document)
            .select_related(
                "id_type",
                "id_auteur",
                "id_promotion",
                "id_module",
                "id_departement",
                "id_version_courante",
            )
            .first()
        )
        if document is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        if not services.verifier_acces_document(self.request.user, document):
            raise ErreurMetier("INTROUVABLE", statut=404)
        return document

    def get(self, request, id_document):
        document = self._cible(id_document)
        return reponse_succes(DocumentDetailSerialiseur(document).data)

    def patch(self, request, id_document):
        document = self._cible(id_document)
        serialiseur = DocumentPatchSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        document = services.modifier_metadonnees(
            document, request.user, serialiseur.validated_data
        )
        return reponse_succes(DocumentDetailSerialiseur(document).data)

    def delete(self, request, id_document):
        if request.user.role != "ADMINISTRATEUR":
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Seul un administrateur peut supprimer définitivement un document.",
            )
        document = self._cible(id_document)
        services.supprimer_document(
            document, acteur=request.user, motif="suppression par l'administrateur"
        )
        return reponse_succes(
            {"message": "Document supprimé définitivement (fichiers inclus)."}
        )


class VueDocumentVersions(APIView):
    """GET /documents/{id}/versions (tri ancien par défaut — v1 d'abord) et
    POST /documents/{id}/versions (nouvelle version — RB8/A4/D6)."""

    permission_classes = [EstAuthentifie]

    def get(self, request, id_document):
        document = VueDocumentDetail._cible(self, id_document)
        tri = request.query_params.get("tri", "ancien")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent, ancien."]},
            )
        queryset = document.versions.order_by(
            "-numero_version" if tri == "recent" else "numero_version"
        )
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            VersionSerialiseur(page, many=True).data
        )

    def post(self, request, id_document):
        document = Document.objects.filter(id=id_document).first()
        if document is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        serialiseur = VersionDepotSerialiseur(
            data={
                "fichier": request.FILES.get("fichier"),
                "commentaire_version": request.data.get("commentaire_version", ""),
            }
        )
        serialiseur.is_valid(raise_exception=True)
        version = services.ajouter_version(
            document,
            request.user,
            serialiseur.validated_data["fichier"],
            serialiseur.validated_data.get("commentaire_version", ""),
        )
        return reponse_succes(VersionDetailSerialiseur(version).data, statut=201)


class VueVersionDetail(APIView):
    """GET /versions/{id} — détail d'une version (selon accès)."""

    permission_classes = [EstAuthentifie]

    def get(self, request, id_version):
        version = _cible_version(request.user, id_version)
        return reponse_succes(VersionDetailSerialiseur(version).data)


class VueVersionTelechargement(APIView):
    """GET /versions/{id}/telechargement — contrôle RB6 puis 200 {url, expire_le}
    avec URL signée 5 min (B3) ; émission tracée au journal."""

    permission_classes = [EstAuthentifie]

    def get(self, request, id_version):
        version = _cible_version(request.user, id_version)
        return reponse_succes(services.telecharger_version(request.user, version))


class VueVersionApercu(APIView):
    """GET /versions/{id}/apercu — même contrôle, disposition inline (B3)."""

    permission_classes = [EstAuthentifie]

    def get(self, request, id_version):
        version = _cible_version(request.user, id_version)
        return reponse_succes(services.apercu_version(request.user, version))


class VueDocumentCommentaires(APIView):
    """GET /documents/{id}/commentaires (VALIDES uniquement — RB9) et POST
    (création EN_ATTENTE selon accès au document)."""

    permission_classes = [EstAuthentifie]

    def get(self, request, id_document):
        document = VueDocumentDetail._cible(self, id_document)
        tri = request.query_params.get("tri", "recent")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent, ancien."]},
            )
        from apps.moderation.serializers import CommentaireSerialiseur

        queryset = document.commentaires.filter(
            statut_moderation="VALIDE"
        ).select_related("id_auteur")
        queryset = queryset.order_by("-date_depot" if tri == "recent" else "date_depot")
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            CommentaireSerialiseur(page, many=True).data
        )

    def post(self, request, id_document):
        document = VueDocumentDetail._cible(self, id_document)
        from apps.moderation.serializers import (
            CommentaireCreationSerialiseur,
            CommentaireSerialiseur,
        )
        from apps.moderation.services import creer_commentaire

        serialiseur = CommentaireCreationSerialiseur(
            data={"contenu": request.data.get("contenu")}
        )
        serialiseur.is_valid(raise_exception=True)
        commentaire = creer_commentaire(
            request.user, document, serialiseur.validated_data["contenu"]
        )
        return reponse_succes(CommentaireSerialiseur(commentaire).data, statut=201)


class VueDocumentArchivage(APIView):
    """POST /documents/{id}/archivage — modérateur du périmètre / admin (RB8)."""

    permission_classes = [EstModerateur]

    def post(self, request, id_document):
        document = Document.objects.filter(id=id_document).first()
        if document is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        document = services.archiver_document(document, request.user)
        return reponse_succes(DocumentDetailSerialiseur(document).data)


# ---------------------------------------------------------------- helpers
def _cible_version(utilisateur, id_version):
    version = (
        VersionDocument.objects.filter(id=id_version)
        .select_related("id_document", "id_auteur", "id_document__id_type")
        .first()
    )
    if version is None:
        raise ErreurMetier("INTROUVABLE", statut=404)
    if not services.verifier_acces_document(utilisateur, version.id_document):
        raise ErreurMetier("INTROUVABLE", statut=404)
    return version


# ---------------------------------------------------------------- sérialiseurs d'entrée
from rest_framework import serializers

from apps.academic.models import Departement, Module, Promotion, TypeDocument


class DocumentDepotSerialiseur(serializers.Serializer):
    """Corps multipart de POST /documents (contrat §3.4)."""

    fichier = serializers.FileField()
    titre = serializers.CharField(max_length=150)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    id_type = serializers.PrimaryKeyRelatedField(queryset=TypeDocument.objects.all())
    id_promotion = serializers.PrimaryKeyRelatedField(
        queryset=Promotion.objects.all(), required=False, allow_null=True
    )
    id_module = serializers.PrimaryKeyRelatedField(
        queryset=Module.objects.all(), required=False, allow_null=True
    )
    id_departement = serializers.PrimaryKeyRelatedField(
        queryset=Departement.objects.all(), required=False, allow_null=True
    )
    visibilite = serializers.ChoiceField(
        choices=["PUBLIC", "FILIERE", "PROMOTION", "DEPARTEMENT", "RESTREINT"]
    )
    destinataires = serializers.ListField(
        child=serializers.IntegerField(), required=False, default=list
    )
    annee_academique = serializers.RegexField(r"^\d{4}-\d{4}$")
    commentaire_version = serializers.CharField(
        required=False, allow_blank=True, default=""
    )


class DocumentPatchSerialiseur(serializers.Serializer):
    titre = serializers.CharField(max_length=150, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    visibilite = serializers.ChoiceField(
        choices=["PUBLIC", "FILIERE", "PROMOTION", "DEPARTEMENT", "RESTREINT"],
        required=False,
    )
    id_type = serializers.PrimaryKeyRelatedField(
        queryset=TypeDocument.objects.all(), required=False
    )
    id_promotion = serializers.PrimaryKeyRelatedField(
        queryset=Promotion.objects.all(), required=False, allow_null=True
    )
    id_module = serializers.PrimaryKeyRelatedField(
        queryset=Module.objects.all(), required=False, allow_null=True
    )
    id_departement = serializers.PrimaryKeyRelatedField(
        queryset=Departement.objects.all(), required=False, allow_null=True
    )
    destinataires = serializers.ListField(
        child=serializers.IntegerField(), required=False
    )
    annee_academique = serializers.RegexField(r"^\d{4}-\d{4}$", required=False)


class VersionDepotSerialiseur(serializers.Serializer):
    fichier = serializers.FileField()
    commentaire_version = serializers.CharField(
        required=False, allow_blank=True, default=""
    )
