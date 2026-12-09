"""Client du microservice OCR (RB16/B4) — FastAPI + PaddleOCR hébergé HORS
Vercel (OCR_SERVICE_URL + OCR_SERVICE_KEY). Aucune dépendance PaddleOCR ici.

API attendue du microservice (documentée dans DEPLOYMENT.md) :
- POST {OCR_SERVICE_URL}/v1/jobs   (multipart: fichier=<pdf>, X-OCR-KEY)
  → 201 {"id_job": "..."}
- GET  {OCR_SERVICE_URL}/v1/jobs/{id_job}  (X-OCR-KEY)
  → 200 {"statut": "EN_COURS|TERMINE|ECHEC", "texte": "...",
         "titre_suggere": "...", "type_suggere_code": "COURS"}
"""

import logging

import requests
from django.conf import settings

journal_de_log = logging.getLogger("docuware.ocr")


class MicroserviceIndisponible(Exception):
    """Le microservice OCR ne répond pas ou répond mal."""


def _en_tetes():
    return {"X-OCR-KEY": settings.OCR_SERVICE_KEY}


def soumettre_job(pdf_bytes: bytes) -> str:
    """Soumet le PDF assemblé au microservice → identifiant de job."""
    if not settings.OCR_SERVICE_URL:
        raise MicroserviceIndisponible("OCR_SERVICE_URL n'est pas configuré.")
    try:
        reponse = requests.post(
            f"{settings.OCR_SERVICE_URL.rstrip('/')}/v1/jobs",
            files={"fichier": ("document.pdf", pdf_bytes, "application/pdf")},
            headers=_en_tetes(),
            timeout=settings.OCR_TIMEOUT_SECONDES,
        )
        reponse.raise_for_status()
        donnees = reponse.json()
        id_job = donnees.get("id_job")
        if not id_job:
            raise MicroserviceIndisponible("Réponse du microservice sans id_job.")
        return str(id_job)
    except requests.RequestException as erreur:
        journal_de_log.warning("OCR indisponible (soumission) : %s", erreur)
        raise MicroserviceIndisponible(str(erreur)) from erreur


def interroger_job(id_externe: str) -> dict:
    """Interroge le microservice à la demande (B4) — renvoie le dict brut."""
    if not settings.OCR_SERVICE_URL:
        raise MicroserviceIndisponible("OCR_SERVICE_URL n'est pas configuré.")
    try:
        reponse = requests.get(
            f"{settings.OCR_SERVICE_URL.rstrip('/')}/v1/jobs/{id_externe}",
            headers=_en_tetes(),
            timeout=settings.OCR_TIMEOUT_SECONDES,
        )
        reponse.raise_for_status()
        return reponse.json()
    except requests.RequestException as erreur:
        journal_de_log.warning("OCR indisponible (interrogation) : %s", erreur)
        raise MicroserviceIndisponible(str(erreur)) from erreur
