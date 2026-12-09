"""Services métier des documents — TOUTE la logique vit ici (RB3 à RB8, A4, A5,
B3). Les vues valident, appellent ces services et répondent."""

import hashlib
import re
import uuid
from datetime import timedelta
from io import BytesIO

from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from django.db.models import Max

from apps.academic.services import perimetres_du_document
from apps.core.choices import StatutDocument, Visibilite
from apps.core.exceptions import ErreurMetier
from apps.core.services import formater_heure_douala, journaliser, maintenant
from apps.core.stockage import obtenir_stockage
from apps.documents.models import Document, DocumentAcces, Validation, VersionDocument

MAGIQUES_TEXTE = {"txt"}
EXTENSIONS_DANGEREUSES = {
    "exe",
    "bat",
    "cmd",
    "com",
    "sh",
    "js",
    "jar",
    "php",
    "py",
    "dll",
    "msi",
    "scr",
}

ORDRE_VISIBILITE = {  # du plus ouvert au plus restrictif (A5 : restrictive uniquement)
    Visibilite.PUBLIC: 0,
    Visibilite.DEPARTEMENT: 1,
    Visibilite.FILIERE: 2,
    Visibilite.PROMOTION: 3,
    Visibilite.RESTREINT: 4,
}


# ----------------------------------------------------------------- RB3 : fichier
def verifier_et_lire_fichier(
    fichier: UploadedFile, type_document
) -> tuple[bytes, str, str]:
    """Contrôles serveur du dépôt (RB3/B2) :
    taille ≤ 18 Mo, fichier non vide, extension + MIME selon REGLE_TYPE_EXTENSION,
    signature réelle (préfixe PDF / Pillow / ZIP / OLE), nom sans double extension
    malveillante. Retourne (contenu, sha256, extension)."""
    if fichier is None or not fichier.name:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            erreurs={"fichier": ["Fichier manquant."]},
        )

    contenu = fichier.read()
    if len(contenu) == 0:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            erreurs={"fichier": ["Fichier vide (0 octet) refusé."]},
        )
    if len(contenu) > settings.FICHIER_TAILLE_MAX:
        raise ErreurMetier(
            "FICHIER_TROP_GRAND",
            statut=413,
            message="Le fichier dépasse la taille maximale autorisée (18 Mo).",
        )

    nom = fichier.name.rsplit("/", 1)[-1].rsplit("\\", 1)[-1]
    parties = [p for p in nom.split(".") if p]
    if len(parties) < 2:
        raise ErreurMetier(
            "EXTENSION_REFUSEE",
            statut=415,
            message="Le fichier doit porter une extension.",
            erreurs={"fichier": ["Extension manquante."]},
        )
    extension = parties[-1].lower()
    if any(p.lower() in EXTENSIONS_DANGEREUSES for p in parties[1:]):
        raise ErreurMetier(
            "EXTENSION_REFUSEE",
            statut=415,
            message="Nom de fichier suspect (double extension) refusé.",
            erreurs={
                "fichier": ["Les doubles extensions (ex. .pdf.exe) sont refusées."]
            },
        )

    from apps.academic.models import RegleTypeExtension

    regle = RegleTypeExtension.objects.filter(
        type_document=type_document, extension__code=extension
    ).first()
    if regle is None:
        raise ErreurMetier(
            "EXTENSION_REFUSEE",
            statut=415,
            message=(
                f"L'extension .{extension} n'est pas autorisée pour le type « {type_document.libelle} »."
            ),
            erreurs={"fichier": ["Extension non autorisée pour ce type de document."]},
        )

    mime = (fichier.content_type or "").split(";")[0].strip().lower()
    if (
        mime
        and mime not in {"application/octet-stream"}
        and mime != regle.extension.mime_type
    ):
        raise ErreurMetier(
            "EXTENSION_REFUSEE",
            statut=415,
            message="Le type MIME du fichier ne correspond pas à son extension.",
            erreurs={"fichier": ["MIME refusé pour ce type de document."]},
        )

    verifier_signature(contenu, extension, regle.extension.mime_type)

    sha256 = hashlib.sha256(contenu).hexdigest()
    return contenu, sha256, extension


def verifier_signature(contenu: bytes, extension: str, mime_attendu: str) -> None:
    """Signature réelle du fichier (RB3) : jamais d'exécution du contenu."""
    if extension == "pdf":
        if not contenu.startswith(b"%PDF-"):
            raise _erreur_signature("PDF")
        return
    if extension in {"png", "jpg", "jpeg"}:
        from PIL import Image

        try:
            image = Image.open(BytesIO(contenu))
            image.verify()
        except Exception:
            raise _erreur_signature("image")
        return
    if extension in {"docx", "pptx", "xlsx"}:
        if not contenu.startswith(b"PK\x03\x04"):
            raise _erreur_signature("document Office")
        return
    if extension == "doc":
        if not contenu.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
            raise _erreur_signature("document Word ancien")
        return
    if extension == "txt":
        try:
            contenu.decode("utf-8", errors="strict")
        except UnicodeDecodeError:
            raise _erreur_signature("texte")


def _erreur_signature(genre: str) -> ErreurMetier:
    return ErreurMetier(
        "EXTENSION_REFUSEE",
        statut=415,
        message=f"Le contenu du fichier ne correspond pas au format déclaré ({genre}).",
        erreurs={"fichier": ["Signature de fichier invalide."]},
    )


def generer_cle_stockage(id_document: int, extension: str) -> str:
    """Clé générée par le serveur — le nom original n'est JAMAIS conservé (RB3)."""
    return f"versions/{id_document}/{uuid.uuid4().hex}.{extension}"


def verifier_doublon(auteur, hash_sha256: str) -> None:
    """Doublon identique par auteur → 409 CONFLIT / DOUBLON_FICHIER (§2.6)."""
    if VersionDocument.objects.filter(
        id_auteur=auteur, hash_sha256=hash_sha256
    ).exists():
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message="Un document identique existe déjà dans vos dépôts.",
            sous_code="DOUBLON_FICHIER",
            erreurs={
                "fichier": [
                    "Empreinte SHA-256 identique à un document déjà déposé par vous."
                ]
            },
        )


def verifier_rattachement(donnees: dict) -> None:
    """Rattachement par visibilité (A7) + cohérence module/filière + année."""
    visibilite = donnees.get("visibilite")
    promotion = donnees.get("id_promotion")
    departement = donnees.get("id_departement")
    if visibilite in {"PROMOTION", "FILIERE"} and promotion is None:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Le rattachement à une promotion est obligatoire pour cette visibilité.",
            erreurs={
                "id_promotion": ["Obligatoire pour visibilité PROMOTION/FILIERE."]
            },
        )
    if visibilite in {"DEPARTEMENT", "PUBLIC"} and departement is None:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Le rattachement à un département est obligatoire pour cette visibilité.",
            erreurs={
                "id_departement": ["Obligatoire pour visibilité DEPARTEMENT/PUBLIC."]
            },
        )
    if visibilite == Visibilite.RESTREINT and not donnees.get("destinataires"):
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Les destinataires nommés sont obligatoires pour la visibilité RESTREINT.",
            erreurs={
                "destinataires": ["Champ obligatoire pour visibilité RESTREINT (A2)."]
            },
        )
    module = donnees.get("id_module")
    if module and promotion and module.filiere_id != promotion.filiere_id:
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="Le module sélectionné n'appartient pas à la filière de la promotion.",
            erreurs={"id_module": ["Module hors filière."]},
        )
    annee = donnees.get("annee_academique") or ""
    if not re.fullmatch(r"\d{4}-\d{4}", annee):
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            message="L'année académique doit suivre le format 2026-2027.",
            erreurs={"annee_academique": ["Format attendu : 2026-2027."]},
        )


def enregistrer_destinataires(document: Document, destinataires_ids) -> None:
    """Visibilité RESTREINT (A2) : destinataires nommés dans DOCUMENT_ACCES."""
    DocumentAcces.objects.filter(id_document=document).delete()
    if not destinataires_ids:
        return
    from apps.users.models import Utilisateur

    utilisateurs = Utilisateur.objects.filter(id__in=destinataires_ids)
    trouves = set(utilisateurs.values_list("id", flat=True))
    manquants = [i for i in destinataires_ids if i not in trouves]
    if manquants:
        raise ErreurMetier(
            "INTROUVABLE",
            statut=404,
            message="Destinataire inconnu pour la visibilité RESTREINT.",
            erreurs={
                "destinataires": [f"Utilisateur {i} introuvable." for i in manquants]
            },
        )
    DocumentAcces.objects.bulk_create(
        [DocumentAcces(id_document=document, id_utilisateur=u) for u in utilisateurs]
    )


# ----------------------------------------------------------------- RB3/RB4 : dépôt
def creer_document(auteur, donnees: dict, fichier: UploadedFile) -> Document:
    """POST /documents — dépôt complet (RB3) + circuit de publication (RB4)."""
    verifier_rattachement(donnees)
    type_document = donnees["id_type"]
    contenu, hash_sha256, extension = verifier_et_lire_fichier(fichier, type_document)

    verifier_doublon(auteur, hash_sha256)

    statut_initial = StatutDocument.EN_ATTENTE
    enseignant_plus = auteur.role in {"ENSEIGNANT", "MODERATEUR", "ADMINISTRATEUR"}
    if enseignant_plus:
        statut_initial = (
            StatutDocument.VALIDE
        )  # publication directe enseignant (RB4/D5)

    document = Document.objects.create(
        titre=donnees["titre"],
        description=donnees.get("description", ""),
        statut=statut_initial,
        visibilite=donnees["visibilite"],
        origine="IMPORT",
        annee_academique=donnees["annee_academique"],
        id_type=type_document,
        id_promotion=donnees.get("id_promotion"),
        id_module=donnees.get("id_module"),
        id_departement=donnees.get("id_departement"),
        id_auteur=auteur,
    )

    cle = generer_cle_stockage(document.id, extension)
    obtenir_stockage().enregistrer(contenu, cle)
    version = VersionDocument.objects.create(
        numero_version=1,
        chemin_fichier=cle,
        hash_sha256=hash_sha256,
        taille_octets=len(contenu),
        commentaire=donnees.get("commentaire_version", ""),
        statut=statut_initial,
        id_document=document,
        id_auteur=auteur,
    )
    if statut_initial == StatutDocument.VALIDE:
        document.id_version_courante = version
    if donnees.get("visibilite") == Visibilite.RESTREINT:
        enregistrer_destinataires(document, donnees.get("destinataires") or [])
    document.save()

    journaliser(
        "DOCUMENT_DEPOT",
        utilisateur=auteur,
        cible_type="DOCUMENT",
        cible_id=document.id,
        details=f"version=1 ; taille={len(contenu)} ; statut={statut_initial}",
    )

    if statut_initial == StatutDocument.VALIDE:
        publier_document(document, publication_directe=True)
    else:
        notifier_moderateurs_nouveau_depot(document)
    return document


def ajouter_version(
    document: Document, auteur, fichier: UploadedFile, commentaire: str
) -> VersionDocument:
    """POST /documents/{id}/versions — toute modification de fichier repasse le
    circuit (RB8). Sur document VALIDE : la version reste EN_ATTENTE sans changer
    la version courante (A4). Redépôt fermé au 3e rejet consécutif (D6)."""
    if document.id_auteur_id != auteur.id:
        raise ErreurMetier(
            "PERMISSION_REFUSEE",
            statut=403,
            message="Seul l'auteur peut déposer une nouvelle version.",
        )
    if (
        document.statut in {"REJETE", "EN_ATTENTE"}
        and document.nombre_rejets_consecutifs >= 3
    ):
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message="Redépôt fermé : trois rejets consécutifs sur ce document.",
            sous_code="REDEPOT_FERME",
        )

    contenu, hash_sha256, extension = verifier_et_lire_fichier(
        fichier, document.id_type
    )
    verifier_doublon(auteur, hash_sha256)

    numero_suivant = (
        document.versions.aggregate(m=Max("numero_version"))["m"] or 0
    ) + 1

    enseignant_plus = auteur.role in {"ENSEIGNANT", "MODERATEUR", "ADMINISTRATEUR"}
    statut_version = (
        StatutDocument.VALIDE if enseignant_plus else StatutDocument.EN_ATTENTE
    )

    cle = generer_cle_stockage(document.id, extension)
    obtenir_stockage().enregistrer(contenu, cle)
    version = VersionDocument.objects.create(
        numero_version=numero_suivant,
        chemin_fichier=cle,
        hash_sha256=hash_sha256,
        taille_octets=len(contenu),
        commentaire=commentaire or "",
        statut=statut_version,
        id_document=document,
        id_auteur=auteur,
    )

    annule_fenetre = document.statut == StatutDocument.REJETE
    if annule_fenetre:
        # RB5 : le redépôt annule la fenêtre de 48 h et repasse EN_ATTENTE
        document.statut = StatutDocument.EN_ATTENTE
        document.date_expiration_rejet = None

    if statut_version == StatutDocument.VALIDE:
        document.id_version_courante = version
        document.statut = StatutDocument.VALIDE
        document.date_expiration_rejet = None
        document.nombre_rejets_consecutifs = 0
    document.save()

    journaliser(
        "VERSION_DEPOT",
        utilisateur=auteur,
        cible_type="VERSION_DOCUMENT",
        cible_id=version.id,
        details=f"document={document.id} ; version={version.numero_version}",
    )

    if statut_version == StatutDocument.VALIDE:
        publier_document(document, publication_directe=True)
    else:
        notifier_moderateurs_nouveau_depot(document)
    return version


# ------------------------------------------------------------- RB4 : publication
def publier_document(document: Document, publication_directe: bool = False) -> None:
    """Publication selon visibilité : notification in-app + email (NOUVEAU_DOCUMENT)
    au périmètre cible ; les liens pointent vers la page FRONT (B3)."""
    from apps.notifications.services import destinataires_publication, notifier

    document.statut = StatutDocument.VALIDE
    document.date_expiration_rejet = None
    document.save(update_fields=["statut", "date_expiration_rejet", "date_mise_a_jour"])

    mention = " (publication directe enseignant)" if publication_directe else ""
    for destinataire in destinataires_publication(document):
        notifier(
            destinataire=destinataire,
            type_notification="NOUVEAU_DOCUMENT",
            contenu=(
                "Nouveau document {0} : « {1} » (visibilité {2}).".format(
                    mention or "", document.titre, document.visibilite
                )
            ),
            lien=f"/documents/{document.id}",
            email=True,
            sujet="DocuWare — Nouveau document dans votre périmètre",
        )
    journaliser(
        "DOCUMENT_PUBLICATION",
        cible_type="DOCUMENT",
        cible_id=document.id,
        details=f"visibilite={document.visibilite}{mention}",
    )


def notifier_moderateurs_nouveau_depot(document: Document) -> None:
    """Dépôt étudiant → notification aux modérateurs du périmètre cible (RB4)."""
    from apps.notifications.services import notifier
    from apps.users.services import moderateurs_du_document

    for moderateur in moderateurs_du_document(document):
        notifier(
            destinataire=moderateur,
            type_notification="NOUVEAU_DOCUMENT",
            contenu=(
                "Nouveau dépôt à valider : « {0} » déposé par {1} {2}.".format(
                    document.titre,
                    document.id_auteur.prenom if document.id_auteur else "—",
                    document.id_auteur.nom if document.id_auteur else "",
                )
            ),
            lien="/validation/bannette",
            email=True,
            sujet="DocuWare — Nouveau dépôt en attente de validation",
        )


# ------------------------------------------------------------- RB5 : rejet 48 h
def decision_version(
    version: VersionDocument, moderateur, decision: str, motif: str
) -> Validation:
    """POST /versions/{id}/decision — modérateur DU PÉRIMÈTRE (ou admin) uniquement."""
    document = version.id_document
    verifier_perimetre_moderation(moderateur, document)

    if version.statut != StatutDocument.EN_ATTENTE:
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message="Une décision a déjà été rendue sur cette version.",
            sous_code="VERSION_DEJA_TRAITEE",
        )

    validation = Validation.objects.create(
        decision=decision,
        motif=motif or "",
        id_version=version,
        id_moderateur=moderateur,
    )

    if decision == "REJETE":
        rejeter_version(version, motif)
    else:
        valider_version(version)
    return validation


def verifier_perimetre_moderation(moderateur, document: Document) -> None:
    """Le modérateur ne décide QUE dans son périmètre (RB4) — admin passe."""
    if moderateur.role == "ADMINISTRATEUR":
        return
    perimetres_moderateur = {
        (p.type_perimetre, p.id_cible) for p in moderateur.perimetres.all()
    }
    if not perimetres_moderateur & perimetres_du_document(document):
        raise ErreurMetier(
            "PERMISSION_REFUSEE",
            statut=403,
            message="Ce document ne relève pas de votre périmètre de modération.",
        )


def rejeter_version(version: VersionDocument, motif: str) -> None:
    document = version.id_document
    version.statut = StatutDocument.REJETE
    version.save(update_fields=["statut"])

    expire_le = maintenant() + timedelta(hours=48)
    if document.statut in {StatutDocument.EN_ATTENTE, StatutDocument.REJETE}:
        # circuit initial : le DOCUMENT porte la fenêtre et le compteur (D6/I1)
        document.statut = StatutDocument.REJETE
        document.date_expiration_rejet = expire_le
        document.nombre_rejets_consecutifs += 1
        document.save(
            update_fields=[
                "statut",
                "date_expiration_rejet",
                "nombre_rejets_consecutifs",
                "date_mise_a_jour",
            ]
        )
    else:
        # A4 : nouvelle version d'un document VALIDE — la fenêtre porte sur la
        # VERSION seule ; le document VALIDE n'est jamais affecté.
        version.date_expiration_rejet = expire_le
        version.save(update_fields=["date_expiration_rejet"])

    journaliser(
        "VERSION_DECISION",
        cible_type="VERSION_DOCUMENT",
        cible_id=version.id,
        details=f"décision=REJETE ; document={document.id}",
    )
    from apps.notifications.services import notifier

    if document.id_auteur:
        notifier(
            destinataire=document.id_auteur,
            type_notification="DEPOT_REJETE",
            contenu=(
                "Votre document « {0} » a été rejeté : {1}. Vous pouvez corriger ou "
                "contester jusqu'au {2}.".format(
                    document.titre,
                    motif or "(motif non précisé)",
                    formater_heure_douala(expire_le),
                )
            ),
            lien=f"/documents/{document.id}",
            email=True,
            sujet="DocuWare — Dépôt rejeté (48 h pour corriger ou contester)",
        )


def valider_version(version: VersionDocument) -> None:
    document = version.id_document
    version.statut = StatutDocument.VALIDE
    version.date_expiration_rejet = None
    version.save(update_fields=["statut", "date_expiration_rejet"])
    document.id_version_courante = version
    document.nombre_rejets_consecutifs = 0  # A4 : remis à 0 à chaque validation
    document.statut = StatutDocument.VALIDE
    document.date_expiration_rejet = None
    document.save(
        update_fields=[
            "id_version_courante",
            "statut",
            "date_expiration_rejet",
            "nombre_rejets_consecutifs",
            "date_mise_a_jour",
        ]
    )
    journaliser(
        "VERSION_DECISION",
        cible_type="VERSION_DOCUMENT",
        cible_id=version.id,
        details=f"décision=VALIDE ; document={document.id}",
    )
    from apps.notifications.services import notifier

    if document.id_auteur:
        notifier(
            destinataire=document.id_auteur,
            type_notification="DEPOT_VALIDE",
            contenu=f"Votre document « {document.titre} » a été validé et publié (visibilité {document.visibilite}).",
            lien=f"/documents/{document.id}",
            email=True,
            sujet="DocuWare — Dépôt validé",
        )
    publier_document(document)


# ------------------------------------------------------------- RB6 : accès
def verifier_acces_document(utilisateur, document: Document) -> bool:
    """Matrice rôle × visibilité (RB6) — contrôle AVANT lecture, modification,
    suppression, téléchargement."""
    if utilisateur is None:
        return False
    role = utilisateur.role
    est_auteur = document.id_auteur_id == utilisateur.id

    if role == "ADMINISTRATEUR":
        return True
    if est_auteur:
        # L'auteur a toujours accès à ses propres dépôts (lecture, versions,
        # téléchargement) quel que soit le statut ou la visibilité.
        return True

    # Un document non validé (EN_ATTENTE/REJETE) n'est visible que par son
    # auteur, les modérateurs de son périmètre et l'admin.
    if document.statut in {StatutDocument.EN_ATTENTE, StatutDocument.REJETE}:
        return est_auteur or (
            role == "MODERATEUR" and _couvre_perimetre(utilisateur, document)
        )

    visibilite = document.visibilite

    if visibilite == Visibilite.RESTREINT:
        return (
            role == "ADMINISTRATEUR"
            or DocumentAcces.objects.filter(
                id_document=document, id_utilisateur=utilisateur
            ).exists()
        )

    if role == "ENSEIGNANT":
        return True  # tout sauf RESTREINT hors cible (RB6)

    if role == "MODERATEUR":
        if _couvre_perimetre(utilisateur, document):
            return True
        # en dehors du périmètre : droits de lecture de base
        return _visibilite_de_base(utilisateur, document)

    return _visibilite_de_base(utilisateur, document)


def _couvre_perimetre(utilisateur, document: Document) -> bool:
    perimetres_moderateur = {
        (p.type_perimetre, p.id_cible) for p in utilisateur.perimetres.all()
    }
    return bool(perimetres_moderateur & perimetres_du_document(document))


def _visibilite_de_base(utilisateur, document: Document) -> bool:
    visibilite = document.visibilite
    if visibilite == Visibilite.PUBLIC:
        return True
    if visibilite == Visibilite.PROMOTION:
        return (
            utilisateur.id_promotion_id is not None
            and utilisateur.id_promotion_id == document.id_promotion_id
        )
    if visibilite == Visibilite.FILIERE:
        if utilisateur.id_promotion is None or document.id_promotion is None:
            return False
        return utilisateur.id_promotion.filiere_id == document.id_promotion.filiere_id
    if visibilite == Visibilite.DEPARTEMENT:
        departement_document = (
            document.id_promotion.filiere.departement_id
            if document.id_promotion_id
            else document.id_departement_id
        )
        departement_utilisateur = (
            utilisateur.id_promotion.filiere.departement_id
            if utilisateur.id_promotion
            else utilisateur.id_departement_id
        )
        return (
            departement_utilisateur is not None
            and departement_utilisateur == departement_document
        )
    return False


def queryset_documents_accessibles(utilisateur):
    """Filtre d'accès RB6 appliqué AVANT la pagination (RB7) pour GET /documents.
    - Admin : tout ; Enseignant : VALIDE sauf RESTREINT hors cible + ses dépôts ;
    - Modérateur : enseignant + tout document de son périmètre ;
    - Étudiant : PUBLIC/PROMOTION/FILIERE/DEPARTEMENT de son profil + RESTREINT
      nommé + ses dépôts. ARCHIVE est exclu des résultats courants (RB8)."""
    from django.db.models import Q

    if utilisateur.role == "ADMINISTRATEUR":
        return Document.objects.all()

    conditions = Q(id_auteur=utilisateur)

    if utilisateur.role in {"ENSEIGNANT", "MODERATEUR"}:
        conditions |= Q(statut="VALIDE") & ~Q(visibilite="RESTREINT")

    if utilisateur.role == "MODERATEUR":
        ids_perimetre = [
            document.id
            for document in Document.objects.only(
                "id", "id_promotion_id", "id_departement_id"
            )
            if _couvre_perimetre(utilisateur, document)
        ]
        if ids_perimetre:
            conditions |= Q(id__in=ids_perimetre)

    if utilisateur.role == "ETUDIANT":
        visibles = (
            Q(statut="VALIDE", visibilite="PUBLIC")
            | Q(
                statut="VALIDE",
                visibilite="PROMOTION",
                id_promotion_id=utilisateur.id_promotion_id,
            )
            | Q(
                statut="VALIDE",
                visibilite="RESTREINT",
                acces_restreints__id_utilisateur=utilisateur,
            )
        )
        if utilisateur.id_promotion_id:
            visibles |= Q(
                statut="VALIDE",
                visibilite="FILIERE",
                id_promotion__filiere_id=utilisateur.id_promotion.filiere_id,
            )
            departement_utilisateur = utilisateur.id_promotion.filiere.departement_id
        else:
            departement_utilisateur = utilisateur.id_departement_id
        if departement_utilisateur:
            visibles |= Q(statut="VALIDE", visibilite="DEPARTEMENT") & (
                Q(id_departement_id=departement_utilisateur)
                | Q(id_promotion__filiere__departement_id=departement_utilisateur)
            )
        return Document.objects.filter(visibles | conditions).distinct()

    return Document.objects.filter(conditions)


def filtrer_archives(queryset, statut_demande):
    """RB8 : ARCHIVE sort des résultats courants mais reste consultable."""
    if statut_demande == "ARCHIVE":
        return queryset
    return queryset.exclude(statut="ARCHIVE")


# ------------------------------------------------------------- RB8 : métadonnées / archivage
def modifier_metadonnees(document: Document, acteur, donnees: dict) -> Document:
    """PATCH /documents/{id} — auteur en EN_ATTENTE (RB8) ; admin ; exception
    SCAN (A5) : l'auteur d'un document SCAN VALIDE peut restreindre la visibilité."""
    est_admin = acteur.role == "ADMINISTRATEUR"
    est_auteur = document.id_auteur_id == acteur.id
    scan_valide = (
        document.origine == "SCAN"
        and document.statut == StatutDocument.VALIDE
        and est_auteur
    )
    if not (
        est_admin
        or (est_auteur and document.statut == StatutDocument.EN_ATTENTE)
        or scan_valide
    ):
        raise ErreurMetier(
            "PERMISSION_REFUSEE",
            statut=403,
            message=(
                "Les métadonnées ne sont modifiables qu'à l'état EN_ATTENTE ; "
                "sinon déposez une nouvelle version."
            ),
        )

    if not est_admin and not est_auteur:
        raise ErreurMetier("PERMISSION_REFUSEE", statut=403)

    champs_modifies = {}

    if "visibilite" in donnees and donnees["visibilite"] != document.visibilite:
        nouvelle = donnees["visibilite"]
        if (
            scan_valide
            and ORDRE_VISIBILITE[nouvelle] < ORDRE_VISIBILITE[document.visibilite]
        ):
            # A5 : visibilité RESTRICTIVE uniquement, tracée au journal
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                message=(
                    "Un document issu d'un scan déjà validé ne peut être que "
                    "RESTREINT en visibilité (jamais élargi)."
                ),
                erreurs={"visibilite": ["Restriction uniquement (A5)."]},
            )
        verifier_rattachement(
            {
                "visibilite": nouvelle,
                "id_promotion": donnees.get("id_promotion", document.id_promotion),
                "id_departement": donnees.get(
                    "id_departement", document.id_departement
                ),
                "annee_academique": donnees.get(
                    "annee_academique", document.annee_academique
                ),
            }
        )
        document.visibilite = nouvelle
        champs_modifies["visibilite"] = nouvelle

    if donnees.get("titre"):
        document.titre = donnees["titre"]
        champs_modifies["titre"] = True
    if "description" in donnees:
        document.description = donnees["description"]
        champs_modifies["description"] = True
    if "id_type" in donnees and donnees["id_type"] is not None:
        document.id_type = donnees["id_type"]
        champs_modifies["id_type"] = True
    if "id_module" in donnees:
        document.id_module = donnees["id_module"]
        champs_modifies["id_module"] = True
    if "id_promotion" in donnees:
        document.id_promotion = donnees["id_promotion"]
        champs_modifies["id_promotion"] = True
    if "id_departement" in donnees:
        document.id_departement = donnees.get("id_departement")
        champs_modifies["id_departement"] = True
    if donnees.get("annee_academique"):
        if not re.fullmatch(r"\d{4}-\d{4}", donnees["annee_academique"]):
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"annee_academique": ["Format attendu : 2026-2027."]},
            )
        document.annee_academique = donnees["annee_academique"]
        champs_modifies["annee_academique"] = True

    if document.visibilite == Visibilite.RESTREINT and "destinataires" in donnees:
        enregistrer_destinataires(document, donnees.get("destinataires") or [])
        champs_modifies["destinataires"] = True

    if (
        document.visibilite in {"PROMOTION", "FILIERE"}
        and document.id_promotion_id is None
    ):
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            erreurs={
                "id_promotion": ["Obligatoire pour visibilité PROMOTION/FILIERE."]
            },
        )
    if (
        document.visibilite in {"DEPARTEMENT", "PUBLIC"}
        and document.id_departement_id is None
    ):
        raise ErreurMetier(
            "VALIDATION_ERREUR",
            statut=400,
            erreurs={
                "id_departement": ["Obligatoire pour visibilité DEPARTEMENT/PUBLIC."]
            },
        )

    document.save()
    action = "SCAN_METADONNEES" if scan_valide else "DOCUMENT_MODIFICATION"
    journaliser(
        action,
        utilisateur=acteur,
        cible_type="DOCUMENT",
        cible_id=document.id,
        details=f"champs={sorted(champs_modifies.keys())}",
    )
    return document


def archiver_document(document: Document, acteur) -> Document:
    """POST /documents/{id}/archivage — modérateur du périmètre ou admin (RB8)."""
    verifier_perimetre_moderation(acteur, document)
    if document.statut == StatutDocument.ARCHIVE:
        raise ErreurMetier(
            "CONFLIT",
            statut=409,
            message="Ce document est déjà archivé.",
            sous_code="VERSION_DEJA_TRAITEE",
        )
    document.statut = StatutDocument.ARCHIVE
    document.date_expiration_rejet = None
    document.save(update_fields=["statut", "date_expiration_rejet", "date_mise_a_jour"])
    journaliser(
        "DOCUMENT_ARCHIVAGE",
        utilisateur=acteur,
        cible_type="DOCUMENT",
        cible_id=document.id,
    )
    return document


# ------------------------------------------------------------- RB13 / RB12 / purges
def supprimer_document(
    document: Document,
    acteur=None,
    action: str = "DOCUMENT_SUPPRESSION",
    motif: str = "",
) -> None:
    """DELETE /documents/{id} — Admin (fichiers inclus), tracé au journal."""
    stockage = obtenir_stockage()
    for version in document.versions.all():
        stockage.supprimer(version.chemin_fichier)
    id_doc = document.id
    document.delete()
    journaliser(
        action,
        utilisateur=acteur if getattr(acteur, "pk", None) else None,
        cible_type="DOCUMENT",
        cible_id=id_doc,
        details=motif,
    )


def purge_document(document: Document, acteur=None, motif: str = "") -> None:
    supprimer_document(document, acteur=acteur, action="DOCUMENT_PURGE", motif=motif)


def purge_version(version: VersionDocument, acteur=None, motif: str = "") -> None:
    """A4 : la purge ne supprime QUE la version — jamais le document VALIDE."""
    obtenir_stockage().supprimer(version.chemin_fichier)
    id_version = version.id
    document_id = version.id_document_id
    version.delete()
    journaliser(
        "VERSION_PURGE",
        utilisateur=acteur if getattr(acteur, "pk", None) else None,
        cible_type="VERSION_DOCUMENT",
        cible_id=id_version,
        details=f"document={document_id} ; {motif}",
    )


# ------------------------------------------------------------- B3 : URL signées
def telecharger_version(utilisateur, version: VersionDocument) -> dict:
    """GET /versions/{id}/telechargement — contrôle RB6 puis 200 JSON {url,
    expire_le} avec URL signée 5 min (B3) ; émission tracée au journal."""
    document = version.id_document
    if not verifier_acces_document(utilisateur, document):
        raise ErreurMetier("INTROUVABLE", statut=404)
    url, expire_le = obtenir_stockage().url_signee(
        version.chemin_fichier,
        inline=False,
        nom_fichier=f"document-{document.id}-v{version.numero_version}.{version.chemin_fichier.rsplit('.', 1)[-1]}",
    )
    journaliser(
        "FICHIER_TELECHARGEMENT",
        utilisateur=utilisateur,
        cible_type="VERSION_DOCUMENT",
        cible_id=version.id,
        details=f"document={document.id}",
    )
    return {"url": url, "expire_le": expire_le}


def apercu_version(utilisateur, version: VersionDocument) -> dict:
    """GET /versions/{id}/apercu — même contrôle, disposition inline (B3)."""
    document = version.id_document
    if not verifier_acces_document(utilisateur, document):
        raise ErreurMetier("INTROUVABLE", statut=404)
    url, expire_le = obtenir_stockage().url_signee(
        version.chemin_fichier,
        inline=True,
        nom_fichier=f"document-{document.id}-v{version.numero_version}.{version.chemin_fichier.rsplit('.', 1)[-1]}",
    )
    journaliser(
        "FICHIER_APERCU",
        utilisateur=utilisateur,
        cible_type="VERSION_DOCUMENT",
        cible_id=version.id,
        details=f"document={document.id}",
    )
    return {"url": url, "expire_le": expire_le}
