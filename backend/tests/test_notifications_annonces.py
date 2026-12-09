"""Tests RB10 + notifications (§3.7, §3.8) : annonces ciblées, lecture, emails."""

import pytest
from django.core import mail as django_mail
from rest_framework.test import APIClient

from apps.notifications.models import Notification
from tests.conftest import EMAIL_DOMAINE as EMAIL_DOMAINE_FIXTURE

pytestmark = pytest.mark.django_db


def _api(utilisateur):
    api = APIClient()
    api.force_authenticate(user=utilisateur)
    return api


class TestNotifications:
    def test_liste_filtre_et_lecture(
        self, api, referentiel, etudiant, moderateur, depot_etudiant
    ):
        # Le dépôt génère une notification pour le modérateur
        api.force_authenticate(user=moderateur)
        reponse = api.get("/api/v1/notifications")
        assert reponse.status_code == 200
        total = reponse.data["meta"]["pagination"]["total"]
        assert total >= 1
        id_notification = reponse.data["donnees"][0]["id"]

        reponse_filtre = api.get("/api/v1/notifications", {"lu": "false"})
        assert all(n["lu"] is False for n in reponse_filtre.data["donnees"])

        reponse_lecture = api.post(f"/api/v1/notifications/{id_notification}/lecture")
        assert reponse_lecture.status_code == 200
        assert reponse_lecture.data["donnees"]["lu"] is True

        # Une autre personne ne peut pas lire la notification d'un tiers
        reponse_tiers = api.post("/api/v1/notifications/999999/lecture")
        assert reponse_tiers.status_code == 404

    def test_lecture_totale(
        self, api, referentiel, moderateur, depot_etudiant, depot_enseignant
    ):
        api.force_authenticate(user=moderateur)
        reponse = api.post("/api/v1/notifications/lecture-totale")
        assert reponse.status_code == 200
        reponse_liste = api.get("/api/v1/notifications", {"lu": "false"})
        assert reponse_liste.data["donnees"] == []


class TestAnnonces:
    def test_annonce_promotion_notifie_le_groupe(
        self, api, referentiel, enseignant, etudiant, etudiant_autre_promotion
    ):
        # Un étudiant de la promotion GIT-ING (cible de l'enseignant GIT)
        from tests.conftest import _creer_utilisateur

        etudiant_git = _creer_utilisateur(
            "24G07001",
            f"etudiant.git@{EMAIL_DOMAINE_FIXTURE}",
            "KOUMBA",
            "SERGE",
            "ETUDIANT",
            promotion=referentiel["promotions"]["GIT"],
        )
        # L'enseignant (département GIT) cible la promotion GIT-ING (P5)
        api.force_authenticate(user=enseignant)
        reponse = api.post(
            "/api/v1/annonces",
            {
                "titre": "Examen d'algorithmique — salle et horaires",
                "contenu": "L'examen aura lieu le 15/12/2026 de 08h à 10h en salle A2.",
                "type_cible": "PROMOTION",
                "id_cible": referentiel["promotions"]["GIT"].id,
            },
            format="json",
        )
        assert reponse.status_code == 201
        # Hors périmètre d'enseignement (défaut P5) : promotion TC1 → 403
        assert (
            api.post(
                "/api/v1/annonces",
                {
                    "titre": "TC1",
                    "contenu": "x",
                    "type_cible": "PROMOTION",
                    "id_cible": referentiel["promotions"]["TC1"].id,
                },
                format="json",
            ).status_code
            == 403
        )
        # Notification in-app + email au groupe cible (RB10) — l'étudiant GIT
        # reçoit l'annonce ; l'étudiant TC1 ne reçoit rien
        assert not Notification.objects.filter(
            id_destinataire=etudiant, type="ANNONCE"
        ).exists()
        assert Notification.objects.filter(
            id_destinataire=etudiant_git, type="ANNONCE"
        ).exists()
        assert len(django_mail.outbox) >= 1

    def test_visibilite_annonces_par_cible(
        self,
        api,
        referentiel,
        enseignant,
        etudiant,
        etudiant_autre_promotion,
        administrateur,
    ):
        api.force_authenticate(user=administrateur)
        api.post(
            "/api/v1/annonces",
            {
                "titre": "TC1",
                "contenu": "cible TC1",
                "type_cible": "PROMOTION",
                "id_cible": referentiel["promotions"]["TC1"].id,
            },
            format="json",
        )
        api.post(
            "/api/v1/annonces",
            {"titre": "Publique", "contenu": "tout le monde", "type_cible": "PUBLIC"},
            format="json",
        )
        reponses_etudiant = _api(etudiant).get("/api/v1/annonces")
        titres = {a["titre"] for a in reponses_etudiant.data["donnees"]}
        assert {"TC1", "Publique"} <= titres
        reponses_autre = _api(etudiant_autre_promotion).get("/api/v1/annonces")
        titres_autre = {a["titre"] for a in reponses_autre.data["donnees"]}
        assert "TC1" not in titres_autre  # ciblée sur une autre promotion
        assert "Publique" in titres_autre

    def test_moderateur_limite_a_son_perimetre(self, api, referentiel, moderateur):
        api.force_authenticate(user=moderateur)
        # dans le périmètre (département GIT) → autorisé
        reponse = api.post(
            "/api/v1/annonces",
            {
                "titre": "GIT",
                "contenu": "cible GIT",
                "type_cible": "DEPARTEMENT",
                "id_cible": referentiel["departements"]["GIT"].id,
            },
            format="json",
        )
        assert reponse.status_code == 201
        # hors périmètre (GMSI) → 403
        reponse = api.post(
            "/api/v1/annonces",
            {
                "titre": "GMSI",
                "contenu": "hors périmètre",
                "type_cible": "DEPARTEMENT",
                "id_cible": referentiel["departements"]["GMSI"].id,
            },
            format="json",
        )
        assert reponse.status_code == 403

    def test_public_reserve_admin(self, api, referentiel, enseignant, administrateur):
        api.force_authenticate(user=enseignant)
        assert (
            api.post(
                "/api/v1/annonces",
                {"titre": "Public enseignant", "contenu": "x", "type_cible": "PUBLIC"},
                format="json",
            ).status_code
            == 403
        )  # décision d'implémentation : PUBLIC réservé à l'admin (P5)
        api.force_authenticate(user=administrateur)
        assert (
            api.post(
                "/api/v1/annonces",
                {
                    "titre": "Communiqué officiel",
                    "contenu": "x",
                    "type_cible": "PUBLIC",
                },
                format="json",
            ).status_code
            == 201
        )

    def test_suppression_admin_ou_auteur(
        self, api, referentiel, enseignant, etudiant, administrateur
    ):
        api.force_authenticate(user=enseignant)
        id_annonce = api.post(
            "/api/v1/annonces",
            {
                "titre": "GIT info",
                "contenu": "x",
                "type_cible": "PROMOTION",
                "id_cible": referentiel["promotions"]["GIT"].id,
            },
            format="json",
        ).data["donnees"]["id"]
        # L'étudiant ne peut pas supprimer
        api.force_authenticate(user=etudiant)
        assert api.delete(f"/api/v1/annonces/{id_annonce}").status_code == 403
        # L'admin peut tout supprimer
        api.force_authenticate(user=administrateur)
        assert api.delete(f"/api/v1/annonces/{id_annonce}").status_code == 200
