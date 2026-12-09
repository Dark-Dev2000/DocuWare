"""Paramètres de développement local (DJANGO_ENV=dev — défaut de manage.py)."""

from .base import *
from .base import BASE_DIR, env_liste

DEBUG = True
SECRET_KEY = SECRET_KEY or "cle-de-developpement-local-uniquement-jamais-en-prod"
# SIMPLE_JWT est construit dans base.py AVANT ce fallback : recalage explicite
SIMPLE_JWT["SIGNING_KEY"] = SECRET_KEY

ALLOWED_HOSTS = ["*"]

# SQLite par défaut pour démarrer sans serveur ; PostgreSQL/Neon via DATABASE_URL.

if not os.environ.get("DATABASE_URL"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

# Stockage privé sur le disque (media_prive/, hors Git).
STOCKAGE_MODE = "local"

# Emails affichés dans la console.
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

CORS_ALLOWED_ORIGINS = env_liste(
    "CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:3000"
)
