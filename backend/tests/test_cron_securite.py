"""Tests RB15/B1 : cron protégés par secret, purge des rejets, relance idempotente."""

from datetime import timedelta

import pytest
from rest_framework.test import APIClient

from apps.core.models import JournalActivite
from apps.documents.models import Document, VersionDocument
from apps.documents.services import decision_version
from apps.notifications.models import Notification
from tests.conftest import fichier_pdf

pytestmark = pytest.mark.django_db

SECRET = "secret-cron-de-test"


def _client_cron(secret=SECRET):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {secret}")
    return api


@pytest.fixture(autouse=True)
def secret_cron(settings):
    settings.CRON_SECRET = SECRET


class TestProtectionCron:
    def test_sans_secret_401(self, api):
        assert api.get("/api/v1/cron/purge-rejets").status_code == 401
        assert api.get("/api/v1/cron/relance-moderateurs").status_code == 401

    def test_mauvais_secret_401(self):
        reponse = _client_cron("mauvais").get("/api/v1/cron/purge-rejets")
        assert reponse.status_code == 401
        assert reponse.data["code"] == "AUTHENTIFICATION_REQUISE"

    def test_bon_secret_200(self):
        reponse = _client_cron().get("/api/v1/cron/purge-rejets")
        assert reponse.status_code == 200
        assert "documents_supprimes" in reponse.data["donnees"]


class TestPurgeRejets:
    def test_purge_document_rejete_expire(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        decision_version(
            depot_etudiant.versions.first(), moderateur, "REJETE", "qualité"
        )
        depot_etudiant.date_expiration_rejet = _passe()
        depot_etudiant.save(update_fields=["date_expiration_rejet"])

        reponse = _client_cron().get("/api/v1/cron/purge-rejets")
        assert reponse.data["donnees"]["documents_supprimes"] == 1
        assert not Document.objects.filter(id=depot_etudiant.id).exists()
        assert JournalActivite.objects.filter(action="DOCUMENT_PURGE").exists()

    def test_purge_epargne_contestation_en_cours(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        decision_version(
            depot_etudiant.versions.first(), moderateur, "REJETE", "qualité"
        )
        depot_etudiant.date_expiration_rejet = _passe()
        depot_etudiant.save(update_fields=["date_expiration_rejet"])
        from apps.moderation.models import RequeteModerateur

        RequeteModerateur.objects.create(
            type="CONTESTATION_REJET",
            motif="en cours",
            id_document=depot_etudiant,
            id_moderateur=None,
        )
        reponse = _client_cron().get("/api/v1/cron/purge-rejets")
        assert reponse.data["donnees"]["documents_supprimes"] == 0
        assert Document.objects.filter(id=depot_etudiant.id).exists()

    def test_purge_epargne_fenetre_non_expiree(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        decision_version(
            depot_etudiant.versions.first(), moderateur, "REJETE", "qualité"
        )
        reponse = _client_cron().get("/api/v1/cron/purge-rejets")
        assert reponse.data["donnees"]["documents_supprimes"] == 0
        assert Document.objects.filter(id=depot_etudiant.id).exists()

    def test_purge_version_seule_sur_document_valide(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        # A4 : le dépôt étudiant est validé puis une v2 rejetée et fenêtre expirée
        from apps.documents.services import ajouter_version

        decision_version(depot_etudiant.versions.first(), moderateur, "VALIDE", "")
        version2 = ajouter_version(depot_etudiant, etudiant, fichier_pdf(), "v2")
        decision_version(version2, moderateur, "REJETE", "rendu")
        version2.date_expiration_rejet = _passe()
        version2.save(update_fields=["date_expiration_rejet"])

        _client_cron().get("/api/v1/cron/purge-rejets")
        assert not VersionDocument.objects.filter(id=version2.id).exists()
        depot_etudiant.refresh_from_db()
        assert depot_etudiant.statut == "VALIDE"  # le document VALIDE reste
        assert JournalActivite.objects.filter(action="VERSION_PURGE").exists()


class TestRelanceModerateurs:
    def test_relance_apres_48h_et_idempotence(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        version = depot_etudiant.versions.first()
        VersionDocument.objects.filter(id=version.id).update(date_depot=_passe_heures())

        reponse = _client_cron().get("/api/v1/cron/relance-moderateurs")
        assert reponse.data["donnees"]["relances_envoyees"] >= 1
        assert Notification.objects.filter(
            id_destinataire=moderateur, type="RELANCE_MODERATEUR"
        ).exists()

        # Idempotent (B1) : aucun double envoi au second passage immédiat
        reponse2 = _client_cron().get("/api/v1/cron/relance-moderateurs")
        assert reponse2.data["donnees"]["relances_envoyees"] == 0

    def test_pas_de_relance_avant_48h(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        reponse = _client_cron().get("/api/v1/cron/relance-moderateurs")
        assert reponse.data["donnees"]["relances_envoyees"] == 0


def _passe():
    from django.utils import timezone

    return timezone.now() - timedelta(hours=49)


def _passe_heures():
    from django.utils import timezone

    return timezone.now() - timedelta(hours=49)
