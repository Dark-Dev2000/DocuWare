"""Codes d'erreur métier du contrat v1.1.0 (§2.4) — module PUR (aucune
dépendance DRF) pour éviter tout import circulaire au démarrage."""

# Correspondance statut HTTP → (code contrat, message par défaut)
CORRESPONDANCE_CODES = {
    400: ("VALIDATION_ERREUR", "La requête est invalide."),
    401: ("AUTHENTIFICATION_REQUISE", "Authentification requise ou jeton invalide."),
    403: ("PERMISSION_REFUSEE", "Vous n'avez pas les droits requis pour cette action."),
    404: ("INTROUVABLE", "Ressource introuvable ou non visible."),
    405: ("VALIDATION_ERREUR", "Méthode non autorisée pour cette route."),
    409: ("CONFLIT", "Conflit avec l'état actuel de la ressource."),
    413: (
        "FICHIER_TROP_GRAND",
        "Le fichier dépasse la taille maximale autorisée (18 Mo).",
    ),
    415: ("EXTENSION_REFUSEE", "Type de fichier refusé pour ce type de document."),
    429: ("QUOTA_ATTEINT", "Trop de requêtes. Veuillez patienter avant de réessayer."),
    501: (
        "NOT_IMPLEMENTED",
        "Fonctionnalité réservée à une version ultérieure de DocuWare.",
    ),
    500: ("ERREUR_SERVEUR", "Une erreur interne est survenue."),
}


class ErreurMetier(Exception):
    """Exception portant un code du contrat, un statut HTTP et un message français."""

    def __init__(self, code, statut=400, message="", sous_code=None, erreurs=None):
        super().__init__(message)
        self.code = code
        self.statut = statut
        self.message = message or CORRESPONDANCE_CODES.get(statut, ("", ""))[1]
        self.sous_code = sous_code
        self.erreurs = erreurs or {}

    def vers_enveloppe(self):
        corps = {
            "succes": False,
            "code": self.code,
            "message": self.message,
            "erreurs": self.erreurs,
        }
        if self.sous_code:
            corps["sous_code"] = self.sous_code
        return corps
