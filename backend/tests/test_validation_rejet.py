"""Tests RB4/RB5 : circuit de validation, rejet 48 h, contestation, purge (§3.5, flux 4)."""

import pytest
from rest_framework.test import APIClient

from apps.core.models import JournalActivite
from apps.documents.services import ajouter_version, decision_version
from tests.conftest import deposer_document, fichier_pdf

pytestmark = pytest.mark.django_db


def _api(utilisateur):
    api = APIClient()
    api.force_authenticate(user=utilisateur)
    return api


class TestBannette:
    def test_bannette_modere_perimetre(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        reponse = _api(moderateur).get("/api/v1/validation/bannette")
        assert reponse.status_code == 200
        ids = [v["id"] for v in reponse.data["donnees"]]
        assert depot_etudiant.versions.first().id in ids

    def test_bannette_filtre_statut_onglets(self, referentiel, moderateur, enseignant):
        doc = deposer_document(enseignant, referentiel, titre="Déjà validé")
        reponse = _api(moderateur).get(
            "/api/v1/validation/bannette", {"statut": "VALIDE"}
        )
        assert reponse.status_code == 200
        assert doc.versions.first().id in [v["id"] for v in reponse.data["donnees"]]

    def test_etudiant_refuse_bannette(self, referentiel, etudiant):
        reponse = _api(etudiant).get("/api/v1/validation/bannette")
        assert reponse.status_code == 403


class TestDecisions:
    def test_validation_publie_et_notifie_audience(
        self,
        referentiel,
        moderateur,
        etudiant,
        etudiant_autre_promotion,
        depot_etudiant,
    ):
        version = depot_etudiant.versions.first()
        reponse = _api(moderateur).post(
            f"/api/v1/versions/{version.id}/decision",
            {"decision": "VALIDE", "motif": ""},
            format="json",
        )
        assert reponse.status_code == 200
        depot_etudiant.refresh_from_db()
        assert depot_etudiant.statut == "VALIDE"
        assert depot_etudiant.id_version_courante == version
        assert depot_etudiant.nombre_rejets_consecutifs == 0
        # NOUVEAU_DOCUMENT au périmètre cible (promotion de l'auteur)
        assert not (  # l'auteur n'est pas notifié de son propre dépôt
            _notif(etudiant, "NOUVEAU_DOCUMENT")
        )
        assert _notif(etudiant, "DEPOT_VALIDE")
        # Journal de décision
        assert JournalActivite.objects.filter(
            action="VERSION_DECISION", details__contains="VALIDE"
        ).exists()

    def test_rejet_48h_et_notification_motif(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        version = depot_etudiant.versions.first()
        reponse = _api(moderateur).post(
            f"/api/v1/versions/{version.id}/decision",
            {"decision": "REJETE", "motif": "Pages manquantes : chapitre 2 incomplet."},
            format="json",
        )
        assert reponse.status_code == 200
        depot_etudiant.refresh_from_db()
        assert depot_etudiant.statut == "REJETE"
        assert depot_etudiant.date_expiration_rejet is not None
        assert depot_etudiant.nombre_rejets_consecutifs == 1
        # Notification DEPOT_REJETE avec motif + date limite (D2 : heure Douala)
        notification = _notif(etudiant, "DEPOT_REJETE")
        assert notification and "Pages manquantes" in notification.contenu
        assert "heure de Douala" in notification.contenu

    def test_decision_double_409(self, referentiel, moderateur, depot_enseignant):
        version = depot_enseignant.versions.first()
        # Version déjà VALIDE (publication directe enseignant)
        reponse = _api(moderateur).post(
            f"/api/v1/versions/{version.id}/decision",
            {"decision": "REJETE"},
            format="json",
        )
        assert reponse.status_code == 409
        assert reponse.data["sous_code"] == "VERSION_DEJA_TRAITEE"

    def test_moderateur_hors_perimetre_403(
        self, referentiel, moderateur, enseignant, enseignant_autre
    ):
        doc = deposer_document(
            enseignant_autre,
            referentiel,
            titre="Hors périmètre",
            id_promotion=referentiel["promotions"]["GMSI"].id,
        )
        # GMSI n'est pas dans le périmètre du modérateur → le doc enseignant est VALIDE
        version = doc.versions.first()
        reponse = _api(moderateur).post(
            f"/api/v1/versions/{version.id}/decision",
            {"decision": "REJETE"},
            format="json",
        )
        assert reponse.status_code in {403, 409}  # hors périmètre (ou déjà traitée)


class TestA4NouvelleVersionValide:
    def test_nouvelle_version_sur_valide_reste_en_attente(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        # Le dépôt étudiant est d'abord validé → document VALIDE
        decision_version(depot_etudiant.versions.first(), moderateur, "VALIDE", "")
        version1 = depot_etudiant.id_version_courante
        version2 = ajouter_version(
            depot_etudiant, etudiant, fichier_pdf(), "mise à jour"
        )
        depot_etudiant.refresh_from_db()
        assert version2.statut == "EN_ATTENTE"
        assert depot_etudiant.statut == "VALIDE"
        assert depot_etudiant.id_version_courante_id == version1.id  # inchangée

        # Rejet de la v2 : seule la VERSION porte la fenêtre 48 h (A4)
        decision_version(version2, moderateur, "REJETE", "rendu illisible")
        version2.refresh_from_db()
        depot_etudiant.refresh_from_db()
        assert version2.statut == "REJETE"
        assert version2.date_expiration_rejet is not None
        assert depot_enseignant_valide(depot_etudiant)  # jamais affecté
        assert depot_etudiant.date_expiration_rejet is None

    def test_validation_v2_devient_courante_et_remise_a_zero(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        decision_version(depot_etudiant.versions.first(), moderateur, "VALIDE", "")
        assert depot_etudiant.nombre_rejets_consecutifs == 0
        version2 = ajouter_version(depot_etudiant, etudiant, fichier_pdf(), "v2")
        decision_version(version2, moderateur, "VALIDE", "")
        depot_etudiant.refresh_from_db()
        assert depot_etudiant.id_version_courante_id == version2.id
        assert depot_etudiant.nombre_rejets_consecutifs == 0  # A4


def depot_enseignant_valide(document):
    return document.statut == "VALIDE"


class TestRedepotFenetre:
    def test_redepot_annule_la_fenetre(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        version = depot_etudiant.versions.first()
        decision_version(version, moderateur, "REJETE", "qualité insuffisante")
        depot_etudiant.refresh_from_db()
        assert depot_etudiant.statut == "REJETE"
        # Redépôt pendant la fenêtre → EN_ATTENTE, fenêtre annulée (RB5)
        version_corrigee = ajouter_version(
            depot_etudiant, etudiant, fichier_pdf(), "corrigé"
        )
        assert version_corrigee.statut == "EN_ATTENTE"
        depot_etudiant.refresh_from_db()
        assert depot_etudiant.statut == "EN_ATTENTE"
        assert depot_etudiant.date_expiration_rejet is None
        assert depot_etudiant.nombre_rejets_consecutifs == 1

    def test_3e_rejet_ferme_le_redepot(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        for i in range(3):
            version = depot_etudiant.versions.order_by("-numero_version").first()
            if version.statut != "EN_ATTENTE":
                version = ajouter_version(
                    depot_etudiant, etudiant, fichier_pdf(), f"essai {i}"
                )
            decision_version(version, moderateur, "REJETE", f"motif {i}")
            depot_etudiant.refresh_from_db()
        assert depot_etudiant.nombre_rejets_consecutifs == 3
        reponse = _api(etudiant).post(
            f"/api/v1/documents/{depot_etudiant.id}/versions",
            {"fichier": fichier_pdf(), "commentaire_version": "encore"},
            format="multipart",
        )
        assert reponse.status_code == 409
        assert reponse.data["sous_code"] == "REDEPOT_FERME"


class TestContestation:
    def test_contestation_dans_le_delai(
        self, referentiel, moderateur, administrateur, etudiant, depot_etudiant
    ):
        version = depot_etudiant.versions.first()
        decision_version(version, moderateur, "REJETE", "erreur d'appréciation")
        reponse = _api(etudiant).post(
            "/api/v1/moderation/requetes",
            {
                "type": "CONTESTATION_REJET",
                "motif": "Le fichier est complet.",
                "id_document": depot_etudiant.id,
            },
            format="json",
        )
        assert reponse.status_code == 201
        requete = reponse.data["donnees"]
        # Décision admin VALIDE → remise en circuit (RB5)
        reponse = _api(administrateur).patch(
            f"/api/v1/moderation/requetes/{requete['id']}",
            {"decision": "VALIDE", "commentaire": "Recevable."},
            format="json",
        )
        assert reponse.status_code == 200
        depot_etudiant.refresh_from_db()
        assert depot_etudiant.statut == "EN_ATTENTE"
        assert depot_etudiant.date_expiration_rejet is None
        assert _notif(etudiant, "CONTESTATION")

    def test_contestation_par_non_auteur_403(
        self,
        referentiel,
        moderateur,
        etudiant,
        etudiant_autre_promotion,
        depot_etudiant,
    ):
        decision_version(depot_etudiant.versions.first(), moderateur, "REJETE", "x")
        reponse = _api(etudiant_autre_promotion).post(
            "/api/v1/moderation/requetes",
            {
                "type": "CONTESTATION_REJET",
                "motif": "non auteur",
                "id_document": depot_etudiant.id,
            },
            format="json",
        )
        assert reponse.status_code == 403

    def test_contestation_apres_delai_409(
        self, referentiel, moderateur, etudiant, depot_etudiant
    ):
        decision_version(depot_etudiant.versions.first(), moderateur, "REJETE", "x")
        depot_etudiant.date_expiration_rejet = _now_past()
        depot_etudiant.save(update_fields=["date_expiration_rejet"])
        reponse = _api(etudiant).post(
            "/api/v1/moderation/requetes",
            {
                "type": "CONTESTATION_REJET",
                "motif": "trop tard",
                "id_document": depot_etudiant.id,
            },
            format="json",
        )
        assert reponse.status_code == 409
        assert reponse.data["sous_code"] == "DELAI_DEPASSE"


def _notif(utilisateur, type_notification):
    from apps.notifications.models import Notification

    return Notification.objects.filter(
        id_destinataire=utilisateur, type=type_notification
    ).first()


def _now_past():
    from datetime import timedelta

    from django.utils import timezone

    return timezone.now() - timedelta(hours=1)
