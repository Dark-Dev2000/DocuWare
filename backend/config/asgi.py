"""ASGI — point d'entrée asynchrone (compatibilité plateforme)."""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_ENV", "prod")
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.prod")

application = get_asgi_application()
