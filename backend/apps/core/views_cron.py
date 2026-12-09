"""Endpoints cron du contrat (RB15, B1) : purge des rejets et relance des
modérateurs — GET protégé par « Authorization: Bearer <CRON_SECRET> »
(comparaison en temps constant), 401 AUTHENTIFICATION_REQUISE sinon."""

import secrets
from datetime import timedelta

from django.conf import settings
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission
from rest_framework.views import APIView

from apps.core.models import JournalActivite
from apps.core.reponses import reponse_succes
from apps.core.services import maintenant


class PrincipalCron:
    """Principal minimal pour les tâches planifiées (aucun compte utilisateur)."""

    is_authenticated = True
    is_active = True
    id = None
    pk = None
    role = "CRON"


class AuthentificationCron(BaseAuthentication):
    """Authentifie le planificateur via le secret CRON_SECRET (B1)."""

    def authenticate(self, request):
        secret = settings.CRON_SECRET
        if not secret:
            raise AuthenticationFailed("CRON_SECRET n'est pas configuré.")
        en_tete = get_authorization_header(request).decode("utf-8", errors="ignore")
        if en_tete.startswith("Bearer "):
            jeton = en_tete[7:].strip()
            if secrets.compare_digest(jeton, secret):
                return (PrincipalCron(), None)
        raise AuthenticationFailed("Secret cron invalide.")

    def authenticate_header(self, request):
        return "Bearer"


class EstCron(BasePermission):
    """Autorise uniquement le principal cron."""

    def has_permission(self, request, view):
        return isinstance(getattr(request, "user", None), PrincipalCron)


def _verifier_pas_de_contestation_en_cours(id_document: int) -> bool:
    from apps.moderation.models import RequeteModerateur

    return not RequeteModerateur.objects.filter(
        id_document_id=id_document, type="CONTESTATION_REJET", statut="EN_ATTENTE"
    ).exists()


class VueCronPurgeRejets(APIView):
    """GET /cron/purge-rejets — supprime :
    1. les documents REJETE dont la fenêtre de 48 h a expiré sans contestation
       ni redépôt (fichiers inclus, tracé au journal) ;
    2. les versions rejetées d'un document VALIDE dont la fenêtre propre (A4)
       a expiré — la version seule, jamais le document VALIDE."""

    authentication_classes = [AuthentificationCron]
    permission_classes = [EstCron]

    def get(self, request):
        from apps.documents.models import Document, VersionDocument
        from apps.documents.services import purge_document, purge_version

        maintenant_utc = maintenant()
        documents_supprimes = 0

        documents = Document.objects.filter(
            statut="REJETE",
            date_expiration_rejet__isnull=False,
            date_expiration_rejet__lt=maintenant_utc,
        )
        for document in documents.iterator():
            if not _verifier_pas_de_contestation_en_cours(document.id):
                continue
            purge_document(
                document,
                acteur=None,
                motif="Purge automatique : rejet non contesté après 48 h.",
            )
            documents_supprimes += 1

        versions = VersionDocument.objects.filter(
            statut="REJETE",
            date_expiration_rejet__isnull=False,
            date_expiration_rejet__lt=maintenant_utc,
            id_document__statut="VALIDE",
        )
        for version in versions.iterator():
            if not _verifier_pas_de_contestation_en_cours(version.id_document_id):
                continue
            purge_version(
                version,
                acteur=None,
                motif="Purge automatique : nouvelle version rejetée non contestée après 48 h.",
            )

        return reponse_succes({"documents_supprimes": documents_supprimes})


class VueCronRelanceModerateurs(APIView):
    """GET /cron/relance-moderateurs — RELANCE_MODERATEUR aux modérateurs des
    dépôts EN_ATTENTE de plus de 48 h sans examen (B1 : idempotent — une
    relance par version et modérateur tous les 48 h, mémorisée au journal)."""

    authentication_classes = [AuthentificationCron]
    permission_classes = [EstCron]

    def get(self, request):
        from apps.documents.models import VersionDocument
        from apps.notifications.services import notifier
        from apps.users.services import moderateurs_du_document

        limite = maintenant() - timedelta(
            hours=settings.DELAI_RELANCE_MODERATEUR_HEURES
        )
        versions = VersionDocument.objects.filter(
            statut="EN_ATTENTE", date_depot__lt=limite
        ).select_related("id_document", "id_document__id_type")
        relances = 0
        for version in versions:
            document = version.id_document
            for moderateur in moderateurs_du_document(document):
                deja_relanche = JournalActivite.objects.filter(
                    action="RELANCE_MODERATEUR",
                    cible_type="VERSION_DOCUMENT",
                    cible_id=version.id,
                    utilisateur_id=moderateur.id,
                    date_action__gte=limite,
                ).exists()
                if deja_relanche:
                    continue
                notifier(
                    destinataire=moderateur,
                    type_notification="RELANCE_MODERATEUR",
                    contenu=(
                        f"Rappel : le dépôt « {document.titre} » (version {version.numero_version}) attend une décision "
                        "depuis plus de 48 heures."
                    ),
                    lien=f"/documents/{document.id}",
                    email=True,
                    sujet="DocuWare — Dépôt en attente d'examen depuis plus de 48 h",
                )
                JournalActivite.objects.create(
                    action="RELANCE_MODERATEUR",
                    cible_type="VERSION_DOCUMENT",
                    cible_id=version.id,
                    utilisateur=moderateur,
                    details=f"relance cron ; document={document.id}",
                )
                relances += 1
        return reponse_succes({"relances_envoyees": relances})
