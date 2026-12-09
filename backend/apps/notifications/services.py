"""Services de notification : écriture in-app + envoi email (SMTP Brevo/Resend,
console en dev). Les textes serveur affichent l'heure de Douala (D2)."""

import logging

import django.core.mail
from django.conf import settings
from django.db.models import Q

from apps.core.services import journaliser
from apps.notifications.models import Notification

journal_de_log = logging.getLogger("docuware.emails")


def envoyer_email(destinataire_email: str, sujet: str, corps: str) -> bool:
    """Envoie un email transactionnel. Un échec SMTP est journalisé mais ne
    casse JAMAIS l'opération métier en cours (dépôt, validation…)."""
    try:
        django.core.mail.send_mail(
            subject=sujet,
            message=corps,
            from_email=settings.EMAIL_FROM,
            recipient_list=[destinataire_email],
            fail_silently=False,
        )
        return True
    except Exception as erreur:  # SMTP indisponible : ne pas bloquer le métier
        journal_de_log.warning("Email non envoyé à %s : %s", destinataire_email, erreur)
        journaliser(
            "EMAIL_ECHEC",
            cible_type="EMAIL",
            details=f"destinataire={destinataire_email}",
        )
        return False


def notifier(
    *,
    destinataire,
    type_notification: str,
    contenu: str,
    lien: str | None = None,
    email: bool = False,
    sujet: str | None = None,
) -> Notification:
    """Écrit la notification in-app et, si demandé, envoie l'email associé."""
    notification = Notification.objects.create(
        type=type_notification,
        contenu=contenu,
        lien=lien,
        id_destinataire=destinataire,
    )
    if email:
        envoyer_email(
            destinataire.email,
            sujet or "DocuWare — Nouvelle notification",
            f"{contenu}\n\n— DocuWare, GED de l'ENSPD\n"
            + (f"Ouvrez la page : {settings.URL_FRONT}{lien}" if lien else ""),
        )
    return notification


def notifier_plusieurs(destinataires, **kwargs) -> int:
    """Notifie un groupe d'utilisateurs (périmètre cible d'une publication)."""
    total = 0
    for destinataire in destinataires:
        notifier(destinataire=destinataire, **kwargs)
        total += 1
    return total


def destinataires_publication(document):
    """Utilisateurs NOTIFIABLES d'une publication, selon la visibilité du
    document (RB4 — NOUVEAU_DOCUMENT au périmètre cible). L'auteur est exclu.
    """
    from apps.users.models import Utilisateur

    utilisateurs = Utilisateur.objects.filter(
        statut_compte=Utilisateur.StatutCompte.ACTIF
    ).exclude(id=document.id_auteur_id)
    visibilite = document.visibilite
    if visibilite == "PUBLIC":
        return utilisateurs
    if visibilite == "PROMOTION" and document.id_promotion_id:
        return utilisateurs.filter(id_promotion_id=document.id_promotion_id)
    if visibilite == "FILIERE" and document.id_promotion_id:
        filiere_id = document.id_promotion.filiere_id
        return utilisateurs.filter(id_promotion__filiere_id=filiere_id)
    if visibilite == "DEPARTEMENT" and document.id_departement_id:
        return utilisateurs.filter(
            Q(id_departement_id=document.id_departement_id)
            | Q(id_promotion__filiere__departement_id=document.id_departement_id)
        )
    if visibilite == "RESTREINT":
        return utilisateurs.filter(acces_restreints__id_document=document)
    return Utilisateur.objects.none()
