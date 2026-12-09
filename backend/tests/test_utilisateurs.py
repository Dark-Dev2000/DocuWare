"""Tests RB2/§3.2 : gestion des utilisateurs par l'admin + sécurité
élévation de privilèges + throttling (§2.8) + sante (§3.11)."""

import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from apps.core.models import JournalActivite
from apps.users.models import Utilisateur
from tests.conftest import MOT_DE_PASSE

pytestmark = pytest.mark.django_db


def _api(utilisateur=None):
    api = APIClient()
    if utilisateur:
        api.force_authenticate(user=utilisateur)
    return api


class TestUtilisateursAdmin:
    def test_liste_et_filtres(self, referentiel, administrateur, etudiant):
        api = _api(administrateur)
        reponse = api.get("/api/v1/utilisateurs")
        assert reponse.status_code == 200
        assert reponse.data["meta"]["pagination"]["total"] >= 2
        reponse = api.get("/api/v1/utilisateurs", {"role": "ETUDIANT"})
        assert all(u["role"] == "ETUDIANT" for u in reponse.data["donnees"])
        reponse = api.get("/api/v1/utilisateurs", {"q": "MEKONTSO"})
        assert any(
            u["matricule"] == etudiant.matricule for u in reponse.data["donnees"]
        )

    def test_detail_avec_avertissements_et_documents(
        self, referentiel, administrateur, etudiant, depot_etudiant
    ):
        reponse = _api(administrateur).get(f"/api/v1/utilisateurs/{etudiant.id}")
        assert reponse.status_code == 200
        donnees = reponse.data["donnees"]
        assert "avertissements" in donnees
        assert "documents_publies" in donnees

    def test_non_admin_403(self, referentiel, etudiant):
        assert _api(etudiant).get("/api/v1/utilisateurs").status_code == 403

    def test_patch_role_par_etudiant_impossible(
        self, referentiel, etudiant, enseignant
    ):
        """Élévation de privilèges : un étudiant ne peut jamais changer un rôle."""
        reponse = _api(etudiant).patch(
            f"/api/v1/utilisateurs/{etudiant.id}",
            {"role": "ADMINISTRATEUR"},
            format="json",
        )
        assert reponse.status_code == 403
        etudiant.refresh_from_db()
        assert etudiant.role == "ETUDIANT"

    def test_patch_role_par_admin(self, referentiel, administrateur, etudiant):
        reponse = _api(administrateur).patch(
            f"/api/v1/utilisateurs/{etudiant.id}", {"role": "MODERATEUR"}, format="json"
        )
        assert reponse.status_code == 200
        etudiant.refresh_from_db()
        assert etudiant.role == "MODERATEUR"

    def test_patch_changement_promotion_etudiant(
        self, referentiel, administrateur, etudiant
    ):
        reponse = _api(administrateur).patch(
            f"/api/v1/utilisateurs/{etudiant.id}",
            {"id_promotion": referentiel["promotions"]["GMSI"].id},
            format="json",
        )
        assert reponse.status_code == 200
        etudiant.refresh_from_db()
        assert etudiant.id_promotion_id == referentiel["promotions"]["GMSI"].id
        # département déduit de la nouvelle promotion (A1)
        assert (
            etudiant.id_departement_id == referentiel["filieres"]["GMSI"].departement_id
        )

    def test_dernier_admin_protecte(self, referentiel, administrateur):
        reponse = _api(administrateur).patch(
            f"/api/v1/utilisateurs/{administrateur.id}",
            {"role": "ENSEIGNANT"},
            format="json",
        )
        assert reponse.status_code == 409

    def test_suppression_dernier_admin_refusee(self, referentiel, administrateur):
        reponse = _api(administrateur).delete(
            f"/api/v1/utilisateurs/{administrateur.id}"
        )
        assert reponse.status_code == 409

    def test_suppression_compte_etudiant(
        self, referentiel, administrateur, etudiant, depot_etudiant
    ):
        id_etudiant = etudiant.id
        reponse = _api(administrateur).delete(f"/api/v1/utilisateurs/{id_etudiant}")
        assert reponse.status_code == 200
        assert not Utilisateur.objects.filter(id=id_etudiant).exists()
        # Dépôt EN_ATTENTE supprimé ; tracé au journal
        assert JournalActivite.objects.filter(
            action="SUPPRESSION_COMPTE", cible_id=id_etudiant
        ).exists()

    def test_avertissements_historique(
        self, referentiel, administrateur, etudiant, moderateur
    ):
        from apps.users.models import Avertissement

        Avertissement.objects.create(
            motif="premier", utilisateur=etudiant, emetteur=moderateur
        )
        reponse = _api(administrateur).get(
            f"/api/v1/utilisateurs/{etudiant.id}/avertissements"
        )
        assert reponse.status_code == 200
        assert reponse.data["donnees"][0]["motif"] == "premier"


import contextlib

from django.conf import settings
from rest_framework.settings import api_settings


@contextlib.contextmanager
def taux_throttle(**rates):
    """Abaisse localement les taux de throttling.

    DRF capture DEFAULT_THROTTLE_RATES au chargement de chaque classe de
    throttle (attribut THROTTLE_RATES) : un simple reload() ne suffit pas une
    fois les modules importés — on réécrit donc aussi les attributs de classe.
    """
    from apps.core import throttling as module_throttles

    classes = [
        getattr(module_throttles, nom)
        for nom in dir(module_throttles)
        if nom.startswith("Throttle")
    ]
    with override_settings(
        REST_FRAMEWORK={**settings.REST_FRAMEWORK, "DEFAULT_THROTTLE_RATES": rates}
    ):
        api_settings.reload()
        for classe in classes:
            classe.THROTTLE_RATES = rates
        try:
            yield
        finally:
            api_settings.reload()
            for classe in classes:
                classe.THROTTLE_RATES = api_settings.DEFAULT_THROTTLE_RATES


class TestThrottling:
    def test_connexion_bloquee_apres_limite(self, referentiel, etudiant, capsys):
        api = APIClient()
        corps = {"identifiant": etudiant.matricule, "mot_de_passe": "FauxMotDePasse1!"}
        with taux_throttle(connexion="2/min"):
            for _ in range(2):
                api.post("/api/v1/auth/connexion", corps, format="json")
            reponse = api.post("/api/v1/auth/connexion", corps, format="json")
        assert reponse.status_code == 429
        assert reponse.data["code"] == "QUOTA_ATTEINT"

    def test_inscription_throttle(self, referentiel):
        api = APIClient()
        with taux_throttle(inscription="1/min"):
            api.post(
                "/api/v1/auth/inscription",
                {
                    "email": "x0@univ-douala.cm",
                    "matricule": "24G00333",
                    "nom": "N",
                    "prenom": "P",
                    "mot_de_passe": MOT_DE_PASSE,
                    "confirmation": MOT_DE_PASSE,
                    "id_promotion": referentiel["promotions"]["TC1"].id,
                },
                format="json",
            )
            # La 2e requête dans la même minute est bloquée (1/min)
            reponse = api.post(
                "/api/v1/auth/inscription",
                {
                    "email": "x1@univ-douala.cm",
                    "matricule": "24G00333",
                    "nom": "N",
                    "prenom": "P",
                    "mot_de_passe": MOT_DE_PASSE,
                    "confirmation": MOT_DE_PASSE,
                    "id_promotion": referentiel["promotions"]["TC1"].id,
                },
                format="json",
            )
        assert reponse.status_code == 429


class TestOps:
    def test_sante_public(self, api):
        reponse = api.get("/api/v1/sante")
        assert reponse.status_code == 200
        donnees = reponse.data["donnees"]
        assert donnees["api"] == "ok"
        assert donnees["base_de_donnees"] == "ok"
        assert donnees["version_api"] == "1.1.0"

    def test_v2_reserve_501(self, api):
        reponse = api.get("/api/v2/ia/assistant")
        assert reponse.status_code == 501
        assert reponse.data["code"] == "NOT_IMPLEMENTED"
        reponse = api.post("/api/v2/telegram/webhook", {}, format="json")
        assert reponse.status_code == 501
        assert reponse.data["code"] == "NOT_IMPLEMENTED"

    def test_journal_admin_avec_filtres(
        self, referentiel, administrateur, etudiant, depot_etudiant
    ):
        api = _api(administrateur)
        reponse = api.get("/api/v1/journal")
        assert reponse.status_code == 200
        reponse = api.get("/api/v1/journal", {"action": "DOCUMENT_DEPOT"})
        assert all(e["action"] == "DOCUMENT_DEPOT" for e in reponse.data["donnees"])
        reponse = api.get("/api/v1/journal", {"id_utilisateur": etudiant.id})
        assert all(
            e["utilisateur"] and e["utilisateur"]["id"] == etudiant.id
            for e in reponse.data["donnees"]
        )

    def test_journal_non_admin_403(self, referentiel, etudiant):
        assert _api(etudiant).get("/api/v1/journal").status_code == 403
