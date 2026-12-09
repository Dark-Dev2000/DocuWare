"""Handler DRF global : enveloppe TOUTES les erreurs applicatives (D6 §2.3).

{"succes": false, "code": "...", "sous_code": "...", "message": "...", "erreurs": {...}}
Les codes vivent dans apps.core.erreurs (module pur, sans DRF).
"""

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions as drf
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from apps.core.erreurs import CORRESPONDANCE_CODES, ErreurMetier


def gestionnaire_exceptions(exc, context):
    """Enveloppe toutes les erreurs du format du contrat (§2.4)."""
    # ErreurMetier n'est PAS une sous-classe DRF : traitée en premier
    if isinstance(exc, ErreurMetier):
        return Response(exc.vers_enveloppe(), status=exc.statut)

    if isinstance(exc, Http404):
        exc = drf.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = drf.PermissionDenied()

    reponse = drf_exception_handler(exc, context)
    if reponse is None:
        corps = {
            "succes": False,
            "code": "ERREUR_SERVEUR",
            "message": CORRESPONDANCE_CODES[500][1],
            "erreurs": {},
        }
        return Response(corps, status=500)

    statut = reponse.status_code
    detail = reponse.data

    if isinstance(exc, drf.Throttled):
        attente = getattr(exc, "wait", None)
        message = (
            f"Trop de requêtes. Réessayez dans {int(attente)} seconde(s)."
            if attente
            else "Trop de requêtes. Veuillez patienter avant de réessayer."
        )
        reponse.data = {
            "succes": False,
            "code": "QUOTA_ATTEINT",
            "message": message,
            "erreurs": {},
        }
        return reponse

    code, message_defaut = CORRESPONDANCE_CODES.get(
        statut, ("ERREUR_SERVEUR", CORRESPONDANCE_CODES[500][1])
    )

    if isinstance(exc, drf.AuthenticationFailed):
        code = "AUTHENTIFICATION_REQUISE"
        message = str(detail) if detail else message_defaut
    elif isinstance(exc, drf.NotAuthenticated):
        code, message = (
            "AUTHENTIFICATION_REQUISE",
            "Authentification requise pour cette action.",
        )
    elif isinstance(exc, drf.PermissionDenied):
        code, message = "PERMISSION_REFUSEE", message_defaut
    elif isinstance(exc, drf.NotFound):
        code, message = "INTROUVABLE", message_defaut
    elif isinstance(exc, drf.ValidationError):
        code = "VALIDATION_ERREUR"
        message = message_defaut
    else:
        message = message_defaut

    erreurs = {}
    if isinstance(detail, dict):
        for champ, valeur in detail.items():
            erreurs[champ] = valeur if isinstance(valeur, list) else [str(valeur)]
        if message == message_defaut:
            premier = next(iter(erreurs.values()), None)
            if premier:
                message = str(premier[0])
    elif isinstance(detail, list) and detail:
        message = str(detail[0])
    elif isinstance(detail, str):
        message = detail

    reponse.data = {
        "succes": False,
        "code": code,
        "message": message,
        "erreurs": erreurs,
    }
    return reponse
