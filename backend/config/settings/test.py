"""Paramètres de test (pytest-django) — dérivés de dev, spécialisés rapides."""

import os
import tempfile

from .dev import *

DEBUG = False

# Base de test : SQLite par défaut (rapide, aucune dépendance externe).
# Pour valider les migrations sur PostgreSQL : TEST_DATABASE_URL=postgres://…
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": os.path.join(tempfile.mkdtemp(prefix="docuware-tests-"), "test.db"),
    }
}
if os.environ.get("TEST_DATABASE_URL"):
    import dj_database_url

    DATABASES = {
        "default": dj_database_url.parse(
            os.environ["TEST_DATABASE_URL"], conn_max_age=0, ssl_require=False
        )
    }

# Emails capturés en mémoire (django.core.mail.outbox dans les tests).
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Stockage privé dans un répertoire temporaire.
MEDIA_PRIVE_ROOT = tempfile.mkdtemp(prefix="docuware-media-tests-")

# Mots de passe hachés vite (les tests en créent beaucoup).
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Throttling relevé en test (les tests dédiés abaissent les taux localement
# via override_settings pour vérifier le 429 QUOTA_ATTEINT).
REST_FRAMEWORK = dict(
    REST_FRAMEWORK,
    DEFAULT_THROTTLE_RATES={
        scope: "100000/min"
        for scope in (
            "connexion",
            "inscription",
            "renvoi_code",
            "verification_email",
            "mot_de_passe_oubli",
            "mot_de_passe_reinit",
        )
    },
)

# Le throttling reste actif : les tests qui le vérifient abaissent les taux
# localement via `override_settings`.
