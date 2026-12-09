# ARCHITECTURE — Architecture cible DocuWare

## 1. Vue d'ensemble

DocuWare est une GED (gestion électronique de documents) hébergée en
**serverless** : le front React et l'API Django sont déployés sur Vercel, la
base PostgreSQL est hébergée par Neon, les fichiers sont stockés hors base
sur un stockage objet S3-compatible, et l'OCR PaddleOCR tourne dans un
microservice FastAPI séparé. Le front **n'accède jamais directement à la
base** : toute opération passe par l'API (contrat OpenAPI 3.1 dans
`docs/api/`).

```mermaid
flowchart LR
    NAV["React 19 + Vite + Tailwind<br/>(Vercel — front)"] -->|"HTTPS /api/v1<br/>Bearer JWT"| API["Django 5 + DRF + SimpleJWT<br/>(Vercel serverless — back)"]
    API -->|"SQL chiffré"| NEON[("PostgreSQL<br/>Neon")]
    API -->|"URL signées 5 min"| R2[("Stockage objet<br/>S3-compatible<br/>(R2 / Supabase / MinIO)")]
    API -->|"job OCR asynchrone"| OCR["Microservice FastAPI<br/>+ PaddleOCR"]
    API -->|"SMTP"| MAIL["Brevo / Resend<br/>(emails transactionnels)"]
    CRON["Vercel Cron"] -->|"X-Cron-Secret"| API
    ADMIN["ADMINISTRATEUR<br/>MODERATEUR<br/>ENSEIGNANT<br/>ETUDIANT"] --> NAV
```

## 2. Composants

| Composant | Technologie | Hébergement | Responsabilités |
|---|---|---|---|
| Front | React 19 + Vite + Tailwind CSS + React Router + Axios + TanStack Query + React Hook Form/Zod + Lucide | Vercel | UI explorateur, dépôt et scan (capture photos), bannette modérateur, back-office admin ; adaptateur snake_case → camelCase ; aucune connexion directe à la base |
| API | Django 5 + DRF + SimpleJWT + drf-spectacular | Vercel serverless (plan B Railway) | Contrat API v1, contrôle d'accès par rôle et visibilité, workflow de validation, notifications, journal, génération d'URL signées |
| Base | PostgreSQL (Neon) | Neon | 17 tables du modèle relationnel (voir CONTRAT_API.md §4) ; SQLite toléré uniquement en CI rapide |
| Stockage fichiers | S3-compatible (Cloudflare R2 / Supabase Storage / MinIO) ; disque privé en dev | Externe | Un fichier = une VERSION_DOCUMENT ; jamais de binaire en base ; URL signées 5 min uniquement |
| OCR | FastAPI + PaddleOCR | Service séparé | Extraction de texte des PDF de scan ; appelé asynchronement par l'API ; suivi via SCAN_JOB |
| Emails | SMTP Brevo ou Resend | Externe | Codes de vérification, notifications (validations, rejets, annonces, avertissements), réinitialisation de mot de passe |
| Cron | Vercel Cron | Vercel | `POST /cron/purge-rejets` (rejets expirés), `POST /cron/relance-moderateurs` (> 48 h sans examen) — protégés par `X-Cron-Secret` |

## 3. Flux clés

### 3.1 Dépôt étudiant → publication

1. Le front envoie `POST /documents` (multipart) : extension, MIME, taille
   (20 Mo) et doublon SHA-256 sont vérifiés par l'API.
2. L'API écrit le fichier sur le stockage objet, crée DOCUMENT + VERSION v1
   statut `EN_ATTENTE`, notifie les modérateurs du périmètre.
3. À 48 h sans examen : le cron `relance-moderateurs` notifie les
   modérateurs (RELANCE_MODERATEUR).
4. Décision `POST /versions/{id}/decision` : VALIDE → publication selon la
   visibilité + notifications in-app et email au périmètre cible
   (NOUVEAU_DOCUMENT avec lien de téléchargement) ; REJETE → fenêtre de
   48 h (`date_expiration_rejet`), correction ou contestation.

### 3.2 Scan OCR

1. Le front capture 1..5 photos, `POST /scan` (multipart).
2. L'API assemble le PDF (origine SCAN), crée le document
   (`EN_ATTENTE`, enseignant : VALIDE) et lance le job OCR.
3. Le microservice PaddleOCR extrait le texte ; le front interroge
   `GET /scan/{id}` (EN_COURS / TERMINE / ECHEC) et récupère le texte
   extrait + suggestions d'indexation.

> Point ouvert P3 : la décision D12 mentionne un assemblage PDF « côté
> front », la spécification normative des endpoints le place côté back.
> Le contrat v1.0.0 suit la spécification normative (back) — à confirmer.

### 3.3 Accès aux fichiers

Toujours : contrôle des droits serveur → URL signée 5 minutes (prod) ou flux
protégé (dev) → traçage au journal. Jamais d'URL publique permanente.

## 4. Matrice d'accès (rôle × visibilité)

| Rôle | PUBLIC | FILIERE | PROMOTION | DEPARTEMENT | RESTREINT |
|---|---|---|---|---|---|
| ADMINISTRATEUR | tout | tout | tout | tout | tout |
| MODERATEUR | tout | son périmètre | son périmètre | son périmètre | son périmètre |
| ENSEIGNANT | oui | sa filière | sa promotion | son département | hors cible : non |
| ETUDIANT | oui | sa filière | sa promotion | son département | non |

## 5. Hébergement et plan B

| Élément | Principal | Plan B |
|---|---|---|
| Front | Vercel | — (statique, portable partout) |
| API Django | Vercel serverless | Railway (Docker), documented in `backend/` when built |
| Base | Neon (PostgreSQL) | Railway PostgreSQL |
| Fichiers | Cloudflare R2 / Supabase Storage | MinIO auto-hébergé |
| OCR | Microservice FastAPI déployé séparément | Conteneur Railway |

## 6. Variables d'environnement (noms, jamais de valeurs)

| Variable | Composant | Rôle |
|---|---|---|
| `DJANGO_SECRET_KEY` | API | Clé de signature Django |
| `DATABASE_URL` | API | Connexion PostgreSQL (Neon) |
| `DEBUG` | API | Désactivé en production |
| `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | API | Domaines autorisés (front Vercel) |
| `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` | API | Durées SimpleJWT (15 min / 7 j) |
| `ALLOWED_EMAIL_DOMAINS` | API | Domaines institutionnels acceptés à l'inscription (point ouvert P1) |
| `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_REGION` | API | Stockage objet S3-compatible |
| `SIGNED_URL_SECONDS` | API | Durée des URL signées (défaut 300 s) |
| `OCR_SERVICE_URL`, `OCR_SERVICE_TOKEN` | API | Appel du microservice OCR |
| `EMAIL_BACKEND_URL` (SMTP) ou `BREVO_API_KEY` / `RESEND_API_KEY` | API | Envoi d'emails |
| `EMAIL_FROM` | API | Expéditeur transactionnel |
| `CRON_SECRET` | API + Vercel Cron | Protection des endpoints cron |
| `FRONTEND_URL` | API | Liens de notifications et réinitialisation |
| `VITE_API_BASE_URL` | Front | Base de l'API (`/api/v1`) |

**Règle d'or** : aucun secret dans le dépôt (`.env` ignoré, `.env.example`
sans valeurs réelles, variables Vercel en production).

## 7. Sécurité

- **Authentification** : JWT SimpleJWT — access 15 min, refresh 7 j avec
  rotation, blacklist à la déconnexion ; rôles déduits du compte.
- **Autorisation** : permissions DRF par rôle + filtre de visibilité
  appliqué côté serveur sur toute requête de lecture de document.
- **Fichiers** : contrôle d'extension et de MIME contre REGLE_TYPE_EXTENSION,
  plateau 20 Mo, hash SHA-256 calculé serveur, détection de doublons par
  utilisateur.
- **Throttling** : auth 5/min, inscription 3/min, renvoi de code 1/60 s.
- **Journal d'activité** : tout événement métier tracé (dépôts, décisions,
  téléchargements, suppressions, avertissements…).
- **Endpoints réservés** : v2 (assistant IA, bot Telegram) répondent 501.
