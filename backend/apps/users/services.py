"""Services métier des comptes (RB1 inscription, RB2 rôles, RB11 suspension,
RB13 suppression de compte) — la logique vit ICI, les vues sont minces."""

import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner
from django.db.models import Q
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from apps.core.exceptions import ErreurMetier
from apps.core.services import journaliser, maintenant
from apps.users.models import (
    CodeVerification,
    PerimetreModerateur,
    Utilisateur,
)

SALT_JETON_REINIT = "docuware.reinitialisation"


# ------------------------------------------------------------------ RB1 : inscription
def deduire_role_matricule(matricule: str) -> str:
    """D19 : rôle déduit du format du matricule — jamais lu dans le payload.

    Formats configurables via MATRICULE_REGLES ; hors formats → 400
    VALIDATION_ERREUR / sous_code MATRICULE_NON_RECONNU.
    """
    for role, regex in settings.MATRICULE_REGLES.items():
        if re.fullmatch(regex, matricule):
            return role
    raise ErreurMetier(
        "VALIDATION_ERREUR",
        statut=400,
        message="Le matricule ne correspond à aucun format connu de l'ENSPD.",
        sous_code="MATRICULE_NON_RECONNU",
        erreurs={
            "matricule": ["Formats attendus : étudiant 24G00333, enseignant 0987654."]
        },
    )


def verifier_domaine_email(email: str) -> None:
    """Email institutionnel uniquement (RB1, P1) — liste EMAIL_DOMAINS."""
    domaine = email.rsplit("@", 1)[-1].lower()
    if domaine not in {d.lower() for d in settings.EMAIL_DOMAINS}:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Seules les adresses email institutionnelles sont acceptées.",
            erreurs={
                "email": [f"Domaine attendu : {', '.join(settings.EMAIL_DOMAINS)}."]
            },
        )


def creer_compte(donnees: dict) -> Utilisateur:
    """RB1 : création du compte statut EN_ATTENTE + envoi du code à 6 chiffres.

    - rôle FORCÉ depuis le format du matricule (jamais lu du payload — RB2) ;
    - id_promotion obligatoire pour un étudiant (A1) ; département déduit ;
    - email/matricule déjà pris → 409 CONFLIT neutre (sous_code
      EMAIL_OU_MATRICULE_PRIS — C3, pas d'énumération).
    """
    email = donnees["email"].strip().lower()
    matricule = donnees["matricule"].strip().upper()
    verifier_domaine_email(email)
    role = deduire_role_matricule(matricule)

    if Utilisateur.objects.filter(
        Q(email__iexact=email) | Q(matricule__iexact=matricule)
    ).exists():
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message=(
                "Cet email ou ce matricule est déjà utilisé. Utilisez la connexion "
                "ou la réinitialisation du mot de passe."
            ),
            sous_code="EMAIL_OU_MATRICULE_PRIS",
        )

    promotion = None
    departement = None
    if role == Utilisateur.Role.ETUDIANT:
        if not donnees.get("id_promotion"):
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                message="La promotion est obligatoire pour un étudiant.",
                erreurs={"id_promotion": ["Champ obligatoire pour un étudiant (A1)."]},
            )
        promotion = donnees["id_promotion"]
        departement = promotion.filiere.departement
    else:
        # Enseignant : id_promotion ignoré (D19) ; département facultatif
        departement = donnees.get("id_departement")

    utilisateur = Utilisateur.objects.create_user(
        matricule=matricule,
        email=email,
        nom=donnees["nom"],
        prenom=donnees["prenom"],
        password=donnees["mot_de_passe"],
        role=role,
        promotion=promotion,
        departement=departement,
    )
    utilisateur.statut_compte = Utilisateur.StatutCompte.EN_ATTENTE
    utilisateur.email_verifie = False
    utilisateur.save(update_fields=["statut_compte", "email_verifie"])

    emettre_code_verification(utilisateur)
    journaliser(
        "INSCRIPTION",
        utilisateur=utilisateur,
        cible_type="UTILISATEUR",
        cible_id=utilisateur.id,
        details=f"rôle déduit du matricule : {role}",
    )
    return utilisateur


# ------------------------------------------------- codes de vérification (RB1)
def emettre_code_verification(utilisateur: Utilisateur) -> None:
    """Génère un nouveau code (6 chiffres, 15 min) et l'envoie par email ;
    invalide les anciens codes non consommés du même email."""
    CodeVerification.objects.filter(
        email__iexact=utilisateur.email, consomme=False
    ).update(consomme=True)
    code = f"{secrets.randbelow(1000000):06d}"
    CodeVerification.objects.create(
        email=utilisateur.email,
        code=code,
        expiration=maintenant()
        + timedelta(seconds=settings.CODE_VERIFICATION_SECONDES),
    )
    from apps.notifications.services import envoyer_email

    envoyer_email(
        destinataire_email=utilisateur.email,
        sujet="DocuWare — Code de vérification de votre compte",
        corps=(
            f"Bonjour {utilisateur.prenom} {utilisateur.nom},\n\n"
            f"Votre code de vérification est : {code}\n"
            "Il est valable 15 minutes et peut être saisi 5 fois maximum.\n\n"
            "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n"
            "DocuWare — ENSPD"
        ),
    )


def verifier_email(email: str, code: str) -> None:
    """Vérifie le code et active le compte (RB1) — sous-codes CODE_INVALIDE /
    CODE_EXPIRE / CODE_TENTATIVES_EPUISEES."""
    email = (email or "").strip().lower()
    enregistrement = (
        CodeVerification.objects.filter(email__iexact=email, consomme=False)
        .order_by("-date_creation")
        .first()
    )
    if enregistrement is None:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Aucun code actif pour cet email. Demandez un nouveau code.",
        )

    if enregistrement.tentatives >= settings.CODE_TENTATIVES_MAX:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Trop de tentatives sur ce code. Demandez un nouveau code.",
            sous_code="CODE_TENTATIVES_EPUISEES",
        )

    if maintenant() > enregistrement.expiration:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Ce code a expiré (15 minutes). Demandez un nouveau code.",
            sous_code="CODE_EXPIRE",
        )

    if (code or "").strip() != enregistrement.code:
        enregistrement.tentatives += 1
        enregistrement.save(update_fields=["tentatives"])
        if enregistrement.tentatives >= settings.CODE_TENTATIVES_MAX:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                message="Trop de tentatives sur ce code. Demandez un nouveau code.",
                sous_code="CODE_TENTATIVES_EPUISEES",
            )
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Code incorrect. Vérifiez le code reçu par email.",
            sous_code="CODE_INVALIDE",
            erreurs={"code": ["Code incorrect."]},
        )

    utilisateur = Utilisateur.objects.filter(email__iexact=email).first()
    if utilisateur is None:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Aucun compte en attente pour cet email.",
        )
    enregistrement.consomme = True
    enregistrement.save(update_fields=["consomme"])
    utilisateur.statut_compte = Utilisateur.StatutCompte.ACTIF
    utilisateur.email_verifie = True
    utilisateur.save(update_fields=["statut_compte", "email_verifie"])
    journaliser(
        "VERIFICATION_EMAIL",
        utilisateur=utilisateur,
        cible_type="UTILISATEUR",
        cible_id=utilisateur.id,
    )


def renvoyer_code(email: str) -> None:
    """RB1 : renvoi throttlé (1/60 s au niveau de la vue) — réponse neutre
    pour ne pas révéler l'existence d'un compte (C2/C3)."""
    utilisateur = Utilisateur.objects.filter(
        email__iexact=(email or "").strip().lower()
    ).first()
    if utilisateur and utilisateur.statut_compte == Utilisateur.StatutCompte.EN_ATTENTE:
        emettre_code_verification(utilisateur)


# ------------------------------------------------------------------ connexion
def authentifier(identifiant: str, mot_de_passe: str) -> Utilisateur:
    """Contrôle identifiant (email OU matricule) + mot de passe (C2 : message
    identique pour inconnu et mauvais mot de passe), statut du compte."""
    identifiant = (identifiant or "").strip()
    utilisateur = Utilisateur.objects.filter(
        Q(email__iexact=identifiant) | Q(matricule__iexact=identifiant)
    ).first()
    if utilisateur is None or not utilisateur.check_password(mot_de_passe or ""):
        journaliser(
            "CONNEXION_ECHEC",
            cible_type="UTILISATEUR",
            details=f"identifiant={identifiant[:64]}",
        )
        raise ErreurMetier(
            "IDENTIFIANTS_INVALIDES",
            statut=401,
            message="Identifiant ou mot de passe incorrect.",
        )
    if utilisateur.statut_compte == Utilisateur.StatutCompte.EN_ATTENTE:
        raise ErreurMetier(
            "EMAIL_NON_VERIFIE",
            statut=403,
            message=(
                "Votre adresse email n'est pas encore vérifiée. Demandez un nouveau code."
            ),
        )
    if utilisateur.statut_compte == Utilisateur.StatutCompte.SUSPENDU:
        raise ErreurMetier(
            "COMPTE_SUSPENDU", statut=403, message="Ce compte est suspendu."
        )
    journaliser(
        "CONNEXION_REUSSIE",
        utilisateur=utilisateur,
        cible_type="UTILISATEUR",
        cible_id=utilisateur.id,
    )
    return utilisateur


def revoquer_jetons_utilisateur(utilisateur: Utilisateur) -> None:
    """C4/RB13 : blacklist de TOUS les refresh tokens du compte."""
    for jeton in OutstandingToken.objects.filter(user=utilisateur):
        BlacklistedToken.objects.get_or_create(token=jeton)


def emettre_jetons(utilisateur: Utilisateur) -> dict:
    """Access 15 min + refresh 7 j avec claims personnalisés (rôle, matricule)."""
    from rest_framework_simplejwt.tokens import RefreshToken

    jeton = RefreshToken.for_user(utilisateur)
    jeton["role"] = utilisateur.role
    jeton["matricule"] = utilisateur.matricule
    return {"access": str(jeton.access_token), "refresh": str(jeton)}


# ------------------------------------------- mot de passe oubli / réinitialisation
def jeton_reinitialisation(utilisateur: Utilisateur) -> str:
    return TimestampSigner(salt=SALT_JETON_REINIT).sign(f"reinit:{utilisateur.id}")


def oubli_mot_de_passe(email: str) -> None:
    """Envoie un lien signé (1 h) vers la page du front — réponse neutre (C2/C3)."""
    utilisateur = Utilisateur.objects.filter(
        email__iexact=(email or "").strip().lower()
    ).first()
    if utilisateur is None:
        return
    jeton = jeton_reinitialisation(utilisateur)
    lien = f"{settings.URL_FRONT}/reinitialisation-mot-de-passe?jeton={jeton}"
    from apps.notifications.services import envoyer_email

    envoyer_email(
        destinataire_email=utilisateur.email,
        sujet="DocuWare — Réinitialisation de votre mot de passe",
        corps=(
            f"Bonjour {utilisateur.prenom} {utilisateur.nom},\n\n"
            "Pour réinitialiser votre mot de passe, ouvrez le lien ci-dessous "
            "(valable 1 heure) :\n"
            f"{lien}\n\n"
            "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n"
            "DocuWare — ENSPD"
        ),
    )
    journaliser(
        "MOT_DE_PASSE_OUBLI",
        utilisateur=utilisateur,
        cible_type="UTILISATEUR",
        cible_id=utilisateur.id,
    )


def reinitialiser_mot_de_passe(jeton: str, nouveau_mot_de_passe: str) -> None:
    """Vérifie le jeton signé (1 h), applique la nouvelle politique de mot de
    passe et invalide toutes les sessions (blacklist des refresh — C4)."""
    signataire = TimestampSigner(salt=SALT_JETON_REINIT)
    try:
        valeur = signataire.unsign(jeton, max_age=settings.JETON_REINIT_SECONDES)
    except SignatureExpired:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Le lien de réinitialisation a expiré (1 heure). Refaites une demande.",
        )
    except BadSignature:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Jeton de réinitialisation invalide.",
        )
    _, id_utilisateur = valeur.rsplit(":", 1)
    utilisateur = Utilisateur.objects.filter(id=id_utilisateur).first()
    if utilisateur is None:
        raise ErreurMetier(
            "VALIDATION_ERREUR", statut=400, message="Compte introuvable pour ce jeton."
        )
    valider_mot_de_passe(nouveau_mot_de_passe, utilisateur)
    utilisateur.set_password(nouveau_mot_de_passe)
    utilisateur.save(update_fields=["password"])
    revoquer_jetons_utilisateur(utilisateur)
    journaliser(
        "MOT_DE_PASSE_REINIT",
        utilisateur=utilisateur,
        cible_type="UTILISATEUR",
        cible_id=utilisateur.id,
    )


def valider_mot_de_passe(mot_de_passe: str, utilisateur=None) -> None:
    """Applique AUTH_PASSWORD_VALIDATORS (8-72, complexité §2.11)."""
    from django.contrib.auth.password_validation import validate_password

    try:
        validate_password(mot_de_passe, user=utilisateur)
    except ValidationError as erreur:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Le mot de passe ne respecte pas la politique de sécurité.",
            erreurs={"nouveau_mot_de_passe": list(erreur.messages)},
        )


def changer_mot_de_passe(utilisateur: Utilisateur, ancien: str, nouveau: str) -> None:
    """PATCH /auth/mot-de-passe — vérifie l'ancien, invalide les sessions."""
    if not utilisateur.check_password(ancien or ""):
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="L'ancien mot de passe est incorrect.",
            erreurs={"ancien_mot_de_passe": ["Incorrect."]},
        )
    valider_mot_de_passe(nouveau, utilisateur)
    utilisateur.set_password(nouveau)
    utilisateur.save(update_fields=["password"])
    revoquer_jetons_utilisateur(utilisateur)
    journaliser(
        "MOT_DE_PASSE_CHANGE",
        utilisateur=utilisateur,
        cible_type="UTILISATEUR",
        cible_id=utilisateur.id,
    )


# ------------------------------------------------- RB2 : administration des comptes
def modifier_utilisateur(
    acteur: Utilisateur, cible: Utilisateur, donnees: dict
) -> Utilisateur:
    """PATCH /utilisateurs/{id} — réservé ADMIN (permission de la vue) :
    rôle, statut_compte (suspension/reactivation C4), infos et changement de
    promotion d'un étudiant en cours d'année (A1)."""
    role = donnees.get("role")
    statut = donnees.get("statut_compte")

    if role and role != cible.role:
        if (
            cible.role == Utilisateur.Role.ADMINISTRATEUR
            and role != Utilisateur.Role.ADMINISTRATEUR
            and _nombre_admins() <= 1
        ):
            raise ErreurMetier(
                "CONFLIT",
                statut=409,
                message="Impossible de retirer le rôle du dernier administrateur.",
            )
        cible.role = role
        cible.save(update_fields=["role", "is_staff"])

    if statut and statut != cible.statut_compte:
        if statut == Utilisateur.StatutCompte.SUSPENDU:
            suspendre_compte(
                cible, acteur=acteur, motif="Suspension par l'administrateur."
            )
        elif (
            statut == Utilisateur.StatutCompte.ACTIF
            and cible.statut_compte == Utilisateur.StatutCompte.SUSPENDU
        ):
            reactivation_compte(cible, acteur)

    if donnees.get("nom"):
        cible.nom = donnees["nom"]
    if donnees.get("prenom"):
        cible.prenom = donnees["prenom"]
    if "id_promotion" in donnees:
        promotion = donnees.get("id_promotion")
        cible.id_promotion = promotion
        if promotion is not None:
            cible.id_departement = promotion.filiere.departement
    if "id_departement" in donnees:
        cible.id_departement = donnees.get("id_departement")
    cible.save()
    journaliser(
        "MODIFICATION_UTILISATEUR",
        utilisateur=acteur,
        cible_type="UTILISATEUR",
        cible_id=cible.id,
        details=f"champs={sorted(donnees.keys())}",
    )
    return cible


def reactivation_compte(cible: Utilisateur, acteur) -> None:
    """C4 : réactivation par l'admin — le compteur d'avertissements repasse à 0."""
    cible.statut_compte = Utilisateur.StatutCompte.ACTIF
    cible.nombre_avertissements = 0
    cible.save(update_fields=["statut_compte", "nombre_avertissements"])
    journaliser(
        "REACTIVATION_COMPTE",
        utilisateur=acteur,
        cible_type="UTILISATEUR",
        cible_id=cible.id,
        details="compteur d'avertissements remis à zéro",
    )
    from apps.notifications.services import notifier

    notifier(
        destinataire=cible,
        type_notification="COMPTE_SUSPENDU",
        contenu="Votre compte a été réactivé par l'administration. Votre compteur d'avertissements a été remis à zéro.",
        email=True,
        sujet="DocuWare — Réactivation de votre compte",
    )


def suspendre_compte(cible: Utilisateur, *, acteur=None, motif: str) -> None:
    """RB11/C4 : suspension — blacklist de tous les refresh tokens, notification
    COMPTE_SUSPENDU, tracé au journal (aucun type de requête SUSPENSION — D5)."""
    if cible.statut_compte == Utilisateur.StatutCompte.SUSPENDU:
        return
    cible.statut_compte = Utilisateur.StatutCompte.SUSPENDU
    cible.save(update_fields=["statut_compte"])
    revoquer_jetons_utilisateur(cible)
    journaliser(
        "SUSPENSION_COMPTE",
        utilisateur=acteur,
        cible_type="UTILISATEUR",
        cible_id=cible.id,
        details=f"motif={motif}",
    )
    from apps.notifications.services import notifier

    notifier(
        destinataire=cible,
        type_notification="COMPTE_SUSPENDU",
        contenu=f"Votre compte a été suspendu. Motif : {motif}",
        email=True,
        sujet="DocuWare — Votre compte est suspendu",
    )


def _nombre_admins() -> int:
    return Utilisateur.objects.filter(role=Utilisateur.Role.ADMINISTRATEUR).count()


# ------------------------------------------------- RB12 : anonymisation (requête admin)
def anonymiser_utilisateur(cible: Utilisateur, acteur=None, motif: str = "") -> None:
    """SUPPRESSION_COMPTE (décision admin) : anonymisation + désactivation ;
    jetons révoqués, tout est tracé (RB12)."""
    cible.nom = f"Anonyme-{cible.id}"
    cible.prenom = "Compte supprimé"
    cible.email = f"anonyme-{cible.id}@anonymise.docuware"
    cible.matricule = f"ANON-{cible.id}"
    cible.statut_compte = Utilisateur.StatutCompte.SUSPENDU
    cible.email_verifie = False
    cible.set_password(secrets.token_urlsafe(24))
    cible.id_promotion = None
    cible.save(
        update_fields=[
            "nom",
            "prenom",
            "email",
            "matricule",
            "statut_compte",
            "email_verifie",
            "password",
            "id_promotion",
        ]
    )
    revoquer_jetons_utilisateur(cible)
    journaliser(
        "ANONYMISATION_COMPTE",
        utilisateur=acteur,
        cible_type="UTILISATEUR",
        cible_id=cible.id,
        details=f"motif={motif}" if motif else "décision de requête",
    )


# ------------------------------------------------- RB13 : suppression de compte
def supprimer_compte_definitivement(cible: Utilisateur, acteur=None) -> None:
    """RB13 : suppression du compte —
    - anonymisation de l'auteur sur les documents valides conservés ;
    - suppression des dépôts EN_ATTENTE (fichiers inclus) ;
    - revoke des tokens ; tracé au journal."""
    from apps.core.stockage import obtenir_stockage
    from apps.documents.models import Document, VersionDocument

    if cible.role == Utilisateur.Role.ADMINISTRATEUR and _nombre_admins() <= 1:
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message="Impossible de supprimer le dernier administrateur.",
        )

    stockage = obtenir_stockage()

    # 1) Dépôts EN_ATTENTE du compte → suppression complète (document + fichiers)
    for document in Document.objects.filter(
        id_auteur=cible, statut="EN_ATTENTE"
    ).iterator():
        for version in document.versions.all():
            stockage.supprimer(version.chemin_fichier)
        document.delete()

    # 2) Anonymisation de l'auteur sur les documents conservés (VALIDE/ARCHIVE)
    Document.objects.filter(id_auteur=cible).update(id_auteur=None)
    VersionDocument.objects.filter(id_auteur=cible).update(id_auteur=None)

    # 3) Périmètres de modération du compte
    PerimetreModerateur.objects.filter(utilisateur=cible).delete()

    # 4) Revoke des tokens AVANT suppression (les Outstanding sont liés au user)
    revoquer_jetons_utilisateur(cible)

    id_cible = cible.id
    cible.delete()
    journaliser(
        "SUPPRESSION_COMPTE",
        utilisateur=acteur,
        cible_type="UTILISATEUR",
        cible_id=id_cible,
        details="anonymisation des documents valides, dépôts en attente supprimés",
    )


# --------------------------------------------- helper utilisé par notifications/cron
def moderateurs_du_document(document):
    """Modérateurs dont le périmètre couvre le document (A7) — utilisé pour
    les notifications de dépôt et les relances."""
    from apps.academic.services import perimetres_du_document

    conditions = Q()
    for type_perimetre, id_cible in perimetres_du_document(document):
        conditions |= Q(
            perimetres__type_perimetre=type_perimetre, perimetres__id_cible=id_cible
        )
    if not conditions:
        return Utilisateur.objects.none()
    return Utilisateur.objects.filter(
        conditions, role=Utilisateur.Role.MODERATEUR
    ).distinct()
