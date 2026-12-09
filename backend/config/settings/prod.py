"""
Paramètres de production (DJANGO_ENV=prod) — Vercel serverless + Neon.

Toutes les valeurs sensibles proviennent des variables d'environnement du
projet Vercel ; le démarrage échoue explicitement si SECRET_KEY manque.
"""

import os

from .base import *
from .base import env_liste

DEBUG = False
DJANGO_ENV = "prod"

if not SECRET_KEY:
    raise ImproperlyConfigured(
        "La variable d'environnement SECRET_KEY est obligatoire en production."
    )

ALLOWED_HOSTS = env_liste("ALLOWED_HOSTS", ".vercel.app")

# HTTPS / HSTS / en-têtes de sécurité
SECURE_SSL_REDIRECT = os.environ.get("SECURE_SSL_REDIRECT", "true").lower() in {
    "1",
    "true",
    "oui",
}
SECURE_HSTS_SECONDS = 31536000  # 1 an
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_CONTENT_TYPE_NOSNIFF = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = "DENY"

# Stockage objet S3-compatible privé (Cloudflare R2 recommandé) — filesystem
# éphémère sur Vercel : aucun fichier sur disque en production.
STOCKAGE_MODE = os.environ.get("STOCKAGE_MODE", "s3")

# Base Neon : DATABASE_URL avec sslmode=require (pooling recommandé).
import dj_database_url

_url = os.environ.get("DATABASE_URL")
if not _url:
    raise ImproperlyConfigured(
        "La variable d'environnement DATABASE_URL est obligatoire en production."
    )
DATABASES = {"default": dj_database_url.parse(_url, conn_max_age=60, ssl_require=True)}

# Emails transactionnels via SMTP (Brevo / Resend)
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"

# Erreurs sans détail technique
