"""Tests RB9/RB11/RB12 + périmètres : commentaires modérés, avertissements,
suspension C4, requêtes admin, désignation de périmètres (§3.9)."""

import pytest
from rest_framework.test import APIClient

from apps.core.models import JournalActivite
from apps.notifications.models import Notification
from apps.users.models import PerimetreModerateur
from tests.conftest import MOT_DE_PASSE, deposer_document

pytestmark = pytest.mark.django_db


def _api(utilisateur):
    api = APIClient()
    api.force_authenticate(user=utilisateur)
    return api


class TestCommentaires:
    def _depot_valide(self, referentiel, enseignant):
        return deposer_document(enseignant, referentiel, titre="Cours commentable")

    def test_commentaire_en_attente_masque_puis_valide(
        self, referentiel, enseignant, etudiant, moderateur
    ):
        doc = self._depot_valide(referentiel, enseignant)
        reponse = _api(etudiant).post(
            f"/api/v1/documents/{doc.id}/commentaires",
            {"contenu": "Merci pour ce document !"},
            format="json",
        )
        assert reponse.status_code == 201
        assert reponse.data["donnees"]["statut_moderation"] == "EN_ATTENTE"

        # Pas encore visible (seuls les VALIDES sont servis)
        reponse_liste = _api(etudiant).get(f"/api/v1/documents/{doc.id}/commentaires")
        assert reponse_liste.data["donnees"] == []

        # File du modérateur puis décision VALIDE
        reponse_file = _api(moderateur).get("/api/v1/moderation/commentaires")
        assert reponse_file.status_code == 200
        assert len(reponse_file.data["donnees"]) == 1
        id_commentaire = reponse_file.data["donnees"][0]["id"]
        reponse_decision = _api(moderateur).post(
            f"/api/v1/commentaires/{id_commentaire}/decision",
            {"decision": "VALIDE"},
            format="json",
        )
        assert reponse_decision.status_code == 200
        reponse_liste = _api(etudiant).get(f"/api/v1/documents/{doc.id}/commentaires")
        assert len(reponse_liste.data["donnees"]) == 1

    def test_commentaire_rejete_notifie_auteur(
        self, referentiel, enseignant, etudiant, moderateur
    ):
        doc = self._depot_valide(referentiel, enseignant)
        reponse = _api(etudiant).post(
            f"/api/v1/documents/{doc.id}/commentaires",
            {"contenu": "hors sujet"},
            format="json",
        )
        id_commentaire = reponse.data["donnees"]["id"]
        reponse_decision = _api(moderateur).post(
            f"/api/v1/commentaires/{id_commentaire}/decision",
            {"decision": "REJETE", "motif": "hors sujet"},
            format="json",
        )
        assert reponse_decision.status_code == 200
        assert (
            _api(etudiant)
            .get(f"/api/v1/documents/{doc.id}/commentaires")
            .data["donnees"]
            == []
        )
        notification = Notification.objects.filter(id_destinataire=etudiant).first()
        assert notification and "hors sujet" in notification.contenu

    def test_decider_deux_fois_409(self, referentiel, enseignant, etudiant, moderateur):
        doc = self._depot_valide(referentiel, enseignant)
        id_commentaire = (
            _api(etudiant)
            .post(
                f"/api/v1/documents/{doc.id}/commentaires",
                {"contenu": "ok"},
                format="json",
            )
            .data["donnees"]["id"]
        )
        _api(moderateur).post(
            f"/api/v1/commentaires/{id_commentaire}/decision",
            {"decision": "VALIDE"},
            format="json",
        )
        reponse = _api(moderateur).post(
            f"/api/v1/commentaires/{id_commentaire}/decision",
            {"decision": "REJETE"},
            format="json",
        )
        assert reponse.status_code == 409

    def test_commentaire_sans_acces_404(self, referentiel, enseignant, etudiant):
        doc = deposer_document(
            enseignant,
            referentiel,
            titre="Privé",
            id_promotion=referentiel["promotions"]["GMSI"].id,
        )
        reponse = _api(etudiant).post(
            f"/api/v1/documents/{doc.id}/commentaires",
            {"contenu": "pirate"},
            format="json",
        )
        assert reponse.status_code == 404


class TestAvertissements:
    def test_3_avertissements_suspendent(self, referentiel, moderateur, etudiant):
        for i in range(3):
            reponse = _api(moderateur).post(
                "/api/v1/moderation/avertissements",
                {"id_utilisateur": etudiant.id, "motif": f"infractions répétées #{i}"},
                format="json",
            )
            assert reponse.status_code == 201
        donnees = reponse.data["donnees"]
        assert donnees["compteur_avertissements"] == 3
        assert donnees["compte_suspendu"] is True
        etudiant.refresh_from_db()
        assert etudiant.statut_compte == "SUSPENDU"
        # Notification COMPTE_SUSPENDU + journal (D5)
        assert Notification.objects.filter(
            id_destinataire=etudiant, type="COMPTE_SUSPENDU"
        ).exists()
        assert JournalActivite.objects.filter(action="SUSPENSION_COMPTE").exists()

    def test_etudiant_ne_peut_pas_avertir(self, referentiel, etudiant, enseignant):
        reponse = _api(etudiant).post(
            "/api/v1/moderation/avertissements",
            {"id_utilisateur": enseignant.id, "motif": "abus de pouvoir"},
            format="json",
        )
        assert reponse.status_code == 403

    def test_reactivation_admin_remise_a_zero(
        self, referentiel, moderateur, administrateur, etudiant
    ):
        for i in range(3):
            _api(moderateur).post(
                "/api/v1/moderation/avertissements",
                {"id_utilisateur": etudiant.id, "motif": f"#{i}"},
                format="json",
            )
        reponse = _api(administrateur).patch(
            f"/api/v1/utilisateurs/{etudiant.id}",
            {"statut_compte": "ACTIF"},
            format="json",
        )
        assert reponse.status_code == 200
        etudiant.refresh_from_db()
        assert etudiant.statut_compte == "ACTIF"
        assert etudiant.nombre_avertissements == 0  # C4 : compteur remis à zéro

    def test_compte_suspended_access_token_refuse(
        self, referentiel, moderateur, etudiant
    ):
        # Session ouverte AVANT suspension via un vrai access token (C4)
        jetons = (
            _api(etudiant)
            .post(
                "/api/v1/auth/connexion",
                {"identifiant": etudiant.matricule, "mot_de_passe": MOT_DE_PASSE},
                format="json",
            )
            .data["donnees"]
        )
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {jetons['access']}")
        for i in range(3):
            _api(moderateur).post(
                "/api/v1/moderation/avertissements",
                {"id_utilisateur": etudiant.id, "motif": f"#{i}"},
                format="json",
            )
        # L'access token encore valide est refusé à chaque requête (C4)
        reponse = api.get("/api/v1/auth/moi")
        assert reponse.status_code == 403
        assert reponse.data["code"] == "COMPTE_SUSPENDU"


class TestRequetes:
    def test_suppression_document_executee_par_admin(
        self, referentiel, moderateur, administrateur, enseignant, depot_enseignant
    ):
        reponse = _api(moderateur).post(
            "/api/v1/moderation/requetes",
            {
                "type": "SUPPRESSION_DOCUMENT",
                "motif": "Contenu illicite",
                "id_document": depot_enseignant.id,
            },
            format="json",
        )
        assert reponse.status_code == 201
        id_requete = reponse.data["donnees"]["id"]
        reponse = _api(administrateur).patch(
            f"/api/v1/moderation/requetes/{id_requete}",
            {"decision": "VALIDE", "commentaire": "Confirmé"},
            format="json",
        )
        assert reponse.status_code == 200
        assert JournalActivite.objects.filter(action="DOCUMENT_SUPPRESSION").exists()
        # L'émetteur est notifié de la décision
        assert Notification.objects.filter(id_destinataire=moderateur).exists()

    def test_suppression_compte_anonymise(
        self, referentiel, moderateur, administrateur, enseignant, enseignant_autre
    ):
        doc = deposer_document(enseignant_autre, referentiel, titre="À garder")
        reponse = _api(moderateur).post(
            "/api/v1/moderation/requetes",
            {
                "type": "SUPPRESSION_COMPTE",
                "motif": "Compte d'essai",
                "id_utilisateur_cible": enseignant_autre.id,
            },
            format="json",
        )
        id_requete = reponse.data["donnees"]["id"]
        reponse = _api(administrateur).patch(
            f"/api/v1/moderation/requetes/{id_requete}",
            {"decision": "VALIDE"},
            format="json",
        )
        assert reponse.status_code == 200
        enseignant_autre.refresh_from_db()
        assert enseignant_autre.email.startswith("anonyme-")
        assert enseignant_autre.statut_compte == "SUSPENDU"
        # Le document VALIDE est conservé, l'auteur est l'anonymisé (D7/RB12)
        doc.refresh_from_db()
        assert doc.id_auteur_id == enseignant_autre.id
        assert doc.id_auteur.nom.startswith("Anonyme-")
        assert doc.id_auteur.prenom == "Compte supprimé"

    def test_requete_suppression_compte_admin_refusee(
        self, referentiel, moderateur, administrateur
    ):
        reponse = _api(moderateur).post(
            "/api/v1/moderation/requetes",
            {
                "type": "SUPPRESSION_COMPTE",
                "motif": "tentative",
                "id_utilisateur_cible": administrateur.id,
            },
            format="json",
        )
        assert reponse.status_code == 403

    def test_liste_admin_seulement(self, referentiel, moderateur, enseignant):
        assert _api(moderateur).get("/api/v1/moderation/requetes").status_code == 403
        assert _api(enseignant).get("/api/v1/moderation/requetes").status_code == 403


class TestPerimetres:
    def test_designation_attribue_role_moderateur(
        self, referentiel, administrateur, enseignant
    ):
        reponse = _api(administrateur).post(
            "/api/v1/moderation/perimetres",
            {
                "id_utilisateur": enseignant.id,
                "type_perimetre": "FILIERE",
                "id_cible": referentiel["filieres"]["GIT"].id,
            },
            format="json",
        )
        assert reponse.status_code == 201
        enseignant.refresh_from_db()
        assert enseignant.role == "MODERATEUR"  # rôle attribué si nécessaire (RB2)
        assert PerimetreModerateur.objects.filter(
            utilisateur=enseignant,
            type_perimetre="FILIERE",
            id_cible=referentiel["filieres"]["GIT"].id,
        ).exists()
        assert JournalActivite.objects.filter(action="DESIGNATION_PERIMETRE").exists()

    def test_tronc_commun_exige_filiere_tc(self, referentiel, administrateur):
        reponse = _api(administrateur).post(
            "/api/v1/moderation/perimetres",
            {
                "id_utilisateur": administrateur.id,
                "type_perimetre": "TRONC_COMMUN",
                "id_cible": referentiel["filieres"][
                    "GIT"
                ].id,  # INGENIEUR → invalide (A7)
            },
            format="json",
        )
        assert reponse.status_code == 404

    def test_retrait_perimetre(self, referentiel, administrateur, moderateur):
        perimetre = moderateur.perimetres.first()
        reponse = _api(administrateur).delete(
            f"/api/v1/moderation/perimetres/{perimetre.id}"
        )
        assert reponse.status_code == 200
        assert not PerimetreModerateur.objects.filter(id=perimetre.id).exists()

    def test_etudiant_ne_gere_pas_les_perimetres(self, referentiel, etudiant):
        assert _api(etudiant).get("/api/v1/moderation/perimetres").status_code == 403
