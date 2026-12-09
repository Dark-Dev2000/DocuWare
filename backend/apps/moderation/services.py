"""Services de modération (RB4 bannette/décisions via documents.services,
RB9 commentaires, RB11 avertissements, RB12 requêtes, désignation de périmètres)."""

from apps.core.exceptions import ErreurMetier
from apps.core.services import journaliser, maintenant
from apps.moderation.models import Commentaire, RequeteModerateur
from apps.users.models import PerimetreModerateur, Utilisateur


# ------------------------------------------------------------------- RB9 : commentaires
def creer_commentaire(auteur, document, contenu) -> Commentaire:
    """Création selon l'accès au document (RB6) ; statut EN_ATTENTE."""
    from apps.documents.services import verifier_acces_document

    if not verifier_acces_document(auteur, document):
        raise ErreurMetier("INTROUVABLE", statut=404)
    commentaire = Commentaire.objects.create(
        contenu=contenu, id_document=document, id_auteur=auteur
    )
    journaliser(
        "COMMENTAIRE_DEPOT",
        utilisateur=auteur,
        cible_type="COMMENTAIRE",
        cible_id=commentaire.id,
        details=f"document={document.id}",
    )
    return commentaire


def decision_commentaire(moderateur, commentaire, decision, motif="") -> Commentaire:
    """Modération par le modérateur du périmètre du document (RB9)."""
    document = commentaire.id_document
    from apps.documents.services import verifier_perimetre_moderation

    verifier_perimetre_moderation(moderateur, document)
    if commentaire.statut_moderation != Commentaire.StatutModeration.EN_ATTENTE:
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message="Ce commentaire a déjà été modéré.",
            sous_code="VERSION_DEJA_TRAITEE",
        )
    commentaire.statut_moderation = decision
    commentaire.save(update_fields=["statut_moderation"])
    journaliser(
        "COMMENTAIRE_DECISION",
        utilisateur=moderateur,
        cible_type="COMMENTAIRE",
        cible_id=commentaire.id,
        details=f"décision={decision} ; document={document.id}",
    )
    if decision == "REJETE":
        from apps.notifications.services import notifier

        if commentaire.id_auteur:
            notifier(
                destinataire=commentaire.id_auteur,
                type_notification="CONTESTATION",
                contenu=(
                    "Votre commentaire sur « {0} » a été masqué après modération. "
                    "Motif : {1}".format(document.titre, motif or "(non précisé)")
                ),
                lien=f"/documents/{document.id}",
                email=True,
                sujet="DocuWare — Commentaire modéré",
            )
    return commentaire


def bannette_commentaires(moderateur):
    """File des commentaires EN_ATTENTE du périmètre du modérateur (RB9)."""
    from apps.academic.services import perimetres_du_document
    from apps.documents.models import Document

    if moderateur.role == Utilisateur.Role.ADMINISTRATEUR:
        return Commentaire.objects.filter(
            statut_moderation="EN_ATTENTE"
        ).select_related("id_document", "id_auteur")
    perimetres = {(p.type_perimetre, p.id_cible) for p in moderateur.perimetres.all()}
    ids = [
        document.id
        for document in Document.objects.only(
            "id", "id_promotion_id", "id_departement_id"
        )
        if perimetres & perimetres_du_document(document)
    ]
    return Commentaire.objects.filter(
        statut_moderation="EN_ATTENTE", id_document_id__in=ids
    ).select_related("id_document", "id_auteur")


def bannette_versions(moderateur, statut=None):
    """Bannette (§3.5) : versions du périmètre — EN_ATTENTE par défaut, filtre
    statut pour les onglets (EN_ATTENTE/VALIDE/REJETE, récents inclus)."""
    from apps.academic.services import perimetres_du_document
    from apps.documents.models import VersionDocument

    queryset = VersionDocument.objects.select_related(
        "id_document", "id_auteur", "id_document__id_type"
    )
    if moderateur.role == Utilisateur.Role.ADMINISTRATEUR:
        queryset = queryset.filter(statut=statut) if statut else queryset
        return queryset.order_by("date_depot")
    perimetres = {(p.type_perimetre, p.id_cible) for p in moderateur.perimetres.all()}
    from apps.documents.models import Document

    ids = [
        document.id
        for document in Document.objects.only(
            "id", "id_promotion_id", "id_departement_id"
        )
        if perimetres & perimetres_du_document(document)
    ]
    queryset = queryset.filter(id_document_id__in=ids)
    if statut:
        queryset = queryset.filter(statut=statut)
    return queryset.order_by("date_depot")


# ------------------------------------------------------------------- RB11 : avertissements
def avertir_utilisateur(emetteur, cible, motif):
    """POST /moderation/avertissements — au 3e : suspension automatique (RB11/D5/C4)."""
    from apps.notifications.services import notifier
    from apps.users.services import suspendre_compte

    if not Utilisateur.objects.filter(id=cible.id).exists():
        raise ErreurMetier("INTROUVABLE", statut=404)

    from apps.users.models import Avertissement

    avertissement = Avertissement.objects.create(
        motif=motif, utilisateur=cible, emetteur=emetteur
    )
    cible.nombre_avertissements = min(cible.nombre_avertissements + 1, 999)
    compte_suspendu = False

    notifier(
        destinataire=cible,
        type_notification="AVERTISSEMENT",
        contenu=f"Vous avez reçu un avertissement. Motif : {motif}",
        email=True,
        sujet="DocuWare — Avertissement",
    )
    journaliser(
        "AVERTISSEMENT",
        utilisateur=emetteur,
        cible_type="UTILISATEUR",
        cible_id=cible.id,
        details=f"avertissement={avertissement.id} ; compteur={cible.nombre_avertissements}",
    )

    if cible.nombre_avertissements >= 3:
        suspendre_compte(
            cible, acteur=emetteur, motif="3 avertissements (suspension automatique)."
        )
        compte_suspendu = True
    cible.save(update_fields=["nombre_avertissements"])
    return avertissement, cible.nombre_avertissements, compte_suspendu


# ------------------------------------------------------------------- RB12 : requêtes
def creer_requete(emetteur, donnees) -> RequeteModerateur:
    """Modérateur : SUPPRESSION_DOCUMENT / SUPPRESSION_COMPTE. Auteur d'un
    document rejeté : CONTESTATION_REJET dans les 48 h (sinon 409 DELAI_DEPASSE)."""

    from apps.documents.models import Document

    type_requete = donnees["type"]
    requete = RequeteModerateur(type=type_requete, motif=donnees["motif"])

    if type_requete in {"SUPPRESSION_DOCUMENT", "SUPPRESSION_COMPTE"}:
        if emetteur.role not in {
            Utilisateur.Role.MODERATEUR,
            Utilisateur.Role.ADMINISTRATEUR,
        }:
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Seul un modérateur peut créer ce type de requête.",
            )
        requete.id_moderateur = emetteur

    if type_requete == "SUPPRESSION_DOCUMENT":
        if not donnees.get("id_document"):
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={
                    "id_document": [
                        "Champ obligatoire pour une suppression de document."
                    ]
                },
            )
        document = Document.objects.filter(id=donnees["id_document"]).first()
        if document is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        requete.id_document = document
    elif type_requete == "SUPPRESSION_COMPTE":
        if not donnees.get("id_utilisateur_cible"):
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={
                    "id_utilisateur_cible": [
                        "Champ obligatoire pour une suppression de compte."
                    ]
                },
            )
        cible = Utilisateur.objects.filter(id=donnees["id_utilisateur_cible"]).first()
        if cible is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        if cible.role == Utilisateur.Role.ADMINISTRATEUR:
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Un compte administrateur ne peut pas être supprimé via une requête.",
            )
        requete.id_utilisateur_cible = cible
    else:  # CONTESTATION_REJET — créé par l'AUTEUR du document rejeté
        if not donnees.get("id_document"):
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"id_document": ["Champ obligatoire pour une contestation."]},
            )
        document = (
            Document.objects.select_related().filter(id=donnees["id_document"]).first()
        )
        if document is None:
            raise ErreurMetier("INTROUVABLE", statut=404)
        if document.id_auteur_id != emetteur.id:
            raise ErreurMetier(
                "PERMISSION_REFUSEE",
                statut=403,
                message="Seul l'auteur du document peut contester le rejet.",
            )
        if document.statut != "REJETE" or document.date_expiration_rejet is None:
            raise ErreurMetier(
                "CONFLIT",
                statut=409,
                message="Ce document n'est pas dans une fenêtre de rejet contestable.",
            )
        if maintenant() > document.date_expiration_rejet:
            raise ErreurMetier(
                "CONFLIT",
                statut=409,
                message="Le délai de contestation de 48 heures est dépassé.",
                sous_code="DELAI_DEPASSE",
            )
        if RequeteModerateur.objects.filter(
            id_document=document, type="CONTESTATION_REJET", statut="EN_ATTENTE"
        ).exists():
            raise ErreurMetier(
                "CONFLIT",
                statut=409,
                message="Une contestation est déjà en cours pour ce document.",
                sous_code="VERSION_DEJA_TRAITEE",
            )
        requete.id_document = document

    requete.save()
    journaliser(
        "REQUETE_CREATION",
        utilisateur=emetteur,
        cible_type="REQUETE_MODERATEUR",
        cible_id=requete.id,
        details=f"type={type_requete}",
    )
    return requete


def decider_requete(admin, requete, decision, commentaire=""):
    """PATCH /moderation/requetes/{id} — admin uniquement (RB12) :
    - SUPPRESSION_DOCUMENT VALIDE → suppression complète (fichiers inclus) ;
    - SUPPRESSION_COMPTE VALIDE → anonymisation + désactivation ;
    - CONTESTATION_REJET VALIDE → document remis en circuit EN_ATTENTE, fenêtre annulée.
    L'émetteur est notifié de la décision ; tout est tracé."""
    if requete.statut != RequeteModerateur.Statut.EN_ATTENTE:
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message="Cette requête a déjà été traitée.",
            sous_code="VERSION_DEJA_TRAITEE",
        )
    requete.statut = (
        RequeteModerateur.Statut.TRAITEE
        if decision == "VALIDE"
        else RequeteModerateur.Statut.REJETEE
    )
    requete.decision_admin = decision
    requete.commentaire_admin = commentaire or ""
    requete.save(update_fields=["statut", "decision_admin", "commentaire_admin"])

    from apps.notifications.services import notifier

    if decision == "VALIDE":
        if requete.type == "SUPPRESSION_DOCUMENT" and requete.id_document:
            from apps.documents.services import supprimer_document

            supprimer_document(
                requete.id_document, acteur=admin, motif="requête modérateur validée"
            )
        elif requete.type == "SUPPRESSION_COMPTE" and requete.id_utilisateur_cible:
            from apps.users.services import anonymiser_utilisateur

            anonymiser_utilisateur(
                requete.id_utilisateur_cible,
                acteur=admin,
                motif="requête modérateur validée",
            )
        elif requete.type == "CONTESTATION_REJET" and requete.id_document:
            document = requete.id_document
            # Remise en circuit : EN_ATTENTE + fenêtre annulée (RB5)
            document.statut = "EN_ATTENTE"
            document.date_expiration_rejet = None
            document.save(
                update_fields=["statut", "date_expiration_rejet", "date_mise_a_jour"]
            )
            document.versions.filter(statut="REJETE").update(
                statut="EN_ATTENTE", date_expiration_rejet=None
            )
            journaliser(
                "CONTESTATION_ACCEPTEE",
                utilisateur=admin,
                cible_type="DOCUMENT",
                cible_id=document.id,
            )
    journaliser(
        "REQUETE_DECISION",
        utilisateur=admin,
        cible_type="REQUETE_MODERATEUR",
        cible_id=requete.id,
        details=f"décision={decision}",
    )

    # Notifie l'émetteur (modérateur ou auteur) de la décision
    if requete.id_moderateur:
        notifier(
            destinataire=requete.id_moderateur,
            type_notification=(
                "CONTESTATION"
                if requete.type == "CONTESTATION_REJET"
                else "CONTESTATION"
            ),
            contenu=(
                f"Votre requête #{requete.id} ({requete.type}) a été traitée : décision {decision}."
                + (f" Commentaire : {commentaire}" if commentaire else "")
            ),
            email=True,
            sujet="DocuWare — Décision sur votre requête",
        )
    elif (
        requete.type == "CONTESTATION_REJET"
        and requete.id_document
        and requete.id_document.id_auteur
    ):
        notifier(
            destinataire=requete.id_document.id_auteur,
            type_notification="CONTESTATION",
            contenu=(
                "Votre contestation du document « {0} » a été traitée : décision {1}. "
                "{2}".format(
                    requete.id_document.titre,
                    decision,
                    (
                        "Le document est remis en circuit de validation."
                        if decision == "VALIDE"
                        else "Le rejet est maintenu."
                    ),
                )
            ),
            lien=f"/documents/{requete.id_document.id}",
            email=True,
            sujet="DocuWare — Décision sur votre contestation",
        )
    return requete


# ------------------------------------------------------------------- périmètres (A7)
def designer_perimetre(admin, donnees) -> PerimetreModerateur:
    """POST /moderation/perimetres — admin désigne un périmètre ; le rôle
    MODERATEUR est attribué si nécessaire (RB2)."""
    from apps.academic.services import cible_perimetre_valide

    utilisateur = Utilisateur.objects.filter(id=donnees["id_utilisateur"]).first()
    if utilisateur is None:
        raise ErreurMetier("INTROUVABLE", statut=404)
    type_perimetre = donnees["type_perimetre"]
    id_cible = donnees["id_cible"]
    if not cible_perimetre_valide(type_perimetre, id_cible):
        raise ErreurMetier(
            "INTROUVABLE",
            statut=404,
            message="La cible du périmètre est introuvable (ou pas une filière TC1/TC2 pour TRONC_COMMUN).",
        )
    perimetre, cree = PerimetreModerateur.objects.get_or_create(
        utilisateur=utilisateur,
        type_perimetre=type_perimetre,
        id_cible=id_cible,
    )
    if (
        utilisateur.role == Utilisateur.Role.ETUDIANT
        or utilisateur.role == Utilisateur.Role.ENSEIGNANT
    ):
        utilisateur.role = Utilisateur.Role.MODERATEUR
        utilisateur.save(update_fields=["role", "is_staff"])
        journaliser(
            "ROLE_MODIFIE",
            utilisateur=admin,
            cible_type="UTILISATEUR",
            cible_id=utilisateur.id,
            details="rôle=MODERATEUR (désignation de périmètre)",
        )
    journaliser(
        "DESIGNATION_PERIMETRE",
        utilisateur=admin,
        cible_type="PERIMETRE_MODERATEUR",
        cible_id=perimetre.id,
        details=f"utilisateur={utilisateur.id} ; {type_perimetre}#{id_cible} ; nouveau={cree}",
    )
    return perimetre


def retirer_perimetre(admin, perimetre) -> None:
    journaliser(
        "PERIMETRE_RETIRE",
        utilisateur=admin,
        cible_type="PERIMETRE_MODERATEUR",
        cible_id=perimetre.id,
        details=f"utilisateur={perimetre.utilisateur_id} ; {perimetre.type_perimetre}#{perimetre.id_cible}",
    )
    perimetre.delete()
