# INSTALLATION — DocuWare backend

Ce document détaille l'installation pas à pas, de la récupération du code à
l'API fonctionnelle, sur Windows, macOS et Linux, avec PostgreSQL (local) ou
Neon (cloud).

## 1. Prérequis

| Outil | Version | Vérification |
|---|---|---|
| Python | **3.12** | `python --version` |
| Git | récent | `git --version` |
| PostgreSQL | 14+ (local ou Neon) | `psql --version` (optionnel) |
| VS Code | + extension **Python** (Microsoft) | — |

## 2. Récupérer et ouvrir le projet

```bash
git clone <url-du-dépôt> docuware
cd docuware/backend
```

Puis dans VS Code : **Fichier → Ouvrir le dossier…** → choisir `backend`.
VS Code proposera d'installer l'interpréteur depuis `.venv` après l'étape 3.

## 3. Environnement virtuel

```bash
python -m venv .venv
source .venv/bin/activate        # macOS / Linux
.venv\Scripts\activate           # Windows (PowerShell)
```

Toujours activer le venv avant de travailler (le prompt affiche `(.venv)`).

## 4. Dépendances

```bash
pip install --upgrade pip
pip install -r requirements.txt
```

## 5. Variables d'environnement

```bash
cp .env.example .env
```

Renseigner au minimum (développement) :

```ini
SECRET_KEY=une-chaine-aleatoire-de-50-caracteres-minimum
EMAIL_DOMAINS=univ-douala.cm
CORS_ALLOWED_ORIGINS=http://localhost:5173
```

Générer une clé secrète : `python -c "import secrets; print(secrets.token_urlsafe(50))"`.

## 6. Base de données

### Option A — SQLite (développement rapide, zéro configuration)
Aucune action : `config/settings/dev.py` utilise `backend/db.sqlite3` si
`DATABASE_URL` n'est pas définie. Convenable pour développer et lancer les
tests, **pas** pour la production.

### Option B — PostgreSQL local

```sql
CREATE DATABASE docuware;
CREATE USER docuware WITH PASSWORD 'motdepasse-fort';
GRANT ALL PRIVILEGES ON DATABASE docuware TO docuware;
```

Puis dans `backend/.env` :

```ini
DATABASE_URL=postgresql://docuware:motdepasse-fort@localhost:5432/docuware
```

### Option C — Neon (recommandé)

1. Créer un projet sur [neon.tech](https://neon.tech) (branche *development*).
2. Copier la **connection string** avec `sslmode=require` — utiliser la
   variante **pooled** (`…-pooler.…`) pour l'application.
3. Dans `backend/.env` :
   `DATABASE_URL=postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/docuware?sslmode=require`

## 7. Migrations et données de référence

```bash
python manage.py migrate
python manage.py seed_demo --avec-comptes   # référentiel ENSPD + comptes de démo
```

Le seed est **idempotent** (rejouable) et crée : 5 départements (GIT, GMSI,
QHSEI, GI-SI, Tronc Commun), 6 filières (dont TC1/TC2), 8 promotions, 9
modules, 8 types de documents, 9 extensions, les règles type↔extension, et —
avec `--avec-comptes` — un compte par rôle (mots de passe de démo
`DocuWare2026!`, **réservés à l'environnement local**).

Le **premier administrateur réel** se crée hors API (RB2) :

```bash
python manage.py createsuperuser   # matricule + email + mot de passe demandés
```

## 8. Lancer et vérifier

```bash
python manage.py runserver
```

- Santé : `curl http://localhost:8000/api/v1/sante` → `succes: true`.
- Swagger : `http://localhost:8000/api/docs/` (jeton requis).
- Connexion de démo : `POST /api/v1/auth/connexion` avec
  `{"identifiant": "24G00333", "mot_de_passe": "DocuWare2026!"}`.

## 9. Tests et qualité

```bash
pytest                       # 146 tests
pytest --cov=apps --cov=config --cov-report=term-missing
ruff check .                 # analyse statique (0 erreur attendue)
black --check .              # formatage
```

Pour valider les **migrations sur PostgreSQL** depuis les tests :
`TEST_DATABASE_URL=postgresql://… pytest` (sinon SQLite, plus rapide).

## 10. Tâches planifiées en local (équivalents des crons Vercel)

```bash
# purge des rejets expirés (fenêtre 48 h)
python - <<'PY'
import os, django
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings.dev")
django.setup()
from rest_framework.test import APIRequestFactory
from apps.core.views_cron import VueCronPurgeRejets
print(VueCronPurgeRejets.as_view()(APIRequestFactory().get("/")).status_code)
PY
```

En production, Vercel Cron appelle quotidiennement
`GET /api/v1/cron/purge-rejets` et `GET /api/v1/cron/relance-moderateurs`
avec `Authorization: Bearer <CRON_SECRET>` (configuré dans `vercel.json`).

## 11. Dépannage (FAQ)

| Symptôme | Cause probable / solution |
|---|---|
| `ModuleNotFoundError: django` | venv non activé ou `pip install -r requirements.txt` manquant. |
| `SECRET_KEY est obligatoire en production` | `DJANGO_ENV=prod` sans `SECRET_KEY` — définir la variable. |
| Erreur de connexion Neon | `sslmode=require` manquant dans `DATABASE_URL`, ou pare-feu. |
| `429 QUOTA_ATTEINT` en testant l'inscription | throttling du contrat (3/min) — attendre une minute. |
| Email non reçu | en dev, les emails s'affichent dans la **console** du serveur (`EMAIL_BACKEND=console`). |
| Fichier 415/413 au dépôt | extension/MIME non autorisée pour ce type (voir `GET /referentiels`) ou fichier > 18 Mo. |
