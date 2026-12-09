# DocuWare — GED de l'ENSPD

DocuWare est la plateforme de **gestion électronique des documents (GED)** de
l'École Nationale Supérieure Polytechnique de Douala (**ENSPD**, Université de
Douala, Cameroun). Elle centralise les documents utiles aux étudiants (cours,
fiches de TD, anciens sujets, documents administratifs), organise le dépôt de
fichiers avec indexation académique (département, filière, promotion, module),
fait passer chaque dépôt d'étudiant par un **workflow de validation** par un
modérateur, et permet la diffusion ciblée avec notifications, la recherche
multicritère, le versionnage complet des documents, les annonces, les
commentaires modérés, les avertissements et un journal d'activité exhaustif.
Le scan de documents papier depuis le téléphone intègre un OCR **PaddleOCR**
via un microservice séparé.

## Rôles

Les rôles ETUDIANT / ENSEIGNANT sont **déduits du format du matricule** à
l'inscription (D19 — les formats ENSPD des deux profils sont très
différents) ; MODERATEUR et ADMINISTRATEUR sont attribués par l'admin. Le
rôle n'est jamais choisi par l'utilisateur :

| Rôle | Capacités principales |
|---|---|
| **ETUDIANT** | Dépôt (sous validation), recherche, lecture, téléchargement, scan, commentaires |
| **ENSEIGNANT** | Hérite de l'étudiant ; dépôts publiés sans validation ; notifications de groupe |
| **MODERATEUR** | Hérite de l'étudiant ; valide ou rejette les dépôts de son périmètre ; modère les commentaires ; avertit les étudiants ; suggère des suppressions à l'admin ; publie des annonces |
| **ADMINISTRATEUR** | Supervise : utilisateurs, requêtes des modérateurs, annonces, commentaires, journal, désignation des modérateurs et périmètres |

## Stack technique

| Couche | Choix |
|---|---|
| Front | React 19 + Vite + JavaScript ES6+ + Tailwind CSS + React Router + Axios + TanStack Query + React Hook Form/Zod + Lucide (Vercel) |
| Back | Python 3.12 + Django 5 + Django REST Framework + SimpleJWT + drf-spectacular + pytest-django (Vercel serverless, plan B Railway) |
| Base de données | PostgreSQL (Neon) dès le développement ; SQLite toléré en CI rapide uniquement |
| Fichiers | Hors base : disque privé en dev, S3-compatible en prod (Cloudflare R2 / Supabase Storage / MinIO) ; accès uniquement par **URL signées 5 minutes** |
| OCR | PaddleOCR dans un microservice FastAPI séparé, suivi par job |
| Emails | SMTP Brevo ou Resend |
| Tâches planifiées | Vercel Cron (purge des rejets, relance des modérateurs) |
| Tests API | Bruno (manuel), pytest-django (back), Vitest + RTL (front) |

## Structure du dépôt

```
DocuWare/
├── README.md                  Présentation, structure, démarrage rapide, liens docs
├── CONTRIBUTING.md            Branches, commits conventionnels, checklist PR
├── .gitignore                 React + Django + secrets
├── backend/                   Réservé à l'IA-Back (Django) — vide pour l'instant
├── frontend/                  Réservé à l'IA-Front (React) — vide pour l'instant
├── docs/
│   ├── DECISIONS.md           Décisions D1-D19, corrections I1-I15 et revue R1-R19
│   ├── ARCHITECTURE.md        Architecture cible
│   └── api/
│       ├── openapi.yaml       Contrat OpenAPI 3.1 complet (source de vérité)
│       ├── CONTRAT_API.md     Version lisible : conventions, endpoints, flux
│       └── CHANGELOG.md       Versions du contrat (SemVer)
└── bruno/docuware/            Collection Bruno (environnements + .bru par module)
```

## Démarrage rapide — guide Git pour débutant

### 1. Configurer Git (une seule fois)

```bash
git config --global user.name "Votre Nom"
git config --global user.email "votre.email@univ-douala.cm"
```

### 2. Récupérer le projet (clone)

```bash
git clone https://github.com/Dark-Dev2000/DocuWare.git
cd DocuWare
```

### 3. Se placer sur la branche de développement

```bash
git checkout develop
git pull origin develop
```

### 4. Créer votre branche de travail

Les branches suivent la convention :
`feature/backend-*` pour le back, `feature/frontend-*` pour le front,
`docs/*` pour la documentation.

```bash
git checkout -b feature/backend-auth
```

### 5. Modifier, puis enregistrer (add / commit)

```bash
git add .                    # sélectionne vos modifications
git commit -m "feat(auth): ajoute la connexion par matricule"
```

Le message de commit suit les **commits conventionnels** :
`type(portée): description` — voir `CONTRIBUTING.md`.

### 6. Pousser vers GitHub (push)

```bash
git push -u origin feature/backend-auth
```

### 7. Ouvrir une Pull Request (PR)

Ouvrez la PR **vers `develop`** depuis la page GitHub du dépôt
(compare & pull request), décrivez vos changements, demandez une relecture.
La fusion se fait **par squash**. On ne pousse **jamais** directement sur
`main` ou `develop`.

### 8. Récupérer le travail des autres

```bash
git checkout develop
git pull origin develop
```

## Cycle de branches

```
main        ── seulement des PR depuis develop (versions stabilisées)
                ▲
develop     ── branche d'intégration : toutes les PR arrivent ici
                ▲
feature/backend-*   feature/frontend-*   docs/*
             ── branches de travail des IA et de l'équipe
```

- **PR obligatoires** vers `develop` ; fusion par **squash**.
- **main** ne reçoit que `develop` via PR (releases).
- **Secrets** : jamais dans un fichier, un commit ou une commande affichée.
  Ils vivent en variables d'environnement (`.env` local ignoré par Git,
  variables Vercel en production).

## Règle d'or : les secrets

- Aucun jeton, mot de passe ou clé ne doit être écrit dans un fichier du
  dépôt, dans un commit ou dans une commande affichée.
- En local : fichier `.env` (ignoré par Git — voir `.gitignore`), avec un
  `.env.example` versionné sans valeurs réelles.
- En production : variables d'environnement Vercel / Railway.
- Si un secret a été committé par erreur : **révoquez-le immédiatement**
  puis nettoyez l'historique avec l'aide d'un responsable.

## Documentation

| Document | Contenu |
|---|---|
| [`docs/api/CONTRAT_API.md`](docs/api/CONTRAT_API.md) | Contrat API lisible : conventions, endpoints, exemples, flux métier |
| [`docs/api/openapi.yaml`](docs/api/openapi.yaml) | Spécification OpenAPI 3.1 — **source de vérité unique** |
| [`docs/api/CHANGELOG.md`](docs/api/CHANGELOG.md) | Historique des versions du contrat |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Décisions D1-D19, corrections I1-I15 et revue R1-R19 |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Architecture cible et hébergement |
| [`bruno/docuware/`](bruno/docuware/) | Collection Bruno pour tester l'API |

## Statut du projet

Phase actuelle : **contrat API v1.2.0** — points d'architecture tous soldés
(défauts A validés par le maître d'ouvrage) et **contrat gelé** : les
missions IA-Back (Django) et IA-Front (React) peuvent démarrer sur cette
base. v1.0.0 et v1.1.0 déjà fusionnées ; branches `main` et `develop`
protégées (PR obligatoire, ≥ 1 validation, force push interdit).
Les branches `feature/backend-*` et `feature/frontend-*` sont prêtes et
réservées aux équipes de développement (IA-Back Django, IA-Front React).
Aucun code applicatif n'est encore présent, conformément au périmètre de la
mission d'architecture.
