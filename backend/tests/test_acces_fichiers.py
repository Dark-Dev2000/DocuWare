"""Tests RB6 : matrice rôle × visibilité + B3 URL signées + tracé journal."""

import pytest
from rest_framework.test import APIClient

from apps.core.models import JournalActivite
from tests.conftest import deposer_document

pytestmark = pytest.mark.django_db


class TestMatriceAcces:
    def _api(self, utilisateur):
        api = APIClient()
        api.force_authenticate(user=utilisateur)
        return api

    def test_etudiant_public(self, referentiel, etudiant, enseignant):
        doc_public = deposer_document(
            enseignant,
            referentiel,
            visibilite="PUBLIC",
            id_promotion=None,
            id_departement=referentiel["departements"]["GIT"].id,
            titre="Publique",
        )
        reponse = self._api(etudiant).get(f"/api/v1/documents/{doc_public.id}")
        assert reponse.status_code == 200

    def test_etudiant_autre_promotion_refuse(self, referentiel, etudiant, enseignant):
        doc = deposer_document(
            enseignant,
            referentiel,
            titre="TD GMSI",
            id_promotion=referentiel["promotions"]["GMSI"].id,
        )
        reponse = self._api(etudiant).get(f"/api/v1/documents/{doc.id}")
        assert reponse.status_code == 404  # INTROUVABLE — non visible
        assert reponse.data["code"] == "INTROUVABLE"

    def test_etudiant_voit_filiere_de_sa_promotion(
        self, referentiel, etudiant, enseignant
    ):
        doc_filiere = deposer_document(
            enseignant, referentiel, visibilite="FILIERE", titre="Ancien sujet TC"
        )
        reponse = self._api(etudiant).get(f"/api/v1/documents/{doc_filiere.id}")
        assert reponse.status_code == 200

    def test_etudiant_departement_de_sa_promotion(
        self, referentiel, etudiant, enseignant
    ):
        doc = deposer_document(
            enseignant,
            referentiel,
            visibilite="DEPARTEMENT",
            id_promotion=None,
            id_departement=referentiel["departements"]["TC"].id,
        )
        reponse = self._api(etudiant).get(f"/api/v1/documents/{doc.id}")
        assert reponse.status_code == 200

    def test_enseignant_voit_tout_sauf_restreint(
        self, referentiel, enseignant, enseignant_autre
    ):
        doc_gmsi = deposer_document(
            enseignant_autre,
            referentiel,
            visibilite="DEPARTEMENT",
            id_promotion=None,
            id_departement=referentiel["departements"]["GMSI"].id,
        )
        reponse = self._api(enseignant).get(f"/api/v1/documents/{doc_gmsi.id}")
        assert reponse.status_code == 200  # ENSEIGNANT : tout sauf RESTREINT

    def test_restreint_uniquement_destinataires(
        self,
        referentiel,
        enseignant,
        enseignant_autre,
        etudiant,
        etudiant_autre_promotion,
    ):
        doc = deposer_document(
            enseignant,
            referentiel,
            visibilite="RESTREINT",
            destinataires=[etudiant_autre_promotion.id],
        )
        # Auteur (ENSEIGNANT → VALIDE direct)
        assert (
            self._api(enseignant).get(f"/api/v1/documents/{doc.id}").status_code == 200
        )
        # Destinataire nommé (A2)
        assert (
            self._api(etudiant_autre_promotion)
            .get(f"/api/v1/documents/{doc.id}")
            .status_code
            == 200
        )
        # Non destinataire
        assert self._api(etudiant).get(f"/api/v1/documents/{doc.id}").status_code == 404

    def test_moderateur_perimetre_voit_en_attente(
        self, referentiel, moderateur, depot_etudiant
    ):
        reponse = self._api(moderateur).get(f"/api/v1/documents/{depot_etudiant.id}")
        assert (
            reponse.status_code == 200
        )  # périmètre TRONC_COMMUN TC1 couvre la promotion

    def test_admin_voit_tout(self, referentiel, administrateur, depot_etudiant):
        reponse = self._api(administrateur).get(
            f"/api/v1/documents/{depot_etudiant.id}"
        )
        assert reponse.status_code == 200

    def test_document_en_attente_cache_aux_autres_etudiants(
        self, referentiel, etudiant, etudiant_autre_promotion
    ):
        doc = deposer_document(etudiant, referentiel, titre="Brouillon")
        reponse = self._api(etudiant_autre_promotion).get(f"/api/v1/documents/{doc.id}")
        assert reponse.status_code == 404

    def test_liste_filtre_par_acces(
        self, referentiel, etudiant, etudiant_autre_promotion, enseignant
    ):
        visible = deposer_document(
            enseignant,
            referentiel,
            titre="Publique",
            visibilite="PUBLIC",
            id_promotion=None,
            id_departement=referentiel["departements"]["GIT"].id,
        )
        cache = deposer_document(
            etudiant_autre_promotion,
            referentiel,
            visibilite="DEPARTEMENT",
            id_promotion=None,
            id_departement=referentiel["departements"]["GMSI"].id,
            titre="Privée GMSI",
        )
        api = self._api(etudiant)
        reponse = api.get("/api/v1/documents", {"taille_page": "100"})
        ids = {d["id"] for d in reponse.data["donnees"]}
        assert visible.id in ids
        assert cache.id not in ids


class TestTelechargement:
    def test_telechargement_url_signee_5min(
        self, referentiel, enseignant, depot_enseignant
    ):
        api = APIClient()
        api.force_authenticate(user=enseignant)
        version = depot_enseignant.id_version_courante
        reponse = api.get(f"/api/v1/versions/{version.id}/telechargement")
        assert reponse.status_code == 200
        donnees = reponse.data["donnees"]
        assert donnees["url"].startswith("http://localhost:8000/media-prive/")
        assert "jeton=" in donnees["url"]
        assert JournalActivite.objects.filter(
            action="FICHIER_TELECHARGEMENT", cible_id=version.id
        ).exists()

    def test_apercu_inline(self, referentiel, enseignant, depot_enseignant):
        api = APIClient()
        api.force_authenticate(user=enseignant)
        version = depot_enseignant.id_version_courante
        reponse = api.get(f"/api/v1/versions/{version.id}/apercu")
        assert reponse.status_code == 200
        assert JournalActivite.objects.filter(action="FICHIER_APERCU").exists()

    def test_telechargement_refuse_hors_droits(
        self, referentiel, etudiant, etudiant_autre_promotion
    ):
        doc = deposer_document(etudiant, referentiel, titre="Privé")
        version = doc.id_version_courante or doc.versions.first()
        reponse = APIClient().get(f"/api/v1/versions/{version.id}/telechargement")
        assert reponse.status_code == 401  # non authentifié
        api = APIClient()
        api.force_authenticate(user=etudiant_autre_promotion)
        reponse = api.get(f"/api/v1/versions/{version.id}/telechargement")
        assert reponse.status_code == 404

    def test_jeton_invalide_refuse(self, referentiel, depot_etudiant):
        from django.test import Client

        version = depot_etudiant.id_version_courante or depot_etudiant.versions.first()
        stockage_url = f"/media-prive/{version.chemin_fichier}"
        client = Client()
        reponse = client.get(f"{stockage_url}?jeton=jeton-false")
        assert reponse.status_code == 403  # jeton invalide → PERMISSION_REFUSEE

    def test_jeton_valide_sert_le_fichier(self, referentiel, depot_etudiant):
        from django.core.signing import TimestampSigner
        from django.test import Client

        version = depot_etudiant.id_version_courante or depot_etudiant.versions.first()
        jeton = TimestampSigner(salt="docuware.fichier.prive").sign(
            f"{version.chemin_fichier}|telechargement"
        )
        client = Client()
        reponse = client.get(f"/media-prive/{version.chemin_fichier}?jeton={jeton}")
        assert reponse.status_code == 200
        assert b"%PDF" in reponse.getvalue()[:6]
