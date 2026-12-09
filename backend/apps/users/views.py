"""Vues Authentification (10 endpoints — §3.1) et Utilisateurs (5 — §3.2).

Les vues sont MINCES : validation sérialiseur → appel service → enveloppe.
Toute la logique métier vit dans services.py.
"""

from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from apps.core.exceptions import ErreurMetier
from apps.core.permissions import EstAdmin, EstAuthentifie
from apps.core.reponses import reponse_succes
from apps.core.throttling import (
    ThrottleConnexion,
    ThrottleInscription,
    ThrottleMotDePasseOubli,
    ThrottleMotDePasseReinit,
    ThrottleRenvoiCode,
    ThrottleVerificationEmail,
)
from apps.users.models import Utilisateur
from apps.users.serializers import (
    ChangementMotDePasseSerialiseur,
    ConnexionSerialiseur,
    DeconnexionSerialiseur,
    InscriptionSerialiseur,
    OubliMotDePasseSerialiseur,
    ProfilSerialiseur,
    RafraichissementSerialiseur,
    ReinitialisationMotDePasseSerialiseur,
    RenvoiCodeSerialiseur,
    UtilisateurAdminSerialiseur,
    UtilisateurDetailSerialiseur,
    UtilisateurPatchSerialiseur,
    VerificationEmailSerialiseur,
)
from apps.users.services import (
    authentifier,
    changer_mot_de_passe,
    creer_compte,
    emettre_jetons,
    modifier_utilisateur,
    oubli_mot_de_passe,
    reinitialiser_mot_de_passe,
    renvoyer_code,
    supprimer_compte_definitivement,
    verifier_email,
)


# ============================================================ §3.1 Authentification
class VueInscription(APIView):
    """POST /auth/inscription — public, 3/min (RB1, D19 : rôle déduit du matricule)."""

    permission_classes = [AllowAny]
    throttle_classes = [ThrottleInscription]

    def post(self, request):
        serialiseur = InscriptionSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        utilisateur = creer_compte(serialiseur.validated_data)
        return reponse_succes(
            {
                "message": (
                    "Compte créé. Un code de vérification à 6 chiffres a été envoyé "
                    "à votre adresse email (valable 15 minutes)."
                ),
                "utilisateur": {
                    "id": utilisateur.id,
                    "matricule": utilisateur.matricule,
                    "email": utilisateur.email,
                    "role": utilisateur.role,
                    "statut_compte": utilisateur.statut_compte,
                },
            },
            statut=201,
        )


class VueVerificationEmail(APIView):
    """POST /auth/verification-email — public, 5/min (C3)."""

    permission_classes = [AllowAny]
    throttle_classes = [ThrottleVerificationEmail]

    def post(self, request):
        serialiseur = VerificationEmailSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        verifier_email(
            serialiseur.validated_data["email"], serialiseur.validated_data["code"]
        )
        return reponse_succes(
            {
                "message": "Adresse email vérifiée. Votre compte est actif, vous pouvez vous connecter."
            }
        )


class VueRenvoiCode(APIView):
    """POST /auth/renvoi-code — public, 1 requête/60 s (RB1). Réponse neutre."""

    permission_classes = [AllowAny]
    throttle_classes = [ThrottleRenvoiCode]

    def post(self, request):
        serialiseur = RenvoiCodeSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        renvoyer_code(serialiseur.validated_data["email"])
        return reponse_succes(
            {
                "message": "Si un compte en attente existe pour cet email, un nouveau code vient de lui être envoyé (valable 15 minutes)."
            }
        )


class VueConnexion(APIView):
    """POST /auth/connexion — public, 5/min. access 15 min + refresh 7 j (D10)."""

    permission_classes = [AllowAny]
    throttle_classes = [ThrottleConnexion]

    def post(self, request):
        serialiseur = ConnexionSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        utilisateur = authentifier(
            serialiseur.validated_data["identifiant"],
            serialiseur.validated_data["mot_de_passe"],
        )
        jetons = emettre_jetons(utilisateur)
        return reponse_succes(
            {
                "access": jetons["access"],
                "refresh": jetons["refresh"],
                "profil": ProfilSerialiseur(utilisateur).data,
            }
        )


class VueRafraichissement(APIView):
    """POST /auth/rafraichissement — public : nouveau access + NOUVEAU refresh (rotation)."""

    permission_classes = [AllowAny]

    def post(self, request):
        serialiseur = RafraichissementSerialiseur(data=request.data)
        try:
            serialiseur.is_valid(raise_exception=True)
        except ErreurMetier:
            raise
        except Exception as erreur:
            raise ErreurMetier(
                "AUTHENTIFICATION_REQUISE",
                statut=401,
                message="Jeton de rafraîchissement invalide ou expiré.",
            ) from erreur
        return reponse_succes(
            {
                "access": serialiseur.validated_data["access"],
                "refresh": serialiseur.validated_data["refresh"],
            }
        )


class VueDeconnexion(APIView):
    """POST /auth/deconnexion — authentifié : blackliste le refresh transmis."""

    permission_classes = [EstAuthentifie]

    def post(self, request):
        serialiseur = DeconnexionSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        from rest_framework_simplejwt.exceptions import TokenError
        from rest_framework_simplejwt.tokens import RefreshToken

        try:
            jeton = RefreshToken(serialiseur.validated_data["refresh"])
        except TokenError:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                message="Jeton de rafraîchissement invalide ou déjà expiré.",
                erreurs={"refresh": ["Jeton invalide."]},
            )
        # Empêche la déconnexion d'un jeton appartenant à un autre compte
        if request.user.is_authenticated:
            claim = jeton.payload.get("id_utilisateur")
            if claim is not None and str(claim) != str(request.user.id):
                raise ErreurMetier(
                    "PERMISSION_REFUSEE",
                    statut=403,
                    message="Ce jeton n'appartient pas à votre compte.",
                )
        jeton.blacklist()
        return reponse_succes(
            {"message": "Déconnexion réussie. Le jeton a été invalidé."}
        )


class VueMoi(APIView):
    """GET /auth/moi — profil courant complet (rôle, promotion, périmètres, non lus)."""

    permission_classes = [EstAuthentifie]

    def get(self, request):
        return reponse_succes(ProfilSerialiseur(request.user).data)


class VueOubliMotDePasse(APIView):
    """POST /auth/mot-de-passe/oubli — public, 3/min, réponse NEUTRE (C2/C3)."""

    permission_classes = [AllowAny]
    throttle_classes = [ThrottleMotDePasseOubli]

    def post(self, request):
        serialiseur = OubliMotDePasseSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        oubli_mot_de_passe(serialiseur.validated_data["email"])
        return reponse_succes(
            {
                "message": "Si un compte existe pour cet email, un lien de réinitialisation (valable 1 heure) vient de lui être envoyé."
            }
        )


class VueReinitialisationMotDePasse(APIView):
    """POST /auth/mot-de-passe/reinitialisation — public, 3/min (C3)."""

    permission_classes = [AllowAny]
    throttle_classes = [ThrottleMotDePasseReinit]

    def post(self, request):
        serialiseur = ReinitialisationMotDePasseSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        reinitialiser_mot_de_passe(
            serialiseur.validated_data["jeton"],
            serialiseur.validated_data["nouveau_mot_de_passe"],
        )
        return reponse_succes(
            {
                "message": "Mot de passe réinitialisé. Vos autres sessions ont été invalidées."
            }
        )


class VueChangementMotDePasse(APIView):
    """PATCH /auth/mot-de-passe — authentifié : changement connecté."""

    permission_classes = [EstAuthentifie]

    def patch(self, request):
        serialiseur = ChangementMotDePasseSerialiseur(data=request.data)
        serialiseur.is_valid(raise_exception=True)
        changer_mot_de_passe(
            request.user,
            serialiseur.validated_data["ancien_mot_de_passe"],
            serialiseur.validated_data["nouveau_mot_de_passe"],
        )
        return reponse_succes(
            {"message": "Mot de passe modifié. Vos autres sessions ont été invalidées."}
        )


# ============================================================ §3.2 Utilisateurs (Admin)
class VueUtilisateurListe(generics.ListAPIView):
    """GET /utilisateurs — Admin ; filtres role, statut_compte, q ; tri recent/nom."""

    permission_classes = [EstAdmin]
    serializer_class = UtilisateurAdminSerialiseur
    pagination_class = None  # pagination manuelle pour contrôler le tri

    def get_queryset(self):
        requete = self.request
        queryset = Utilisateur.objects.all()
        role = requete.query_params.get("role")
        if role:
            if role not in Utilisateur.Role.values:
                raise ErreurMetier(
                    "VALIDATION_ERREUR",
                    statut=400,
                    erreurs={"role": ["Rôle inconnu."]},
                )
            queryset = queryset.filter(role=role)
        statut = requete.query_params.get("statut_compte")
        if statut:
            if statut not in Utilisateur.StatutCompte.values:
                raise ErreurMetier(
                    "VALIDATION_ERREUR",
                    statut=400,
                    erreurs={"statut_compte": ["Statut inconnu."]},
                )
            queryset = queryset.filter(statut_compte=statut)
        q = requete.query_params.get("q")
        if q:
            from django.db.models import Q

            queryset = queryset.filter(
                Q(nom__icontains=q)
                | Q(prenom__icontains=q)
                | Q(email__icontains=q)
                | Q(matricule__icontains=q)
            )
        tri = requete.query_params.get("tri", "recent")
        if tri not in {"recent", "nom"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent, nom."]},
            )
        if tri == "nom":
            return queryset.order_by("nom", "prenom")
        return queryset.order_by("-date_creation")

    def get(self, request, *args, **kwargs):
        from apps.core.pagination import EnveloppePagination

        queryset = self.get_queryset()
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        donnees = self.get_serializer(page, many=True).data
        return paginateur.get_paginated_response(donnees)


class VueUtilisateurDetail(APIView):
    """GET/PATCH/DELETE /utilisateurs/{id} — Admin uniquement (RB2/RB13)."""

    permission_classes = [EstAdmin]

    def get(self, request, id_utilisateur):
        utilisateur = self._cible(id_utilisateur)
        return reponse_succes(UtilisateurDetailSerialiseur(utilisateur).data)

    def patch(self, request, id_utilisateur):
        utilisateur = self._cible(id_utilisateur)
        serialiseur = UtilisateurPatchSerialiseur(
            data=request.data, context={"request": request}
        )
        serialiseur.is_valid(raise_exception=True)
        cible = modifier_utilisateur(
            request.user, utilisateur, serialiseur.validated_data
        )
        return reponse_succes(UtilisateurAdminSerialiseur(cible).data)

    def delete(self, request, id_utilisateur):
        utilisateur = self._cible(id_utilisateur)
        supprimer_compte_definitivement(utilisateur, acteur=request.user)
        return reponse_succes(
            {
                "message": "Le compte a été supprimé conformément au traitement RGPD des données."
            }
        )

    @staticmethod
    def _cible(id_utilisateur):
        try:
            return Utilisateur.objects.get(id=id_utilisateur)
        except (Utilisateur.DoesNotExist, ValueError, TypeError):
            raise ErreurMetier("INTROUVABLE", statut=404)


class VueUtilisateurAvertissements(generics.ListAPIView):
    """GET /utilisateurs/{id}/avertissements — Admin ; tri recent (défaut)."""

    permission_classes = [EstAdmin]
    permission_classes = [EstAdmin]

    def get_queryset(self):
        id_utilisateur = self.kwargs["id_utilisateur"]
        if not Utilisateur.objects.filter(id=id_utilisateur).exists():
            raise ErreurMetier("INTROUVABLE", statut=404)
        tri = self.request.query_params.get("tri", "recent")
        if tri not in {"recent", "ancien"}:
            raise ErreurMetier(
                "VALIDATION_ERREUR",
                statut=400,
                erreurs={"tri": ["Valeurs autorisées : recent, ancien."]},
            )
        queryset = Utilisateur.objects.get(id=id_utilisateur).avertissements.all()
        return queryset

    def get(self, request, *args, **kwargs):
        from apps.core.pagination import EnveloppePagination
        from apps.users.serializers import AvertissementSerialiseur

        tri = request.query_params.get("tri", "recent")
        queryset = self.get_queryset().order_by(
            "-date_avertissement" if tri == "recent" else "date_avertissement"
        )
        paginateur = EnveloppePagination()
        page = paginateur.paginate_queryset(queryset, request, view=self)
        return paginateur.get_paginated_response(
            AvertissementSerialiseur(page, many=True).data
        )
