"""Tests RB16 : scan multipage → PDF assemblé, job OCR via microservice (mock),
GET /scan/{id} auteur uniquement (B4)."""

from unittest import mock

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.core.models import JournalActivite
from apps.scan.client import MicroserviceIndisponible
from apps.scan.models import ScanJob
from tests.conftest import contenu_png

pytestmark = pytest.mark.django_db


def _api(utilisateur):
    api = APIClient()
    api.force_authenticate(user=utilisateur)
    return api


def _corps_scan(referentiel, nombre_images=2):
    from django.core.files.uploadedfile import SimpleUploadedFile

    images = [
        SimpleUploadedFile(f"page{i}.png", contenu_png(), content_type="image/png")
        for i in range(nombre_images)
    ]
    return {
        "titre": "Cours scanné",
        "visibilite": "PROMOTION",
        "id_promotion": referentiel["promotions"]["TC1"].id,
        "annee_academique": "2026-2027",
        "images": images,
    }


class TestScan:
    def test_scan_assemble_pdf_et_lance_job(self, referentiel, etudiant, moderateur):
        with mock.patch("apps.scan.services.soumettre_job", return_value="job-123"):
            reponse = _api(etudiant).post(
                "/api/v1/scan", _corps_scan(referentiel), format="multipart"
            )
        assert reponse.status_code == 201
        donnees = reponse.data["donnees"]
        assert donnees["statut_job"] == "EN_COURS"
        assert donnees["pages_total"] == 2
        document = donnees["document"]
        assert document["origine"] == "SCAN"
        assert document["statut"] == "EN_ATTENTE"
        job = ScanJob.objects.get(id=donnees["id_job"])
        assert job.id_externe == "job-123"
        # Le fichier déposé est bien un PDF (signature)
        version = document["version_courante"] or document["nb_versions"]
        assert version is not None
        fichier = job.id_document.versions.first()
        from apps.core.stockage import obtenir_stockage

        contenu = obtenir_stockage().storage.open(fichier.chemin_fichier, "rb").read()
        assert contenu.startswith(b"%PDF")

    def test_scan_enseignant_publie_directement(self, referentiel, enseignant):
        with mock.patch("apps.scan.services.soumettre_job", return_value="j"):
            reponse = _api(enseignant).post(
                "/api/v1/scan", _corps_scan(referentiel), format="multipart"
            )
        assert reponse.status_code == 201
        assert reponse.data["donnees"]["document"]["statut"] == "VALIDE"

    def test_scan_microservice_echec_ne_casse_pas_le_depot(self, referentiel, etudiant):
        with mock.patch(
            "apps.scan.services.soumettre_job",
            side_effect=MicroserviceIndisponible("down"),
        ):
            reponse = _api(etudiant).post(
                "/api/v1/scan", _corps_scan(referentiel), format="multipart"
            )
        assert reponse.status_code == 201  # le dépôt n'est pas cassé (RB16)
        assert reponse.data["donnees"]["statut_job"] == "ECHEC"

    def test_scan_plus_de_20_images_400(self, referentiel, etudiant):
        reponse = _api(etudiant).post(
            "/api/v1/scan",
            _corps_scan(referentiel, nombre_images=21),
            format="multipart",
        )
        assert reponse.status_code == 400

    def test_scan_0_image_400(self, referentiel, etudiant):
        corps = _corps_scan(referentiel)
        corps.pop("images")
        reponse = _api(etudiant).post("/api/v1/scan", corps, format="multipart")
        assert reponse.status_code == 400

    def test_image_invalide_400(self, referentiel, etudiant):
        corps = _corps_scan(referentiel, nombre_images=1)
        corps["images"] = [
            SimpleUploadedFile("p1.png", b"pas une image", content_type="image/png")
        ]
        reponse = _api(etudiant).post("/api/v1/scan", corps, format="multipart")
        assert reponse.status_code == 400

    def test_get_scan_auteur_seulement(
        self, referentiel, etudiant, etudiant_autre_promotion
    ):
        with mock.patch("apps.scan.services.soumettre_job", return_value="job-abc"):
            id_job = (
                _api(etudiant)
                .post("/api/v1/scan", _corps_scan(referentiel), format="multipart")
                .data["donnees"]["id_job"]
            )
        # Un autre utilisateur → 404
        assert (
            _api(etudiant_autre_promotion).get(f"/api/v1/scan/{id_job}").status_code
            == 404
        )
        reponse = _api(etudiant).get(f"/api/v1/scan/{id_job}")
        assert reponse.status_code == 200
        assert reponse.data["donnees"]["statut"] == "EN_COURS"

    def test_get_scan_mise_a_jour_b4_termine_avec_suggestions(
        self, referentiel, etudiant
    ):
        with mock.patch("apps.scan.services.soumettre_job", return_value="job-xyz"):
            id_job = (
                _api(etudiant)
                .post("/api/v1/scan", _corps_scan(referentiel), format="multipart")
                .data["donnees"]["id_job"]
            )
        reponse_micro = {
            "statut": "TERMINE",
            "texte": "CHAPITRE 1 — INTRODUCTION AUX RESEAUX ...",
            "titre_suggere": "Cours — Introduction aux réseaux (chapitre 1)",
            "type_suggere_code": "COURS",
        }
        with mock.patch(
            "apps.scan.services.interroger_job", return_value=reponse_micro
        ):
            reponse = _api(etudiant).get(f"/api/v1/scan/{id_job}")
        donnees = reponse.data["donnees"]
        assert donnees["statut"] == "TERMINE"
        assert "RESEAUX" in donnees["texte_extrait"]
        assert donnees["suggestions"]["titre_suggere"].startswith("Cours —")
        assert donnees["suggestions"]["type_suggere"]["code"] == "COURS"
        assert JournalActivite.objects.filter(action="SCAN_TERMINE").exists()

    def test_get_scan_microservice_indisponible_reste_en_cours(
        self, referentiel, etudiant
    ):
        with mock.patch("apps.scan.services.soumettre_job", return_value="job-abc"):
            id_job = (
                _api(etudiant)
                .post("/api/v1/scan", _corps_scan(referentiel), format="multipart")
                .data["donnees"]["id_job"]
            )
        with mock.patch(
            "apps.scan.services.interroger_job",
            side_effect=MicroserviceIndisponible("timeout"),
        ):
            reponse = _api(etudiant).get(f"/api/v1/scan/{id_job}")
        assert reponse.status_code == 200
        assert (
            reponse.data["donnees"]["statut"] == "EN_COURS"
        )  # réessaie au prochain appel
