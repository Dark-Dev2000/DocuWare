from django.apps import AppConfig


class ScanConfig(AppConfig):
    """Jobs OCR — le PDF est assemblé côté Django, l'OCR délégué à un
    microservice séparé (FastAPI + PaddleOCR, JAMAIS sur Vercel — RB16/B4)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.scan"
    verbose_name = "Scan et OCR"
