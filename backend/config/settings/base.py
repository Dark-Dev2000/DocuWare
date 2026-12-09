"""
Paramètres communs à tous les environnements DocuWare.

Les valeurs sensibles proviennent EXCLUSIVEMENT de variables d'environnement
(voir .env.example). Les constantes métier du contrat API v1.1.0 (18 Mo,
48 h, 3 rejets…) sont regroupées en fin de fichier.
"""

import os
from datetime import timedelta
from pathlib import Path

from dotenv import load_dotenv

# backend/ (le répertoire racine du projet Django)
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Charge le fichier backend/.env s'il existe (développement uniquement ;
# en production Vercel/Railway les variables sont définies par la plateforme).
load_dotenv(BASE_DIR / ".env")


def env_liste(nom: str, defaut: str = "") -> list[str]:
    """Lit une variable d'environnement sous forme de liste séparée par des virgules."""
    brut = os.environ.get(nom, defaut)
    return [item.strip() for item in brut.split(",") if item.strip()]


# ---------------------------------------------------------------- Django core
SECRET_KEY = os.environ.get("SECRET_KEY", "")
DEBUG = False
ALLOWED_HOSTS = env_liste("ALLOWED_HOSTS", "localhost,127.0.0.1")
DJANGO_ENV = os.environ.get("DJANGO_ENV", "dev")

INSTALLED_APPS = [
    # Django
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Tierces parties
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "drf_spectacular",
    "storages",
    # Applications métier DocuWare
    "apps.core",
    "apps.users",
    "apps.academic",
    "apps.documents",
    "apps.moderation",
    "apps.notifications",
    "apps.announcements",
    "apps.scan",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",  # fichiers statiques sans serveur dédié
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# Utilisateur personnalisé (matricule, rôle unique, statut de compte)
AUTH_USER_MODEL = "users.Utilisateur"

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# ------------------------------------------------------------ Base de données
# DATABASE_URL (Neon en production) — dj-database-url ; fallback SQLite en dev.
import dj_database_url

DATABASES = {
    "default": dj_database_url.config(
        default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
        conn_max_age=60,
        ssl_require=False,
    ),
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --------------------------------------------------------------- Langue/fuseau
LANGUAGE_CODE = "fr-fr"
TIME_ZONE = "Africa/Douala"  # D18 : fuseau d'affichage métier
USE_I18N = True
USE_TZ = True  # stockage en UTC, échange ISO 8601 UTC

# ------------------------------------------------------- Static / whitenoise
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {
        "BACKEND": (
            "whitenoise.storage.CompressedManifestStaticFilesStorage"
            if DJANGO_ENV == "prod"
            else "django.contrib.staticfiles.storage.StaticFilesStorage"
        )
    },
}

# ------------------------------------------------------------------- DRF
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    # Toutes les vues DRF exigent un compte actif et non suspendu (C4),
    # sauf les vues explicitement publiques (AllowAny).
    "DEFAULT_PERMISSION_CLASSES": [
        "apps.core.permissions.EstAuthentifie",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.EnveloppePagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "apps.core.exceptions.gestionnaire_exceptions",
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {
        "connexion": "5/min",
        "inscription": "3/min",
        "renvoi_code": "1/min",
        "verification_email": "5/min",
        "mot_de_passe_oubli": "3/min",
        "mot_de_passe_reinit": "3/min",
    },
}

# ------------------------------------------------------------------ SimpleJWT
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),  # contrat D10
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,  # rotation à chaque rafraîchissement
    "BLACKLIST_AFTER_ROTATION": True,  # l'ancien refresh est blacklisté
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "id_utilisateur",
}

# --------------------------------------------------------------- drf-spectacular
SPECTACULAR_SETTINGS = {
    "TITLE": "DocuWare API (GED ENSPD)",
    "DESCRIPTION": "API REST de la gestion électronique des documents de l'ENSPD — contrat v1.1.0.",
    "VERSION": "1.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SERVE_PERMISSIONS": ["apps.core.permissions.EstAuthentifie"],  # accès authentifié
    "COMPONENT_SPLIT_REQUEST": True,
    "POSTPROCESSING_HOOKS": ["apps.core.schema.hook_enveloppe"],
    "SCHEMA_PATH_PREFIX": "/api/v1",
}

# ---------------------------------------------------------------------- CORS
# Liste blanche exacte des origines du front (Vercel) + localhost en dev.
CORS_ALLOWED_ORIGINS = env_liste("CORS_ALLOWED_ORIGINS", "http://localhost:5173")
CORS_ALLOW_METHODS = ["GET", "POST", "PATCH", "DELETE", "OPTIONS"]
CORS_ALLOW_HEADERS = ["authorization", "content-type", "accept", "origin"]
CORS_EXPOSE_HEADERS = ["Content-Disposition"]  # lecture inline des URL signées
CORS_ALLOW_CREDENTIALS = False  # API JWT par en-tête : aucun cookie d'authentification
CSRF_TRUSTED_ORIGINS = env_liste("CSRF_TRUSTED_ORIGINS", "http://localhost:5173")

# ------------------------------------------------------------------ Emails
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend"
)
EMAIL_HOST = os.environ.get("EMAIL_HOST", "")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "true").lower() in {"1", "true", "oui"}
EMAIL_FROM = os.environ.get("EMAIL_FROM", "DocuWare ENSPD <no-reply@univ-douala.cm>")

# --------------------------------------------------------------- Validation
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"
    },
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "apps.users.validateurs.ValidatorComplexe"},
]

# ------------------------------------------------------------- Stockage S3
STOCKAGE_MODE = os.environ.get("STOCKAGE_MODE", "local")  # local | s3
MEDIA_PRIVE_ROOT = os.environ.get("MEDIA_PRIVE_ROOT", str(BASE_DIR / "media_prive"))
AWS_S3_ENDPOINT_URL = os.environ.get("STORAGE_ENDPOINT_URL", "")  # ex. R2
AWS_ACCESS_KEY_ID = os.environ.get("STORAGE_ACCESS_KEY_ID", "")
AWS_SECRET_ACCESS_KEY = os.environ.get("STORAGE_SECRET_ACCESS_KEY", "")
AWS_STORAGE_BUCKET_NAME = os.environ.get("STORAGE_BUCKET_NAME", "docuware-prive")
AWS_S3_REGION_NAME = os.environ.get("STORAGE_REGION_NAME", "auto")
AWS_S3_ADDRESSING_STYLE = os.environ.get("STORAGE_ADDRESSING_STYLE", "path")
AWS_S3_FILE_OVERWRITE = False
AWS_QUERYSTRING_AUTH = True  # jamais d'URL publique permanente (D4)

# ==================================================================
# Constantes métier du contrat API v1.1.0 (B2, A2, A4, B1, D6, D19…)
# ==================================================================

# B2 : plateau serveur 18 Mo (marge sous la limite Vercel bêta 4,5 Mo/32 Mo).
FICHIER_TAILLE_MAX = int(os.environ.get("FICHIER_TAILLE_MAX_MO", "18")) * 1024 * 1024
SCAN_IMAGES_MAX = 20  # 1 à 20 images, une photo par page (P3)
SCAN_IMAGES_MIN = 1

# D6 / A4 : fenêtre de rejet et rejets consécutifs
FENETRE_REJET_HEURES = 48
REJETS_CONSECUTIFS_MAX = 3  # au 3e rejet : redépôt fermé (REDEPOT_FERME)

# RB11 : suspension automatique au 3e avertissement
AVERTISSEMENTS_SUSPENSION = 3

# RB1 : code de vérification — 15 min, 5 tentatives
CODE_VERIFICATION_SECONDES = 15 * 60
CODE_TENTATIVES_MAX = 5
JETON_REINIT_SECONDES = 3600  # lien de réinitialisation : 1 h

# RB15 : relance des modérateurs pour dépôts EN_ATTENTE de plus de 48 h
DELAI_RELANCE_MODERATEUR_HEURES = 48

# B3 : URL signée du stockage, valable 5 minutes
URL_SIGNEE_SECONDES = int(os.environ.get("URL_SIGNEE_SECONDES", "300"))

# RB7 : pagination (défaut 20, max 100 — géré aussi par la classe de pagination)
PAGE_TAILLE_DEFAUT = 20
PAGE_TAILLE_MAX = 100

# D19 : déduction du rôle depuis le format du matricule (configurable).
MATRICULE_REGLES_DEFAUT = {
    "ETUDIANT": r"^\d{2}[A-Z]\d{5}$",  # ex. 24G00333
    "ENSEIGNANT": r"^\d{6,9}$",  # numérique MINFOPRA/MINESUP, ex. 0987654
}


def _parse_matricule_regles(valeur: str) -> dict:
    r"""Format : « ROLE=regex ; ROLE=regex » — séparateur « ; » car les regex
    contiennent des virgules (ex. \d{6,9})."""
    regles = {}
    for couple in valeur.split(";"):
        couple = couple.strip()
        if not couple or "=" not in couple:
            continue
        role, regex = couple.split("=", 1)
        regles[role.strip()] = regex.strip()
    return regles


MATRICULE_REGLES = (
    _parse_matricule_regles(os.environ.get("MATRICULE_REGLES", ""))
    or MATRICULE_REGLES_DEFAUT
)

# P1 : domaines email institutionnels autorisés (option A, défaut du contrat)
EMAIL_DOMAINS = env_liste("EMAIL_DOMAINS", "univ-douala.cm")

# B3 : URL publique du front — les emails/notifications pointent vers le front,
# jamais vers l'API ni vers le stockage.
URL_FRONT = os.environ.get("URL_FRONT", "http://localhost:5173")

# URL locale de l'API en développement (base des jetons signés /media-prive/).
URL_API_LOCALE = os.environ.get("URL_API_LOCALE", "http://localhost:8000")

# B1 : secret des endpoints cron (comparaison en temps constant)
CRON_SECRET = os.environ.get("CRON_SECRET", "")

# RB16 : microservice OCR (PaddleOCR) hébergé hors Vercel
OCR_SERVICE_URL = os.environ.get("OCR_SERVICE_URL", "")
OCR_SERVICE_KEY = os.environ.get("OCR_SERVICE_KEY", "")
OCR_TIMEOUT_SECONDES = int(os.environ.get("OCR_TIMEOUT_SECONDES", "8"))

# Politique de mot de passe du contrat v1.1.0 §2.11 : 8 min, 72 max,
# majuscule + minuscule + chiffre + caractère spécial.
MOT_DE_PASSE_MIN = int(os.environ.get("MOT_DE_PASSE_MIN", "8"))
MOT_DE_PASSE_MAX = 72

# Logs applicatifs (erreurs sans détail technique en prod)
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "standard": {
            "format": "[{asctime}] {levelname} {name} : {message}",
            "style": "{",
        }
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "standard"}
    },
    "root": {"handlers": ["console"], "level": "INFO"},
}
