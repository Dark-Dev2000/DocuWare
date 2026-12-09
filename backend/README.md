# DocuWare — Backend Django (GED de l'ENSPD)

Backend de la gestion électronique des documents de l'**École Nationale
Supérieure Polytechnique de Douala** : dépôt et validation de documents,
visibilité par promotion/filière/département, scan OCR multipage, notifications
et annonces. Le front React (développé en parallèle) n'accède **jamais** à la
base : toute opération passe par cette API REST, conforme au contrat
[`CONTRAT_API.md`](../docs/api/CONTRAT_API.md) **v1.1.0** (58 endpoints sous
`/api/v1/`).

| | |
|---|---|
| Stack | Python 3.12 · Django 5.2 LTS · Django REST Framework · PostgreSQL (Neon) |
| Auth | JWT SimpleJWT (access 15 min, refresh 7 j, rotation + blacklist) |
| Fichiers | disque privé (dev) / bucket S3-compatible privé (prod), URL signées 5 min |
| Déploiement | Vercel serverless (plan B : Railway — voir [DEPLOYMENT.md](DEPLOYMENT.md)) |
| Tests | pytest-django — **146 tests verts**, couverture ≈ 86 % |
| Qualité | ruff + black (zéro erreur) |

---

## 1. À quoi sert chaque bibliothèque (pour un débutant)

Le projet n'utilise que des bibliothèques standard et éprouvées. Elles
travaillent ensemble de la façon suivante : une requête HTTP arrive dans
**Django** (le framework web) qui la route vers une vue ; **DRF** transforme
les données JSON, applique les permissions et les erreurs ; **SimpleJWT**
vérifie le jeton `Authorization: Bearer …` ; le contenu écrit va dans
**PostgreSQL** (via **psycopg**) et les fichiers dans le stockage privé.

| Bibliothèque | Rôle |
|---|---|
| **Django** | Framework web : routage des URLs, modèles ORM, migrations, admin, sécurité par défaut (échapement XSS, protections SQL). |
| **Django REST Framework (DRF)** | Couche API REST : sérialiseurs (validation des données entrantes), vues, permissions, pagination, throttling, gestion d'erreurs. |
| **djangorestframework-simplejwt** | Authentification par jetons JWT : émission de `access` (15 min) et `refresh` (7 j), **rotation** et **blacklist** des refresh à la déconnexion. |
| **django-cors-headers** | Autorise le front React (Vercel) à appeler cette API en listant exactement ses origines (`CORS_ALLOWED_ORIGINS`). |
| **django-filter** | Filtres de recherche de `GET /documents` (q, type, département, filière, promotion, module, année, origine) — le filtre d'accès RB6 reste appliqué côté serveur. |
| **django-storages (+ boto3)** | Deux backends de stockage privé : disque local en dev, **bucket S3-compatible privé** (Cloudflare R2) en production avec **URL présignées 5 minutes**. |
| **drf-spectacular** | Génère la documentation OpenAPI/Swagger exposée à `/api/schema/` et `/api/docs/` (accès authentifié). |
| **Pillow** | Vérifie la **signature réelle des images** uploadées et assemble les photos du scan en un PDF multipage. |
| **whitenoise** | Sert les fichiers statiques de l'admin Django sans serveur dédié (obligatoire sur Vercel). |
| **python-dotenv** | Charge le fichier `backend/.env` en développement (les variables d'env restent la seule source des secrets). |
| **dj-database-url + psycopg** | Connection à PostgreSQL/Neon via une seule variable `DATABASE_URL`. |
| **pytest, pytest-django, pytest-cov** | Tests automatisés (API, permissions, sécurité, workflows métier) et mesure de couverture. |
| **ruff / black** | Analyse statique et formatage automatique du code. |
| **gunicorn** | Serveur WSGI de production pour le plan B Railway. |

## 2. Architecture du code

```
backend/
├── manage.py  requirements.txt  pytest.ini  vercel.json  ruff.toml  .env.example
├── config/
│   ├── settings/  base.py  dev.py  prod.py  test.py   # config par environnement
│   ├── urls.py        # toutes les routes du contrat sous /api/v1/
│   ├── wsgi.py asgi.py
├── apps/
│   ├── core/          # enveloppe des réponses, codes d'erreur, journal, stockage privé, cron, santé
│   ├── users/         # comptes, rôles, codes de vérification, périmètres, avertissements, JWT
│   ├── academic/      # départements, filières, promotions, modules, types, extensions
│   ├── documents/     # documents, versions, validations, accès restreints (RB3-RB8)
│   ├── moderation/    # bannette, décisions, commentaires, requêtes (RB4/RB5/RB9/RB12)
│   ├── notifications/ # notifications in-app + emails SMTP
│   ├── announcements/ # annonces ciblées (RB10)
│   └── scan/          # jobs OCR, client microservice (RB16)
├── media_prive/       # stockage dev uniquement (hors Git)
├── docs/              # schéma OpenAPI généré
└── tests/             # tests pytest par module + fixtures (tests/conftest.py)
```

**Règle d'or** : la logique métier vit dans `services.py` de chaque app ; les
vues valident (sérialiseur), appellent un service et répondent ; les classes
de permission vivent dans `permissions.py`. Aucune duplication entre vues.

## 3. Démarrage rapide avec Visual Studio Code (débutant)

Prérequis : **Python 3.12** et Git installés ; VS Code avec l'extension
**Python** (Microsoft).

1. **Extraire le projet** : dézippez (ou `git clone`) puis ouvrez le dossier
   `backend/` : VS Code → *Fichier → Ouvrir le dossier…*.
2. **Ouvrir deux terminaux** dans VS Code : menu *Terminal → Nouveau terminal*
   (une fois suffit ; le second sert plus tard au front).
3. **Créer l'environnement virtuel** (isole les dépendances du projet) :

   ```bash
   python -m venv .venv
   # Windows :
   .venv\Scripts\activate
   # macOS / Linux :
   source .venv/bin/activate
   ```

4. **Installer les dépendances** :

   ```bash
   pip install -r requirements.txt
   ```

5. **Configurer les variables** : copiez `.env.example` en `.env` :

   ```bash
   cp .env.example .env      # Windows : copy .env.example .env
   ```

   En développement, les défauts suffisent pour démarrer (SQLite + console
   email + stockage disque). Pour PostgreSQL, renseignez `DATABASE_URL`
   (voir [INSTALLATION.md](INSTALLATION.md) pour Neon).

6. **Appliquer les migrations** (création des tables) :

   ```bash
   python manage.py migrate
   ```

7. **Charger le référentiel ENSPD de démonstration** (départements GIT,
   GMSI, QHSEI, GI-SI, Tronc Commun ; 8 types de documents ; extensions ;
   comptes de démo par rôle — mots de passe **de démo, local uniquement**) :

   ```bash
   python manage.py seed_demo --avec-comptes
   ```

   | Compte | Identifiant | Mot de passe (LOCAL uniquement) |
   |---|---|---|
   | Admin | `admin.demo@univ-douala.cm` | `DocuWare2026!` |
   | Modérateur (périm. GIT + TC1) | `moderateur.demo@univ-douala.cm` | `DocuWare2026!` |
   | Enseignant | `enseignant.demo@univ-douala.cm` | `DocuWare2026!` |
   | Étudiant | `etudiant.demo@univ-douala.cm` ou `24G00333` | `DocuWare2026!` |

8. **Lancer le serveur** :

   ```bash
   python manage.py runserver
   ```

9. **Vérifier** : ouvrez `http://localhost:8000/api/v1/sante`
   → `{"succes": true, "donnees": {"api": "ok", ...}}`.
   La documentation interactive est sur `http://localhost:8000/api/docs/`
   (connectez-vous avec un jeton d'accès).

10. **Lancer les tests** :

    ```bash
    pytest                                # toute la suite (146 tests)
    pytest --cov=apps --cov-report=term   # avec couverture
    ```

> **SQLite par défaut en dev** : pour tester sur PostgreSQL/Neon dès le
> développement, renseignez `DATABASE_URL` dans `backend/.env` puis relancez
> `python manage.py migrate`. En production, PostgreSQL est obligatoire.

## 4. Enveloppe des réponses (contrat §2.3)

Toute réponse suit le format du contrat :

```json
// succès (les listes paginées ajoutent meta.pagination)
{ "succes": true, "donnees": { }, "meta": { "pagination": { "page": 1, "pages": 5, "total": 87, "taille_page": 20 } } }

// échec
{ "succes": false, "code": "VALIDATION_ERREUR", "sous_code": "CODE_EXPIRE", "message": "…", "erreurs": { "champ": ["…"] } }
```

Codes métier : `VALIDATION_ERREUR`, `AUTHENTIFICATION_REQUISE`,
`IDENTIFIANTS_INVALIDES`, `EMAIL_NON_VERIFIE`, `PERMISSION_REFUSEE`,
`COMPTE_SUSPENDU`, `INTROUVABLE`, `CONFLIT`, `FICHIER_TROP_GRAND`,
`EXTENSION_REFUSEE`, `QUOTA_ATTEINT`, `ERREUR_SERVEUR`, `NOT_IMPLEMENTED`
(voir [API.md](API.md)).

## 5. Règles métier implémentées (RB1 → RB16)

Toutes les règles du cahier des charges sont implémentées dans les services et
testées une par une : rôle déduit du **format du matricule** (D19), code de
vérification 6 chiffres (15 min, 5 tentatives), plateau **18 Mo**, extension +
MIME + signature réelle, doublon SHA-256 par auteur, circuit de validation par
le modérateur du périmètre, publication directe enseignant, rejet avec
**fenêtre de 48 h**, 3 rejets consécutifs = redépôt fermé, matrice d'accès
RB6 appliquée AVANT la pagination, versions et archivage, commentaires modérés,
annonces ciblées (dérivation P5 v1.2.0 via ENSEIGNANT_MODULE), suspension au 3e avertissement avec remise à zéro à la
réactivation, requêtes admin, journal d'activité complet, crons protégés par
`CRON_SECRET` (purge des rejets + relance des modérateurs), scan OCR multipage
via microservice dédié. Détails : [SECURITY.md](SECURITY.md) et
[DATABASE.md](DATABASE.md).

## 6. Documentation du projet

- [INSTALLATION.md](INSTALLATION.md) — installation détaillée (Windows/macOS/Linux) + PostgreSQL/Neon.
- [API.md](API.md) — conventions de l'API, points vers `/api/docs/` et le contrat.
- [DATABASE.md](DATABASE.md) — schéma relationnel, index, relations, migrations.
- [SECURITY.md](SECURITY.md) — chaque menace et sa protection.
- [DEPLOYMENT.md](DEPLOYMENT.md) — Vercel + Neon + R2 + microservice OCR, plan B Railway.
