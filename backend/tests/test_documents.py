"""Tests RB3/RB7/RB8 : dépôts, contrôles de fichiers, recherche, versions (§3.4)."""

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from apps.core.models import JournalActivite
from apps.notifications.models import Notification
from tests.conftest import contenu_pdf_unique, donnees_depot_api, fichier_pdf

pytestmark = pytest.mark.django_db


class TestDepot:
    def test_depot_etudiant_en_attente_et_moderateur_notifie(
        self, api, referentiel, etudiant, moderateur
    ):
        api.force_authenticate(user=etudiant)
        fichier = fichier_pdf()
        donnees = donnees_depot_api(referentiel)
        reponse = api.post(
            "/api/v1/documents", {**donnees, "fichier": fichier}, format="multipart"
        )
        assert reponse.status_code == 201, reponse.data
        document = reponse.data["donnees"]
        assert document["statut"] == "EN_ATTENTE"
        assert document["origine"] == "IMPORT"
        assert document["version_courante"] is None  # pas encore validée
        assert document["auteur"]["id"] == etudiant.id
        # Notification au modérateur du périmètre (RB4)
        assert Notification.objects.filter(
            id_destinataire=moderateur, type="NOUVEAU_DOCUMENT"
        ).exists()

    def test_depot_enseignant_publie_directement(self, api, referentiel, enseignant):
        api.force_authenticate(user=enseignant)
        donnees = donnees_depot_api(referentiel)
        reponse = api.post(
            "/api/v1/documents",
            {**donnees, "fichier": fichier_pdf()},
            format="multipart",
        )
        assert reponse.status_code == 201
        document = reponse.data["donnees"]
        assert document["statut"] == "VALIDE"
        assert document["version_courante"]["numero_version"] == 1
        # Tracé « publication directe enseignant » (RB4/flux 3)
        assert JournalActivite.objects.filter(
            action="DOCUMENT_PUBLICATION",
            details__contains="publication directe enseignant",
        ).exists()

    def test_doublon_sha256_conflit(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        contenu = contenu_pdf_unique()
        fichier1 = SimpleUploadedFile("a.pdf", contenu, content_type="application/pdf")
        fichier2 = SimpleUploadedFile("b.pdf", contenu, content_type="application/pdf")
        donnees = donnees_depot_api(referentiel)
        r1 = api.post(
            "/api/v1/documents", {**donnees, "fichier": fichier1}, format="multipart"
        )
        assert r1.status_code == 201
        r2 = api.post(
            "/api/v1/documents", {**donnees, "fichier": fichier2}, format="multipart"
        )
        assert r2.status_code == 409
        assert r2.data["code"] == "CONFLIT"
        assert r2.data["sous_code"] == "DOUBLON_FICHIER"

    @override_settings(FICHIER_TAILLE_MAX=64)
    def test_fichier_trop_grand_413(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        gros = SimpleUploadedFile(
            "gros.pdf", b"%PDF-1.4" + b"x" * 1000, content_type="application/pdf"
        )
        reponse = api.post(
            "/api/v1/documents",
            {**donnees_depot_api(referentiel), "fichier": gros},
            format="multipart",
        )
        assert reponse.status_code == 413
        assert reponse.data["code"] == "FICHIER_TROP_GRAND"

    def test_faux_pdf_refuse_415(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        faux = SimpleUploadedFile(
            "faux.pdf", b"\x00\x01pas un pdf", content_type="application/pdf"
        )
        reponse = api.post(
            "/api/v1/documents",
            {**donnees_depot_api(referentiel), "fichier": faux},
            format="multipart",
        )
        assert reponse.status_code == 415
        assert reponse.data["code"] == "EXTENSION_REFUSEE"

    def test_double_extension_refusee(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        piege = SimpleUploadedFile(
            "td.pdf.exe", b"%PDF-1.4\x00", content_type="application/octet-stream"
        )
        reponse = api.post(
            "/api/v1/documents",
            {**donnees_depot_api(referentiel), "fichier": piege},
            format="multipart",
        )
        assert reponse.status_code == 415

    def test_fichier_vide_refuse(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        vide = SimpleUploadedFile("vide.pdf", b"", content_type="application/pdf")
        reponse = api.post(
            "/api/v1/documents",
            {**donnees_depot_api(referentiel), "fichier": vide},
            format="multipart",
        )
        assert reponse.status_code == 400

    def test_mime_incoherent_refuse(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        mensonge = SimpleUploadedFile(
            "doc.pdf", b"%PDF-1.4\nok", content_type="image/x-portable-anymap"
        )
        reponse = api.post(
            "/api/v1/documents",
            {**donnees_depot_api(referentiel), "fichier": mensonge},
            format="multipart",
        )
        assert reponse.status_code == 415

    def test_extension_non_autorisee_pour_le_type(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        # ANCIEN_SUJET n'autorise que pdf dans le référentiel de test
        image = SimpleUploadedFile("sujet.txt", b"du texte", content_type="text/plain")
        donnees = donnees_depot_api(
            referentiel, id_type=referentiel["types"]["ANCIEN_SUJET"].id
        )
        reponse = api.post(
            "/api/v1/documents", {**donnees, "fichier": image}, format="multipart"
        )
        assert reponse.status_code == 415

    def test_rattachement_promotion_obligatoire(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        donnees = donnees_depot_api(referentiel)
        donnees["id_promotion"] = ""
        reponse = api.post(
            "/api/v1/documents",
            {**donnees, "fichier": fichier_pdf()},
            format="multipart",
        )
        assert reponse.status_code == 400

    def test_visibilite_restreint_avec_destinataires(
        self, api, referentiel, etudiant, enseignant
    ):
        api.force_authenticate(user=etudiant)
        donnees = donnees_depot_api(
            referentiel, visibilite="RESTREINT", destinataires=str(enseignant.id)
        )
        reponse = api.post(
            "/api/v1/documents",
            {**donnees, "fichier": fichier_pdf()},
            format="multipart",
        )
        assert reponse.status_code == 201
        assert reponse.data["donnees"]["visibilite"] == "RESTREINT"

    def test_restreint_sans_destinataires_400(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        donnees = donnees_depot_api(referentiel, visibilite="RESTREINT")
        reponse = api.post(
            "/api/v1/documents",
            {**donnees, "fichier": fichier_pdf()},
            format="multipart",
        )
        assert reponse.status_code == 400


class TestRecherche:
    def test_filtre_statut_refuse_etudiant_403(self, api, referentiel, etudiant):
        api.force_authenticate(user=etudiant)
        reponse = api.get("/api/v1/documents", {"statut": "VALIDE"})
        assert reponse.status_code == 403
        assert reponse.data["code"] == "PERMISSION_REFUSEE"

    def test_auteur_moi_autorise_le_filtre_statut(
        self, api, referentiel, etudiant, depot_etudiant
    ):
        api.force_authenticate(user=etudiant)
        reponse = api.get(
            "/api/v1/documents", {"auteur": "moi", "statut": "EN_ATTENTE"}
        )
        assert reponse.status_code == 200
        titres = [d["titre"] for d in reponse.data["donnees"]]
        assert "Document de test" in titres

    def test_recherche_q(self, api, referentiel, enseignant):
        deposer_doc(enseignant, referentiel, titre="Cours — Réseaux chapitre 1")
        deposer_doc(enseignant, referentiel, titre="TD Bases de données")
        api.force_authenticate(user=enseignant)
        reponse = api.get("/api/v1/documents", {"q": "réseaux"})
        assert reponse.status_code == 200
        titres = [d["titre"] for d in reponse.data["donnees"]]
        assert len(titres) == 1 and "Réseaux" in titres[0]

    def test_tri_pertinence_exige_q(self, api, referentiel, enseignant):
        api.force_authenticate(user=enseignant)
        reponse = api.get("/api/v1/documents", {"tri": "pertinence"})
        assert reponse.status_code == 400

    def test_tri_pertinence_titre_exact_dabord(self, api, referentiel, enseignant):
        deposer_doc(enseignant, referentiel, titre="Algorithmique")
        deposer_doc(enseignant, referentiel, titre="Initiation à l'algorithmique")
        api.force_authenticate(user=enseignant)
        reponse = api.get(
            "/api/v1/documents", {"q": "algorithmique", "tri": "pertinence"}
        )
        titres = [d["titre"] for d in reponse.data["donnees"]]
        assert titres[0] == "Algorithmique"

    def test_filiere_ignere_departement(self, api, referentiel, enseignant, etudiant):
        doc = deposer_doc(
            etudiant,
            referentiel,
            visibilite="DEPARTEMENT",
            id_departement=referentiel["departements"]["GIT"].id,
            id_promotion=None,
        )
        api.force_authenticate(user=enseignant)
        reponse = api.get(
            "/api/v1/documents",
            {"id_departement": referentiel["departements"]["GMSI"].id},
        )
        ids = [d["id"] for d in reponse.data["donnees"]]
        assert doc.id not in ids


def deposer_doc(utilisateur, referentiel, **surcharge):
    from tests.conftest import deposer_document

    return deposer_document(utilisateur, referentiel, **surcharge)


class TestVersions:
    def test_historique_versions_trie_v1_dabord(
        self, api, referentiel, etudiant, depot_etudiant
    ):
        from apps.documents import services

        services.ajouter_version(
            depot_etudiant, etudiant, fichier_pdf("v2.pdf"), "corrige graphes"
        )
        api.force_authenticate(user=etudiant)
        reponse = api.get(f"/api/v1/documents/{depot_etudiant.id}/versions")
        numeros = [v["numero_version"] for v in reponse.data["donnees"]]
        assert numeros == [1, 2]  # tri ancien par défaut (contrat §2.5)
        # Le chemin de stockage n'est jamais exposé
        assert all("chemin_fichier" not in v for v in reponse.data["donnees"])

    def test_nouvelle_version_par_autre_utilisateur_refusee(
        self, api, referentiel, etudiant, depot_etudiant, enseignant
    ):
        api.force_authenticate(user=enseignant)
        reponse = api.post(
            f"/api/v1/documents/{depot_etudiant.id}/versions",
            {"fichier": fichier_pdf(), "commentaire_version": ""},
            format="multipart",
        )
        assert reponse.status_code == 403

    def test_chemin_stockage_jamais_expose_detail(
        self, api, referentiel, etudiant, depot_etudiant
    ):
        api.force_authenticate(user=etudiant)
        reponse = api.get(f"/api/v1/documents/{depot_etudiant.id}")
        assert reponse.status_code == 200
        version = reponse.data["donnees"]["version_courante"]
        assert version is None  # EN_ATTENTE : pas encore de version courante
        assert "chemin_fichier" not in reponse.data["donnees"]


class TestMetadonnees:
    def test_patch_auteur_en_attente(self, api, referentiel, etudiant, depot_etudiant):
        api.force_authenticate(user=etudiant)
        reponse = api.patch(
            f"/api/v1/documents/{depot_etudiant.id}",
            {"titre": "Nouveau titre", "description": "Nouvelle description"},
            format="json",
        )
        assert reponse.status_code == 200
        assert reponse.data["donnees"]["titre"] == "Nouveau titre"

    def test_patch_valide_refuse_sans_nouvelle_version(
        self, api, referentiel, enseignant, depot_enseignant
    ):
        api.force_authenticate(user=enseignant)
        reponse = api.patch(
            f"/api/v1/documents/{depot_enseignant.id}",
            {"titre": "Interdit"},
            format="json",
        )
        assert reponse.status_code == 403

    def test_patch_scan_valide_restriction_uniquement(self, api, referentiel, etudiant):
        from tests.conftest import deposer_document

        # Un document SCAN validé (comme après publication directe enseignant)
        doc = deposer_document(
            etudiant,
            referentiel,
            visibilite="PUBLIC",
            id_promotion=None,
            id_departement=referentiel["departements"]["GIT"].id,
        )
        doc.origine = "SCAN"
        doc.statut = "VALIDE"
        doc.save(update_fields=["origine", "statut"])

        api.force_authenticate(user=etudiant)
        # A5 : RESTRICTIVE uniquement — PUBLIC → DEPARTEMENT est autorisé
        reponse = api.patch(
            f"/api/v1/documents/{doc.id}",
            {
                "visibilite": "DEPARTEMENT",
                "id_departement": referentiel["departements"]["GIT"].id,
            },
            format="json",
        )
        assert reponse.status_code == 200
        # PUBLIC → PROMOTION est une restriction plus forte, aussi autorisée
        # mais élargir DEPARTEMENT → PUBLIC doit échouer :
        reponse = api.patch(
            f"/api/v1/documents/{doc.id}",
            {"visibilite": "PUBLIC"},
            format="json",
        )
        assert reponse.status_code == 400
        assert JournalActivite.objects.filter(action="SCAN_METADONNEES").exists()

    def test_suppression_admin_seulement(
        self, api, referentiel, etudiant, depot_etudiant, administrateur
    ):
        api.force_authenticate(user=etudiant)
        reponse = api.delete(f"/api/v1/documents/{depot_etudiant.id}")
        assert reponse.status_code == 403
        api.force_authenticate(user=administrateur)
        reponse = api.delete(f"/api/v1/documents/{depot_etudiant.id}")
        assert reponse.status_code == 200
        assert JournalActivite.objects.filter(action="DOCUMENT_SUPPRESSION").exists()

    def test_archivage_moderateur_perimetre(
        self, api, referentiel, moderateur, depot_enseignant
    ):
        api.force_authenticate(user=moderateur)
        reponse = api.post(f"/api/v1/documents/{depot_enseignant.id}/archivage")
        assert reponse.status_code == 200
        assert reponse.data["donnees"]["statut"] == "ARCHIVE"
        # Reste consultable mais sort des résultats courants (RB8)
        reponse_liste = api.get("/api/v1/documents")
        assert depot_enseignant.id not in [
            d["id"] for d in reponse_liste.data["donnees"]
        ]
        reponse_detail = api.get(f"/api/v1/documents/{depot_enseignant.id}")
        assert reponse_detail.status_code == 200
