"""Services des annonces (RB10) : droits de publication par rôle et cible,
notification du groupe cible (in-app + email)."""

from django.db.models import Q

from apps.academic.models import Departement, Filiere, Promotion
from apps.announcements.models import Annonce
from apps.core.exceptions import ErreurMetier
from apps.core.services import journaliser
from apps.users.models import Utilisateur


def _verifier_cible(donnees):
    """Cible cohérente : id_cible null si PUBLIC, obligatoire et existant sinon (A6)."""
    type_cible = donnees.get("type_cible")
    id_cible = donnees.get("id_cible")
    if type_cible == Annonce.TypeCible.PUBLIC:
        return None
    if id_cible is None:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            erreurs={
                "id_cible": [
                    "Champ obligatoire pour une cible PROMOTION/FILIERE/DEPARTEMENT."
                ]
            },
        )
    if type_cible == "PROMOTION" and not Promotion.objects.filter(id=id_cible).exists():
        raise ErreurMetier("INTROUVABLE", statut=404)
    if type_cible == "FILIERE" and not Filiere.objects.filter(id=id_cible).exists():
        raise ErreurMetier("INTROUVABLE", statut=404)
    if (
        type_cible == "DEPARTEMENT"
        and not Departement.objects.filter(id=id_cible).exists()
    ):
        raise ErreurMetier("INTROUVABLE", statut=404)
    return id_cible


def peut_publier(auteur, type_cible, id_cible) -> bool:
    """Droits de publication (RB10, A6, P5) :
    - ADMIN : tout ;
    - MODERATEUR : cibles dans son périmètre (FILIERE/DEPARTEMENT/TRONC_COMMUN →
      filière correspondante pour une cible PROMOTION) ;
    - ENSEIGNANT : dérivation automatique depuis la table interne
      ENSEIGNANT_MODULE (v1.2.0 §4.18 — P5 tranché) : filières et promotions
      des modules où il enseigne ;
    - PUBLIC : réservé à l'admin."""
    if auteur.role == Utilisateur.Role.ADMINISTRATEUR:
        return True
    if type_cible == "PUBLIC":
        return False
    if auteur.role == Utilisateur.Role.MODERATEUR:
        for perimetre in auteur.perimetres.all():
            if (
                perimetre.type_perimetre == "DEPARTEMENT"
                and type_cible == "DEPARTEMENT"
                and perimetre.id_cible == id_cible
            ):
                return True
            if perimetre.type_perimetre in {"FILIERE", "TRONC_COMMUN"}:
                if type_cible == "FILIERE" and perimetre.id_cible == id_cible:
                    return True
                if type_cible == "PROMOTION":
                    promotion = Promotion.objects.filter(id=id_cible).first()
                    if promotion and promotion.filiere_id == perimetre.id_cible:
                        return True
        return False
    if auteur.role == Utilisateur.Role.ENSEIGNANT:
        # P5 tranché (v1.2.0) : périmètre dérivé des modules enseignés
        # (table interne ENSEIGNANT_MODULE — gestion Django admin en MVP)
        filieres_enseignees = set(
            auteur.modules_enseignes.values_list("id_module__filiere_id", flat=True)
        )
        if type_cible == "FILIERE":
            return id_cible in filieres_enseignees
        if type_cible == "PROMOTION":
            promotion = Promotion.objects.filter(id=id_cible).first()
            return bool(promotion and promotion.filiere_id in filieres_enseignees)
        return False
    return False


def creer_annonce(auteur, donnees) -> Annonce:
    """POST /annonces — contrôle des droits puis publication + notification."""
    type_cible = donnees["type_cible"]
    id_cible = _verifier_cible(donnees)
    if not peut_publier(auteur, type_cible, id_cible):
        raise ErreurMetier(
            "PERMISSION_REFUSEE",
            statut=403,
            message="Vous ne pouvez publier une annonce que dans votre périmètre.",
        )
    annonce = Annonce.objects.create(
        titre=donnees["titre"],
        contenu=donnees["contenu"],
        auteur=auteur,
        type_cible=type_cible,
        id_cible=id_cible,
    )
    journaliser(
        "ANNONCE_PUBLICATION",
        utilisateur=auteur,
        cible_type="ANNONCE",
        cible_id=annonce.id,
        details=f"cible={type_cible}:{id_cible}",
    )
    notifier_groupe_cible(annonce)
    return annonce


def notifier_groupe_cible(annonce: Annonce) -> None:
    """Notification in-app + email au groupe cible (RB10)."""
    from apps.notifications.services import notifier

    for destinataire in destinataires_annonce(annonce):
        notifier(
            destinataire=destinataire,
            type_notification="ANNONCE",
            contenu=f"Annonce : {annonce.titre}",
            lien="/annonces",
            email=True,
            sujet=f"DocuWare — Annonce : {annonce.titre}",
        )


def destinataires_annonce(annonce):
    """Utilisateurs actifs ciblés par l'annonce (A6 : PUBLIC = tous)."""
    utilisateurs = Utilisateur.objects.filter(
        statut_compte=Utilisateur.StatutCompte.ACTIF
    ).exclude(id=annonce.auteur_id or 0)
    if annonce.type_cible == "PUBLIC":
        return utilisateurs
    if annonce.type_cible == "PROMOTION":
        return utilisateurs.filter(id_promotion_id=annonce.id_cible)
    if annonce.type_cible == "FILIERE":
        return utilisateurs.filter(id_promotion__filiere_id=annonce.id_cible)
    if annonce.type_cible == "DEPARTEMENT":
        return utilisateurs.filter(
            Q(id_departement_id=annonce.id_cible)
            | Q(id_promotion__filiere__departement_id=annonce.id_cible)
        )
    return Utilisateur.objects.none()


def annonces_visibles(utilisateur):
    """GET /annonces : publiques + ciblées sur l'utilisateur (A6)."""
    if utilisateur.id_promotion_id:
        filiere_id = utilisateur.id_promotion.filiere_id
        departement_id = utilisateur.id_promotion.filiere.departement_id
    else:
        filiere_id = None
        departement_id = utilisateur.id_departement_id
    conditions = Q(type_cible="PUBLIC")
    if utilisateur.id_promotion_id:
        conditions |= Q(type_cible="PROMOTION", id_cible=utilisateur.id_promotion_id)
    if filiere_id:
        conditions |= Q(type_cible="FILIERE", id_cible=filiere_id)
    if departement_id:
        conditions |= Q(type_cible="DEPARTEMENT", id_cible=departement_id)
    return Annonce.objects.filter(conditions)


def supprimer_annonce(annonce, acteur) -> None:
    """Admin : toutes ; auteur : les siennes (RB10)."""
    if (
        acteur.role != Utilisateur.Role.ADMINISTRATEUR
        and annonce.auteur_id != acteur.id
    ):
        raise ErreurMetier(
            "PERMISSION_REFUSEE",
            statut=403,
            message="Seul l'admin ou l'auteur peut supprimer une annonce.",
        )
    journaliser(
        "ANNONCE_SUPPRESSION",
        utilisateur=acteur,
        cible_type="ANNONCE",
        cible_id=annonce.id,
    )
    annonce.delete()
