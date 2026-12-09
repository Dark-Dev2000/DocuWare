from django.urls import path

from apps.users.views import (
    VueChangementMotDePasse,
    VueConnexion,
    VueDeconnexion,
    VueInscription,
    VueMoi,
    VueOubliMotDePasse,
    VueRafraichissement,
    VueReinitialisationMotDePasse,
    VueRenvoiCode,
    VueVerificationEmail,
)

urlpatterns = [
    path("/inscription", VueInscription.as_view(), name="auth-inscription"),
    path(
        "/verification-email", VueVerificationEmail.as_view(), name="auth-verification"
    ),
    path("/renvoi-code", VueRenvoiCode.as_view(), name="auth-renvoi-code"),
    path("/connexion", VueConnexion.as_view(), name="auth-connexion"),
    path(
        "/rafraichissement", VueRafraichissement.as_view(), name="auth-rafraichissement"
    ),
    path("/deconnexion", VueDeconnexion.as_view(), name="auth-deconnexion"),
    path("/moi", VueMoi.as_view(), name="auth-moi"),
    path("/mot-de-passe/oubli", VueOubliMotDePasse.as_view(), name="auth-mdp-oubli"),
    path(
        "/mot-de-passe/reinitialisation",
        VueReinitialisationMotDePasse.as_view(),
        name="auth-mdp-reinitialisation",
    ),
    path(
        "/mot-de-passe", VueChangementMotDePasse.as_view(), name="auth-mdp-changement"
    ),
]
