"""Fixtures pytest partagées : comptes par rôle, référentiel ENSPD, fichiers de
test, helpers de dépôt. Toutes les données sont créées dans la base de test."""

import hashlib
import uuid

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.academic.models import (
    Departement,
    Extension,
    Filiere,
    Module,
    Promotion,
    RegleTypeExtension,
    TypeDocument,
)
from apps.documents import services as services_documents
from apps.users.models import PerimetreModerateur, Utilisateur

MOT_DE_PASSE = "MotDePasse1!"


@pytest.fixture(autouse=True)
def cache_throttle_propre():
    """Isole l'état de throttling entre les tests (cache locmem partagé)."""
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()


EMAIL_DOMAINE = "univ-douala.cm"


def _creer_utilisateur(
    matricule, email, nom, prenom, role, promotion=None, departement=None
):
    utilisateur = Utilisateur.objects.create_user(
        matricule=matricule,
        email=email,
        nom=nom,
        prenom=prenom,
        password=MOT_DE_PASSE,
        role=role,
        promotion=promotion,
        departement=departement,
    )
    utilisateur.statut_compte = Utilisateur.StatutCompte.ACTIF
    utilisateur.email_verifie = True
    utilisateur.save(update_fields=["statut_compte", "email_verifie"])
    return utilisateur


@pytest.fixture
def api():
    return APIClient()


def connecter(api, utilisateur):
    """Authentifie le client (les permissions/statuts restent contrôlés)."""
    api.force_authenticate(user=utilisateur)


# ------------------------------------------------------------------- référentiel
@pytest.fixture
def referentiel(db):
    git = Departement.objects.create(
        code="GIT", nom="Génie Informatique et Télécommunications"
    )
    tc = Departement.objects.create(code="TC", nom="Tronc Commun")
    gmsi = Departement.objects.create(
        code="GMSI", nom="Génie des Matériaux et des Systèmes Industriels"
    )

    filiere_git = Filiere.objects.create(
        code="GIT-ING",
        nom="Cycle ingénieur GIT",
        type_cursus="INGENIEUR",
        departement=git,
    )
    filiere_gmsi = Filiere.objects.create(
        code="GMSI-ING",
        nom="Cycle ingénieur GMSI",
        type_cursus="INGENIEUR",
        departement=gmsi,
    )
    filiere_tc1 = Filiere.objects.create(
        code="TC1", nom="Tronc commun 1", type_cursus="TC1", departement=tc
    )
    filiere_tc2 = Filiere.objects.create(
        code="TC2", nom="Tronc commun 2", type_cursus="TC2", departement=tc
    )

    promo_git = Promotion.objects.create(
        filiere=filiere_git, niveau=3, annee_academique="2026-2027"
    )
    promo_gmsi = Promotion.objects.create(
        filiere=filiere_gmsi, niveau=3, annee_academique="2026-2027"
    )
    promo_tc1 = Promotion.objects.create(
        filiere=filiere_tc1, niveau=1, annee_academique="2026-2027"
    )

    module_bd = Module.objects.create(
        code="BD3", nom="Bases de données", niveau=3, filiere=filiere_git
    )
    module_an = Module.objects.create(
        code="AN1", nom="Algorithmique", niveau=1, filiere=filiere_tc1
    )

    types = {}
    for code, libelle, visibilite in (
        ("COURS", "Cours", "PROMOTION"),
        ("FICHE_TD", "Fiche de TD", "PROMOTION"),
        ("ANCIEN_SUJET", "Ancien sujet", "FILIERE"),
        ("AUTRE", "Autre", "PUBLIC"),
    ):
        types[code] = TypeDocument.objects.create(
            code=code, libelle=libelle, visibilite_defaut=visibilite
        )

    extensions = {}
    for code, mime in (
        ("pdf", "application/pdf"),
        ("txt", "text/plain"),
        ("png", "image/png"),
        ("jpg", "image/jpeg"),
    ):
        extensions[code] = Extension.objects.create(code=code, mime_type=mime)

    for code_type, codes in {
        "COURS": {"pdf", "txt", "png", "jpg"},
        "FICHE_TD": {"pdf", "txt"},
        "ANCIEN_SUJET": {"pdf"},
        "AUTRE": {"pdf", "txt", "png", "jpg"},
    }.items():
        for code in codes:
            RegleTypeExtension.objects.create(
                type_document=types[code_type], extension=extensions[code]
            )

    return {
        "departements": {"GIT": git, "TC": tc, "GMSI": gmsi},
        "filieres": {
            "GIT": filiere_git,
            "GMSI": filiere_gmsi,
            "TC1": filiere_tc1,
            "TC2": filiere_tc2,
        },
        "promotions": {"GIT": promo_git, "GMSI": promo_gmsi, "TC1": promo_tc1},
        "modules": {"BD3": module_bd, "AN1": module_an},
        "types": types,
        "extensions": extensions,
    }


# ------------------------------------------------------------------- comptes
@pytest.fixture
def etudiant(referentiel):
    return _creer_utilisateur(
        "24G00333",
        f"etudiant.{uuid.uuid4().hex[:6]}@{EMAIL_DOMAINE}",
        "MEKONTSO",
        "MEBAEL",
        "ETUDIANT",
        promotion=referentiel["promotions"]["TC1"],
    )


@pytest.fixture
def etudiant_autre_promotion(referentiel):
    return _creer_utilisateur(
        "23G01235",
        f"autre.{uuid.uuid4().hex[:6]}@{EMAIL_DOMAINE}",
        "NDIAYE",
        "FOU",
        "ETUDIANT",
        promotion=referentiel["promotions"]["GMSI"],
    )


@pytest.fixture
def enseignant(referentiel):
    utilisateur = _creer_utilisateur(
        "0987654",
        f"enseignant.{uuid.uuid4().hex[:6]}@{EMAIL_DOMAINE}",
        "TCHOUPO",
        "ALAIN",
        "ENSEIGNANT",
        departement=referentiel["departements"]["GIT"],
    )
    # P5 (v1.2.0) : enseigne le module BD3 → périmètre d'annonces = filière GIT
    from apps.users.models import EnseignantModule

    EnseignantModule.objects.create(
        id_enseignant=utilisateur, id_module=referentiel["modules"]["BD3"]
    )
    return utilisateur


@pytest.fixture
def enseignant_autre(referentiel):
    return _creer_utilisateur(
        "7654321",
        f"enseignant2.{uuid.uuid4().hex[:6]}@{EMAIL_DOMAINE}",
        "FOTSO",
        "CLARISSE",
        "ENSEIGNANT",
        departement=referentiel["departements"]["GMSI"],
    )


@pytest.fixture
def moderateur(referentiel):
    utilisateur = _creer_utilisateur(
        "1000002",
        f"moderateur.{uuid.uuid4().hex[:6]}@{EMAIL_DOMAINE}",
        "NDONGO",
        "SIMON",
        "MODERATEUR",
        departement=referentiel["departements"]["GIT"],
    )
    PerimetreModerateur.objects.create(
        utilisateur=utilisateur,
        type_perimetre="DEPARTEMENT",
        id_cible=referentiel["departements"]["GIT"].id,
    )
    PerimetreModerateur.objects.create(
        utilisateur=utilisateur,
        type_perimetre="TRONC_COMMUN",
        id_cible=referentiel["filieres"]["TC1"].id,
    )
    return utilisateur


@pytest.fixture
def administrateur(referentiel):
    return _creer_utilisateur(
        "1000001",
        f"admin.{uuid.uuid4().hex[:6]}@{EMAIL_DOMAINE}",
        "MBALLA",
        "ROSE",
        "ADMINISTRATEUR",
        departement=referentiel["departements"]["GIT"],
    )


# ------------------------------------------------------------------- fichiers
def contenu_pdf_unique(taille_utile=512):
    """Un pseudo-PDF (signature %PDF- valide) avec contenu unique par appel."""
    aleatoire = uuid.uuid4().bytes * max(1, taille_utile // 16)
    return b"%PDF-1.4\n" + aleatoire


def fichier_pdf(nom="document.pdf", taille_utile=512):
    return SimpleUploadedFile(
        nom, contenu_pdf_unique(taille_utile), content_type="application/pdf"
    )


def contenu_png():
    from io import BytesIO

    from PIL import Image

    image = Image.new("RGB", (40, 40), color=(120, 40, 200))
    sortie = BytesIO()
    image.save(sortie, format="PNG")
    return sortie.getvalue()


def fichier_png(nom="page1.png"):
    return SimpleUploadedFile(nom, contenu_png(), content_type="image/png")


# ------------------------------------------------------------------- dépôts
def deposer_document(utilisateur, referentiel, **surcharge):
    """Crée un document via les services (setup rapide des tests).
    Accepte des identifiants entiers (résolus en instances) comme l'API."""
    from apps.academic.models import Departement, Module, Promotion, TypeDocument

    def _resoudre(valeur, modele):
        if valeur is None or isinstance(valeur, modele):
            return valeur
        return modele.objects.get(id=valeur)

    donnees = {
        "titre": surcharge.pop("titre", "Document de test"),
        "description": surcharge.pop("description", "Description de test"),
        "id_type": _resoudre(
            surcharge.pop("id_type", referentiel["types"]["COURS"]), TypeDocument
        ),
        "id_promotion": _resoudre(
            surcharge.pop("id_promotion", referentiel["promotions"]["TC1"]), Promotion
        ),
        "id_module": _resoudre(surcharge.pop("id_module", None), Module),
        "id_departement": _resoudre(surcharge.pop("id_departement", None), Departement),
        "visibilite": surcharge.pop("visibilite", "PROMOTION"),
        "destinataires": surcharge.pop("destinataires", []),
        "annee_academique": surcharge.pop("annee_academique", "2026-2027"),
        "commentaire_version": surcharge.pop("commentaire_version", "Dépôt initial"),
        **surcharge,
    }
    fichier = surcharge.get("fichier")
    if fichier is None:
        fichier = fichier_pdf()
    return services_documents.creer_document(utilisateur, donnees, fichier)


def donnees_depot_api(referentiel, **surcharge):
    donnees = {
        "titre": "TD corrigés — Bases de données",
        "description": "Exercices corrigés.",
        "id_type": referentiel["types"]["COURS"].id,
        "id_promotion": referentiel["promotions"]["TC1"].id,
        "id_module": "",
        "id_departement": "",
        "visibilite": "PROMOTION",
        "annee_academique": "2026-2027",
        "commentaire_version": "Dépôt initial",
    }
    donnees.update(surcharge)
    return donnees


@pytest.fixture
def depot_etudiant(etudiant, referentiel):
    return deposer_document(etudiant, referentiel)


@pytest.fixture
def depot_enseignant(enseignant, referentiel):
    return deposer_document(enseignant, referentiel, titre="Cours de l'enseignant")


def hash_fichier(contenu: bytes) -> str:
    return hashlib.sha256(contenu).hexdigest()
