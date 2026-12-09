"""Sérialiseurs des comptes (contrat §3.1, §3.2, §4.1)."""

from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenRefreshSerializer

from apps.academic.models import Departement, Promotion
from apps.users.models import Avertissement, PerimetreModerateur, Utilisateur
from apps.users.validateurs import ValidatorComplexe


class PromotionCourteSerialiseur(serializers.Serializer):
    """Forme imbriquée {id, niveau, annee_academique} du contrat."""

    id = serializers.IntegerField(read_only=True)
    niveau = serializers.IntegerField(read_only=True)
    annee_academique = serializers.CharField(read_only=True)


class FiliereCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    code = serializers.CharField(read_only=True)
    nom = serializers.CharField(read_only=True)
    type_cursus = serializers.CharField(read_only=True)


class DepartementCourteSerialiseur(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    code = serializers.CharField(read_only=True)
    nom = serializers.CharField(read_only=True)


class PerimetreSerialiseur(serializers.ModelSerializer):
    class Meta:
        model = PerimetreModerateur
        fields = ["id", "type_perimetre", "id_cible", "date_designation"]


class UtilisateurBaseSerialiseur(serializers.ModelSerializer):
    """Forme publique du compte (le mot de passe hashé n'est JAMAIS sérialisé)."""

    promotion = PromotionCourteSerialiseur(source="id_promotion", read_only=True)

    class Meta:
        model = Utilisateur
        fields = [
            "id",
            "matricule",
            "email",
            "nom",
            "prenom",
            "role",
            "statut_compte",
            "email_verifie",
            "date_creation",
            "promotion",
        ]


class ProfilSerialiseur(UtilisateurBaseSerialiseur):
    """GET /auth/moi : rôle, promotion/filière/département, périmètres si
    modérateur, compteur de notifications non lues."""

    filiere = FiliereCourteSerialiseur(read_only=True)
    departement = DepartementCourteSerialiseur(read_only=True)
    perimetres = PerimetreSerialiseur(many=True, read_only=True)
    notifications_non_lues = serializers.SerializerMethodField()

    class Meta(UtilisateurBaseSerialiseur.Meta):
        fields = UtilisateurBaseSerialiseur.Meta.fields + [
            "filiere",
            "departement",
            "perimetres",
            "notifications_non_lues",
        ]

    def get_notifications_non_lues(self, obj):
        from apps.notifications.models import Notification

        return Notification.objects.filter(id_destinataire=obj, lu=False).count()


class InscriptionSerialiseur(serializers.Serializer):
    """POST /auth/inscription — le rôle n'est PAS un champ du payload (RB2/D19)."""

    email = serializers.EmailField()
    matricule = serializers.CharField(max_length=20)
    id_promotion = serializers.PrimaryKeyRelatedField(
        queryset=Promotion.objects.all(), required=False, allow_null=True
    )
    id_departement = serializers.PrimaryKeyRelatedField(
        queryset=Departement.objects.all(), required=False, allow_null=True
    )
    nom = serializers.CharField(max_length=100)
    prenom = serializers.CharField(max_length=100)
    mot_de_passe = serializers.CharField(
        max_length=72, write_only=True, style={"input_type": "password"}
    )
    confirmation = serializers.CharField(
        max_length=72, write_only=True, style={"input_type": "password"}
    )

    def validate_mot_de_passe(self, valeur):
        if len(valeur) < 8:
            raise serializers.ValidationError(
                "Le mot de passe doit comporter au moins 8 caractères."
            )
        ValidatorComplexe().validate(valeur)
        return valeur

    def validate(self, attrs):
        if attrs.get("mot_de_passe") != attrs.get("confirmation"):
            raise serializers.ValidationError(
                {"confirmation": ["La confirmation ne correspond pas au mot de passe."]}
            )
        return attrs


class VerificationEmailSerialiseur(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.CharField(max_length=6, min_length=6)


class RenvoiCodeSerialiseur(serializers.Serializer):
    email = serializers.EmailField()


class ConnexionSerialiseur(serializers.Serializer):
    identifiant = serializers.CharField()
    mot_de_passe = serializers.CharField(
        write_only=True, style={"input_type": "password"}
    )


class RafraichissementSerialiseur(TokenRefreshSerializer):
    """Rotation du refresh (SimpleJWT) — nouveau access + nouveau refresh."""


class DeconnexionSerialiseur(serializers.Serializer):
    refresh = serializers.CharField()


class OubliMotDePasseSerialiseur(serializers.Serializer):
    email = serializers.EmailField()


class ReinitialisationMotDePasseSerialiseur(serializers.Serializer):
    jeton = serializers.CharField()
    nouveau_mot_de_passe = serializers.CharField(max_length=72, write_only=True)

    def validate_nouveau_mot_de_passe(self, valeur):
        if len(valeur) < 8:
            raise serializers.ValidationError(
                "Le mot de passe doit comporter au moins 8 caractères."
            )
        ValidatorComplexe().validate(valeur)
        return valeur


class ChangementMotDePasseSerialiseur(serializers.Serializer):
    ancien_mot_de_passe = serializers.CharField(write_only=True)
    nouveau_mot_de_passe = serializers.CharField(max_length=72, write_only=True)

    def validate_nouveau_mot_de_passe(self, valeur):
        if len(valeur) < 8:
            raise serializers.ValidationError(
                "Le mot de passe doit comporter au moins 8 caractères."
            )
        ValidatorComplexe().validate(valeur)
        return valeur


# ------------------------------------------------------------ Admin (§3.2)
class AvertissementSerialiseur(serializers.ModelSerializer):
    utilisateur = serializers.SerializerMethodField()
    emetteur = serializers.SerializerMethodField()

    class Meta:
        model = Avertissement
        fields = [
            "id",
            "motif",
            "date_avertissement",
            "utilisateur",
            "emetteur",
        ]

    def _resume(self, utilisateur):
        if utilisateur is None:
            return None
        return {
            "id": utilisateur.id,
            "nom": utilisateur.nom,
            "prenom": utilisateur.prenom,
        }

    def get_utilisateur(self, obj):
        return self._resume(obj.utilisateur)

    def get_emetteur(self, obj):
        return self._resume(obj.emetteur)


class UtilisateurAdminSerialiseur(UtilisateurBaseSerialiseur):
    """GET /utilisateurs — liste et détail admin (filtres role, statut_compte, q)."""

    departement = DepartementCourteSerialiseur(read_only=True)

    class Meta(UtilisateurBaseSerialiseur.Meta):
        fields = UtilisateurBaseSerialiseur.Meta.fields + ["departement"]


class UtilisateurDetailSerialiseur(UtilisateurAdminSerialiseur):
    """Détail avec avertissements et documents publiés (§3.2)."""

    avertissements = AvertissementSerialiseur(many=True, read_only=True)
    documents_publies = serializers.SerializerMethodField()

    class Meta(UtilisateurAdminSerialiseur.Meta):
        fields = UtilisateurAdminSerialiseur.Meta.fields + [
            "avertissements",
            "documents_publies",
        ]

    def get_documents_publies(self, obj):
        from apps.documents.models import Document

        documents = Document.objects.filter(
            id_auteur=obj, statut__in=["VALIDE", "ARCHIVE"]
        ).order_by("-date_creation")[:50]
        return [
            {
                "id": d.id,
                "titre": d.titre,
                "statut": d.statut,
                "date_creation": d.date_creation,
            }
            for d in documents
        ]


class UtilisateurPatchSerialiseur(serializers.Serializer):
    """PATCH /utilisateurs/{id} — rôle et statut réservés ADMIN (permission vue) ;
    changement de promotion d'un étudiant en cours d'année (A1)."""

    role = serializers.ChoiceField(choices=Utilisateur.Role.choices, required=False)
    statut_compte = serializers.ChoiceField(
        choices=Utilisateur.StatutCompte.choices, required=False
    )
    nom = serializers.CharField(max_length=100, required=False)
    prenom = serializers.CharField(max_length=100, required=False)
    id_promotion = serializers.PrimaryKeyRelatedField(
        queryset=Promotion.objects.all(), required=False, allow_null=True
    )
    id_departement = serializers.PrimaryKeyRelatedField(
        queryset=Departement.objects.all(), required=False, allow_null=True
    )

    def validate_role(self, valeur):
        demande = self.context.get("request")
        if (
            demande
            and demande.user.is_authenticated
            and valeur != demande.user.role
            and demande.user.role != "ADMINISTRATEUR"
        ):
            raise serializers.ValidationError(
                "Seul un administrateur peut changer un rôle."
            )
        return valeur
