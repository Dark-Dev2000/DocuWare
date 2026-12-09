"""Tests RB1/D19 : inscription, vérification email, connexion, jetons (§3.1)."""

import pytest
from django.core import mail as django_mail
from django.utils import timezone
from rest_framework.test import APIClient

from apps.users.models import CodeVerification, Utilisateur
from tests.conftest import MOT_DE_PASSE, connecter

pytestmark = pytest.mark.django_db


def inscription_payload(referentiel, **surcharge):
    donnees = {
        "email": f"nouveau.{surcharge.get('matricule', '24G99999')}@univ-douala.cm".lower(),
        "matricule": "24G99999",
        "id_promotion": referentiel["promotions"]["TC1"].id,
        "nom": "NGONO",
        "prenom": "PAULINE",
        "mot_de_passe": MOT_DE_PASSE,
        "confirmation": MOT_DE_PASSE,
    }
    donnees.update(surcharge)
    return donnees


class TestInscription:
    def test_inscription_etudiant_role_deduit(self, api, referentiel):
        reponse = api.post(
            "/api/v1/auth/inscription", inscription_payload(referentiel), format="json"
        )
        assert reponse.status_code == 201
        donnees = reponse.data["donnees"]
        assert (
            donnees["utilisateur"]["role"] == "ETUDIANT"
        )  # D19 : rôle déduit du matricule
        assert donnees["utilisateur"]["statut_compte"] == "EN_ATTENTE"
        utilisateur = Utilisateur.objects.get(matricule="24G99999")
        assert utilisateur.id_promotion_id == referentiel["promotions"]["TC1"].id
        assert (
            utilisateur.id_departement_id
            == referentiel["filieres"]["TC1"].departement_id
        )
        assert len(django_mail.outbox) == 1  # code envoyé par email
        assert "valable 15 minutes" in donnees["message"]

    def test_inscription_enseignant_matricule_numerique(self, api, referentiel):
        payload = inscription_payload(
            referentiel, matricule="1234567", email="prof.1234567@univ-douala.cm"
        )
        reponse = api.post("/api/v1/auth/inscription", payload, format="json")
        assert reponse.status_code == 201
        assert reponse.data["donnees"]["utilisateur"]["role"] == "ENSEIGNANT"
        utilisateur = Utilisateur.objects.get(matricule="1234567")
        assert utilisateur.id_promotion_id is None  # ignoré pour un enseignant (D19)

    def test_matricule_inconnu_matricule_non_reconnu(self, api, referentiel):
        payload = inscription_payload(referentiel, matricule="ZZ00A")
        reponse = api.post("/api/v1/auth/inscription", payload, format="json")
        assert reponse.status_code == 400
        assert reponse.data["code"] == "VALIDATION_ERREUR"
        assert reponse.data["sous_code"] == "MATRICULE_NON_RECONNU"

    def test_promotion_obligatoire_etudiant(self, api, referentiel):
        payload = inscription_payload(referentiel)
        payload.pop("id_promotion")
        reponse = api.post("/api/v1/auth/inscription", payload, format="json")
        assert reponse.status_code == 400
        assert "id_promotion" in reponse.data["erreurs"]

    def test_doublon_neutre_409(self, api, referentiel, etudiant):
        payload = inscription_payload(referentiel, email=etudiant.email.lower())
        reponse = api.post("/api/v1/auth/inscription", payload, format="json")
        assert reponse.status_code == 409
        assert reponse.data["code"] == "CONFLIT"
        assert reponse.data["sous_code"] == "EMAIL_OU_MATRICULE_PRIS"
        # Message neutre (C3) : ne révèle ni l'email ni le matricule existant
        assert etudiant.email not in reponse.data["message"]

    def test_email_non_institutionnel_refuse(self, api, referentiel):
        payload = inscription_payload(referentiel, email="pirate@gmail.com")
        reponse = api.post("/api/v1/auth/inscription", payload, format="json")
        assert reponse.status_code == 400
        assert "email" in reponse.data["erreurs"]

    def test_mot_de_passe_faible_refuse(self, api, referentiel):
        payload = inscription_payload(
            referentiel, mot_de_passe="faible123", confirmation="faible123"
        )
        reponse = api.post("/api/v1/auth/inscription", payload, format="json")
        assert reponse.status_code == 400
        assert "mot_de_passe" in reponse.data["erreurs"]

    def test_confirmation_incoherente(self, api, referentiel):
        payload = inscription_payload(referentiel, confirmation="AutreMotDePasse1!")
        reponse = api.post("/api/v1/auth/inscription", payload, format="json")
        assert reponse.status_code == 400
        assert "confirmation" in reponse.data["erreurs"]


class TestVerificationEmail:
    def _compte_en_attente(self, api, referentiel):
        api.post(
            "/api/v1/auth/inscription", inscription_payload(referentiel), format="json"
        )
        return Utilisateur.objects.get(matricule="24G99999")

    def test_verification_reussie_active_le_compte(self, api, referentiel):
        utilisateur = self._compte_en_attente(api, referentiel)
        code = (
            CodeVerification.objects.filter(email=utilisateur.email)
            .latest("date_creation")
            .code
        )
        reponse = api.post(
            "/api/v1/auth/verification-email",
            {"email": utilisateur.email, "code": code},
            format="json",
        )
        assert reponse.status_code == 200
        utilisateur.refresh_from_db()
        assert utilisateur.statut_compte == "ACTIF"
        assert utilisateur.email_verifie is True

    def test_code_invalide_code_invalide(self, api, referentiel):
        utilisateur = self._compte_en_attente(api, referentiel)
        reponse = api.post(
            "/api/v1/auth/verification-email",
            {"email": utilisateur.email, "code": "000000"},
            format="json",
        )
        assert reponse.status_code == 400
        assert reponse.data["sous_code"] == "CODE_INVALIDE"

    def test_code_expire(self, api, referentiel):
        utilisateur = self._compte_en_attente(api, referentiel)
        code = CodeVerification.objects.filter(email=utilisateur.email).latest(
            "date_creation"
        )
        code.expiration = timezone.now() - timezone.timedelta(minutes=1)
        code.save(update_fields=["expiration"])
        reponse = api.post(
            "/api/v1/auth/verification-email",
            {"email": utilisateur.email, "code": code.code},
            format="json",
        )
        assert reponse.status_code == 400
        assert reponse.data["sous_code"] == "CODE_EXPIRE"

    def test_cinq_tentatives_epuisees(self, api, referentiel):
        utilisateur = self._compte_en_attente(api, referentiel)
        for _ in range(5):
            reponse = api.post(
                "/api/v1/auth/verification-email",
                {"email": utilisateur.email, "code": "000000"},
                format="json",
            )
        assert reponse.status_code == 400
        assert reponse.data["sous_code"] == "CODE_TENTATIVES_EPUISEES"

    def test_renvoi_code(self, api, referentiel):
        utilisateur = self._compte_en_attente(api, referentiel)
        nombre_codes = CodeVerification.objects.filter(email=utilisateur.email).count()
        reponse = api.post(
            "/api/v1/auth/renvoi-code", {"email": utilisateur.email}, format="json"
        )
        assert reponse.status_code == 200
        assert (
            CodeVerification.objects.filter(email=utilisateur.email).count()
            > nombre_codes
        )
        # Les anciens codes sont invalidés
        anciens = CodeVerification.objects.filter(email=utilisateur.email).order_by(
            "-date_creation"
        )[1:]
        assert all(c.consomme for c in anciens)


class TestConnexion:
    def _compte_actif(self, api, referentiel):
        api.post(
            "/api/v1/auth/inscription", inscription_payload(referentiel), format="json"
        )
        utilisateur = Utilisateur.objects.get(matricule="24G99999")
        utilisateur.statut_compte = "ACTIF"
        utilisateur.email_verifie = True
        utilisateur.save(update_fields=["statut_compte", "email_verifie"])
        return utilisateur

    def test_connexion_par_matricule_et_par_email(self, api, referentiel):
        utilisateur = self._compte_actif(api, referentiel)
        for identifiant in (utilisateur.matricule, utilisateur.email):
            reponse = api.post(
                "/api/v1/auth/connexion",
                {"identifiant": identifiant, "mot_de_passe": MOT_DE_PASSE},
                format="json",
            )
            assert reponse.status_code == 200
            donnees = reponse.data["donnees"]
            assert donnees["access"] and donnees["refresh"]
            assert donnees["profil"]["role"] == "ETUDIANT"

    def test_identifiants_invalides_message_identique(self, api, referentiel):
        utilisateur = self._compte_actif(api, referentiel)
        mauvais = [
            {"identifiant": utilisateur.email, "mot_de_passe": "MauvaisMotDePasse1!"},
            {"identifiant": "inconnu@univ-douala.cm", "mot_de_passe": MOT_DE_PASSE},
        ]
        reponses = [
            api.post("/api/v1/auth/connexion", corps, format="json")
            for corps in mauvais
        ]
        assert all(r.status_code == 401 for r in reponses)
        assert all(r.data["code"] == "IDENTIFIANTS_INVALIDES" for r in reponses)
        # C2 : exactement le même message pour inconnu et mauvais mot de passe
        assert reponses[0].data["message"] == reponses[1].data["message"]

    def test_email_non_verifie_403(self, api, referentiel):
        api.post(
            "/api/v1/auth/inscription", inscription_payload(referentiel), format="json"
        )
        reponse = api.post(
            "/api/v1/auth/connexion",
            {"identifiant": "24G99999", "mot_de_passe": MOT_DE_PASSE},
            format="json",
        )
        assert reponse.status_code == 403
        assert reponse.data["code"] == "EMAIL_NON_VERIFIE"

    def test_compte_suspendu_403(self, api, referentiel, etudiant):
        etudiant.statut_compte = "SUSPENDU"
        etudiant.save(update_fields=["statut_compte"])
        reponse = api.post(
            "/api/v1/auth/connexion",
            {"identifiant": etudiant.matricule, "mot_de_passe": MOT_DE_PASSE},
            format="json",
        )
        assert reponse.status_code == 403
        assert reponse.data["code"] == "COMPTE_SUSPENDU"


class TestJetons:
    def _jetons(self, api, utilisateur):
        reponse = api.post(
            "/api/v1/auth/connexion",
            {"identifiant": utilisateur.matricule, "mot_de_passe": MOT_DE_PASSE},
            format="json",
        )
        return reponse.data["donnees"]

    def test_rotation_refresh(self, api, referentiel, etudiant):
        jetons = self._jetons(api, etudiant)
        reponse = api.post(
            "/api/v1/auth/rafraichissement",
            {"refresh": jetons["refresh"]},
            format="json",
        )
        assert reponse.status_code == 200
        nouveau_refresh = reponse.data["donnees"]["refresh"]
        assert nouveau_refresh != jetons["refresh"]
        # L'ancien refresh est blacklisté après rotation
        reponse_2 = api.post(
            "/api/v1/auth/rafraichissement",
            {"refresh": jetons["refresh"]},
            format="json",
        )
        assert reponse_2.status_code == 401
        assert reponse_2.data["code"] == "AUTHENTIFICATION_REQUISE"

    def test_deconnexion_blackliste(self, api, referentiel, etudiant):
        jetons = self._jetons(api, etudiant)
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {jetons['access']}")
        reponse = client.post(
            "/api/v1/auth/deconnexion", {"refresh": jetons["refresh"]}, format="json"
        )
        assert reponse.status_code == 200
        reponse_2 = api.post(
            "/api/v1/auth/rafraichissement",
            {"refresh": jetons["refresh"]},
            format="json",
        )
        assert reponse_2.status_code == 401

    def test_claims_personnalises(self, api, referentiel, etudiant):
        jetons = self._jetons(api, etudiant)
        import jwt as jwt_lib
        from django.conf import settings

        payload = jwt_lib.decode(
            jetons["access"], settings.SECRET_KEY, algorithms=["HS256"]
        )
        assert payload["role"] == "ETUDIANT"
        assert payload["matricule"] == etudiant.matricule

    def test_auth_moi(self, api, etudiant):
        connecter(api, etudiant)
        reponse = api.get("/api/v1/auth/moi")
        assert reponse.status_code == 200
        donnees = reponse.data["donnees"]
        assert donnees["role"] == "ETUDIANT"
        assert donnees["promotion"]["annee_academique"] == "2026-2027"
        assert "notifications_non_lues" in donnees


class TestMotDePasse:
    def test_oubli_reponse_neutre(self, api, etudiant):
        for email in (etudiant.email, "inconnu@univ-douala.cm"):
            reponse = api.post(
                "/api/v1/auth/mot-de-passe/oubli", {"email": email}, format="json"
            )
            assert reponse.status_code == 200
        # Un seul email envoyé : l'inconnu ne déclenche rien (pas d'énumération)
        assert len(django_mail.outbox) == 1

    def test_reinitialisation_avec_jeton(self, api, etudiant):
        api.post(
            "/api/v1/auth/mot-de-passe/oubli", {"email": etudiant.email}, format="json"
        )
        corps = django_mail.outbox[-1]
        jeton = [part for part in corps.body.split() if "jeton=" in part][0].split(
            "jeton="
        )[1]
        nouveau = "NouveauMotDePasse1!"
        reponse = api.post(
            "/api/v1/auth/mot-de-passe/reinitialisation",
            {"jeton": jeton, "nouveau_mot_de_passe": nouveau},
            format="json",
        )
        assert reponse.status_code == 200
        etudiant.refresh_from_db()
        assert etudiant.check_password(nouveau)

    def test_jeton_invalide(self, api, etudiant):
        reponse = api.post(
            "/api/v1/auth/mot-de-passe/reinitialisation",
            {"jeton": "jeton-false:1", "nouveau_mot_de_passe": "NouveauMotDePasse1!"},
            format="json",
        )
        assert reponse.status_code == 400
        assert reponse.data["code"] == "VALIDATION_ERREUR"

    def test_changement_connecte(self, api, etudiant):
        connecter(api, etudiant)
        reponse = api.patch(
            "/api/v1/auth/mot-de-passe",
            {
                "ancien_mot_de_passe": MOT_DE_PASSE,
                "nouveau_mot_de_passe": "EncorePlusFort1!",
            },
            format="json",
        )
        assert reponse.status_code == 200
        etudiant.refresh_from_db()
        assert etudiant.check_password("EncorePlusFort1!")

    def test_changement_ancien_incorrect(self, api, etudiant):
        connecter(api, etudiant)
        reponse = api.patch(
            "/api/v1/auth/mot-de-passe",
            {
                "ancien_mot_de_passe": "Faux1!",
                "nouveau_mot_de_passe": "EncorePlusFort1!",
            },
            format="json",
        )
        assert reponse.status_code == 400
        assert "ancien_mot_de_passe" in reponse.data["erreurs"]
