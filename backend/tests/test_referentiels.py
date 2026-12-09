"""Tests §3.3 : référentiels académiques (publics pour A1) + enveloppe/pagination (§2.3/§2.5)."""

import pytest

pytestmark = pytest.mark.django_db


class TestReferentiels:
    def test_departements_public_avec_compteurs(
        self, api, referentiel, depot_enseignant
    ):
        reponse = api.get("/api/v1/departements")
        assert reponse.status_code == 200
        donnees = reponse.data["donnees"]
        codes = {d["code"] for d in donnees}
        assert {"GIT", "TC", "GMSI"} <= codes
        # A1 : PUBLIC (aucune authentification)
        assert reponse.data["succes"] is True

    def test_filieres_public_filtre_departement(self, api, referentiel):
        reponse = api.get(
            "/api/v1/filieres",
            {"id_departement": referentiel["departements"]["GIT"].id},
        )
        assert reponse.status_code == 200
        codes = {f["code"] for f in reponse.data["donnees"]}
        assert "GIT-ING" in codes
        assert "TC1" not in codes

    def test_promotions_public_filtre_filiere(self, api, referentiel):
        reponse = api.get(
            "/api/v1/promotions", {"id_filiere": referentiel["filieres"]["TC1"].id}
        )
        assert reponse.status_code == 200
        assert reponse.data["donnees"][0]["annee_academique"] == "2026-2027"

    def test_modules_authentifie(self, api, referentiel, etudiant):
        reponse_sans_auth = api.get("/api/v1/modules")
        assert reponse_sans_auth.status_code == 401
        connecter_test(api, etudiant)
        reponse = api.get(
            "/api/v1/modules", {"id_filiere": referentiel["filieres"]["GIT"].id}
        )
        assert reponse.status_code == 200
        assert {m["code"] for m in reponse.data["donnees"]} == {"BD3"}

    def test_referentiels_complet(self, api, referentiel, etudiant):
        connecter_test(api, etudiant)
        reponse = api.get("/api/v1/referentiels")
        assert reponse.status_code == 200
        donnees = reponse.data["donnees"]
        assert len(donnees["types_documents"]) == 4
        assert donnees["types_documents"][0]["visibilite_defaut"] in {
            "PUBLIC",
            "FILIERE",
            "PROMOTION",
            "DEPARTEMENT",
            "RESTREINT",
        }
        assert {"pdf", "png"} <= {e["code"] for e in donnees["extensions"]}
        assert {"2026-2027"} <= set(donnees["annees_academiques"])
        regle = donnees["regles_type_extension"][0]
        assert {"id_type_document", "id_extension"} <= set(regle.keys())

    def test_parametre_invalide_400(self, api, referentiel):
        reponse = api.get("/api/v1/filieres", {"id_departement": "abc"})
        assert reponse.status_code == 400
        assert reponse.data["code"] == "VALIDATION_ERREUR"


def connecter_test(api, utilisateur):
    api.force_authenticate(user=utilisateur)


class TestEnveloppe:
    def test_enveloppe_succes_liste_non_paginee(self, api, referentiel):
        reponse = api.get("/api/v1/departements")
        assert set(reponse.data.keys()) == {"succes", "donnees"}
        assert reponse.data["succes"] is True

    def test_enveloppe_401(self, api, referentiel):
        reponse = api.get("/api/v1/auth/moi")
        assert reponse.status_code == 401
        assert reponse.data["code"] == "AUTHENTIFICATION_REQUISE"
        assert reponse.data["succes"] is False

    def test_enveloppe_404(self, api, referentiel, etudiant):
        connecter_test(api, etudiant)
        reponse = api.get("/api/v1/documents/999999")
        assert reponse.status_code == 404
        assert reponse.data["code"] == "INTROUVABLE"

    def test_taille_page_max_100(self, api, referentiel, etudiant):
        connecter_test(api, etudiant)
        reponse = api.get("/api/v1/documents", {"taille_page": "101"})
        assert reponse.status_code == 400
        assert reponse.data["code"] == "VALIDATION_ERREUR"
        assert "taille_page" in reponse.data["erreurs"]

    def test_pagination_meta(self, api, referentiel, etudiant, depot_etudiant):
        connecter_test(api, etudiant)
        reponse = api.get("/api/v1/documents", {"taille_page": "5"})
        assert reponse.status_code == 200
        meta = reponse.data["meta"]["pagination"]
        assert meta["page"] == 1
        assert meta["taille_page"] == 5
        assert meta["total"] >= 1
        assert meta["pages"] == max(1, -(-meta["total"] // 5))

    def test_tri_invalide_400(self, api, referentiel, etudiant):
        connecter_test(api, etudiant)
        reponse = api.get("/api/v1/documents", {"tri": "magique"})
        assert reponse.status_code == 400
        assert "tri" in reponse.data["erreurs"]
