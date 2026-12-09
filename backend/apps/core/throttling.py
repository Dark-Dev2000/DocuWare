"""Throttling par route (contrat §2.8) — classes à monter sur les vues ciblées."""

from rest_framework.throttling import AnonRateThrottle


class ThrottleConnexion(AnonRateThrottle):
    """POST /auth/connexion — 5 tentatives/minute/IP."""

    scope = "connexion"


class ThrottleInscription(AnonRateThrottle):
    """POST /auth/inscription — 3 requêtes/minute/IP."""

    scope = "inscription"


class ThrottleRenvoiCode(AnonRateThrottle):
    """POST /auth/renvoi-code — 1 requête/60 secondes/IP."""

    scope = "renvoi_code"


class ThrottleVerificationEmail(AnonRateThrottle):
    """POST /auth/verification-email — 5 requêtes/minute/IP (C3)."""

    scope = "verification_email"


class ThrottleMotDePasseOubli(AnonRateThrottle):
    """POST /auth/mot-de-passe/oubli — 3 requêtes/minute/IP (C3)."""

    scope = "mot_de_passe_oubli"


class ThrottleMotDePasseReinit(AnonRateThrottle):
    """POST /auth/mot-de-passe/reinitialisation — 3 requêtes/minute/IP (C3)."""

    scope = "mot_de_passe_reinit"
