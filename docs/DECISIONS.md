# DECISIONS — Décisions actées et corrections itératives

Ce document consigne les décisions **actées par le maître d'ouvrage** (D1-D18)
et les **corrections itératives** issues du cahier des charges (I1-I15), avec
les points encore ouverts. Il fait foi pour toutes les équipes et les IA du
projet DocuWare.

## 1. Décisions actées (D1-D18) — non négociables

| N° | Thème | Décision |
|---|---|---|
| D1 | Stack front | React 19 + Vite + JS ES6+ + Tailwind CSS + React Router + Axios + TanStack Query + React Hook Form/Zod + Lucide. |
| D2 | Stack back | Python 3.12 + Django 5 + DRF + SimpleJWT + drf-spectacular + pytest-django. |
| D3 | Base de données | PostgreSQL (Neon) dès le développement ; SQLite toléré en CI rapide uniquement. |
| D4 | Fichiers | Hors base : disque privé en dev, S3-compatible en prod ; accès uniquement via l'API avec URL signées à durée limitée (5 min) ; jamais d'URL publique permanente. |
| D5 | Validation | Modérateur du périmètre valide chaque dépôt d'étudiant ; dépôts d'enseignants publiés directement sans validation (journalisés). |
| D6 | Rejet | Motif + statut REJETE conservé 48 h (correction ou contestation possibles), puis suppression automatique ; 3 rejets consécutifs ferment le redépôt. |
| D7 | Visibilité | PUBLIC / FILIERE / PROMOTION / DEPARTEMENT / RESTREINT (enum du modèle relationnel). |
| D8 | Dépôts étudiants | Tous les types de documents autorisés, sous validation. |
| D9 | Inscription | Email institutionnel + code de vérification à 6 chiffres (15 min, 5 tentatives) ; rôle par défaut ETUDIANT ; autres rôles attribués par l'admin. |
| D10 | Authentification | JWT SimpleJWT : access 15 min, refresh 7 jours avec rotation, blacklist à la déconnexion. |
| D11 | Notifications | In-app + email (SMTP Brevo/Resend). Lien WhatsApp pré-rempli en option non actée. |
| D12 | Scan / OCR | Photos assemblées en PDF ; OCR PaddleOCR asynchrone via microservice dédié ; suivi par job. |
| D13 | Hébergement | Front Vercel ; Django Vercel serverless ; DB Neon ; fichiers S3-compatible ; plan B Railway documenté. |
| D14 | IA et bots | Assistant IA, bot Telegram, IA modératrice : hors MVP ; endpoints réservés (réponse 501). |
| D15 | Git | main + develop + feature/backend-* et feature/frontend-* ; PR obligatoires ; secrets jamais committés. |
| D16 | Contrat API | openapi.yaml (OpenAPI 3.1) + CONTRAT_API.md + collection Bruno dans le dépôt ; source de vérité unique. |
| D17 | Tests | Bruno (manuel), pytest-django (auto back), Vitest + RTL (front). |
| D18 | Langue / fuseau | Français partout ; Africa/Douala (UTC+1) ; dates ISO 8601 UTC dans l'API. |

## 2. Corrections itératives (I1-I15)

Liste reconstituée à partir des ajouts et corrections **actés** du cahier des
charges (prompt IA-0) ; la numérotation I1-I15 est attribuée par l'architecte
pour traçabilité et doit être confirmée par le maître d'ouvrage.

| N° | Correction | Impact |
|---|---|---|
| I1 | Ajout du champ `date_expiration_rejet` sur DOCUMENT (fenêtre de correction de 48 h après un rejet). | Modèle DOCUMENT + cron de purge. |
| I2 | Ajout du type de requête `CONTESTATION_REJET` dans REQUETE_MODERATEUR (l'auteur conteste dans les 48 h ; l'admin tranche). | Modèle REQUETE_MODERATEUR + endpoint requêtes. |
| I3 | Ajout de la table CODE_VERIFICATION (code à 6 chiffres, expiration 15 min, 5 tentatives max) pour la vérification email de l'inscription (D9). | Modèle CODE_VERIFICATION + endpoints inscription/renvoi. |
| I4 | Ajout de la table SCAN_JOB pour le suivi asynchrone des jobs OCR du microservice (D12). | Modèle SCAN_JOB + endpoints /scan. |
| I5 | Règle des 3 rejets consécutifs : fermeture du redépôt, suppression à l'expiration, avertissement possible (D6). | Compteur sur DOCUMENT + contrôle d'upload. |
| I6 | Enveloppe de réponse uniforme `{succes, donnees, meta}` / `{succes, code, message, erreurs}` sur toutes les routes. | Contrat API + middleware DRF. |
| I7 | Version d'API dans le chemin (`/api/v1/`) ; évolution par préfixe, pas par champ. | URLs et versionnage. |
| I8 | Contrainte d'unicité de `hash_sha256` **par utilisateur** (détection de doublons à l'upload → 409 CONFLIT). | Index + validation d'upload. |
| I9 | Plateau de taille de fichier à **20 Mo** côté serveur (413 FICHIER_TROP_GRAND). | Contrat + validation DRF. |
| I10 | Throttling dédié : connexion 5/min, inscription 3/min, renvoi de code 1/60 s (429 QUOTA_ATTEINT). | Throttles DRF. |
| I11 | Accès fichiers exclusivement par URL signées de 5 min, jamais d'URL publique permanente ; téléchargements tracés au journal (D4). | Endpoint téléchargement + stockage. |
| I12 | Endpoints cron protégés par en-tête `X-Cron-Secret` (purge des rejets expirés, relance des modérateurs). | Sécurité des tâches planifiées. |
| I13 | Endpoints v2 (assistant IA, bot Telegram) réservés et répondant **501 NOT_IMPLEMENTED** (D14). | Contrat + stubs DRF. |
| I14 | Domaines email institutionnels **configurables par variable d'environnement** (point ouvert P1, défaut `@univ-douala.cm` + domaines ENSPD associés). | Variable `ALLOWED_EMAIL_DOMAINS`. |
| I15 | Liste des extensions autorisées **configurable** (point ouvert P2, défaut : pdf, docx, doc, pptx, xlsx, txt, png, jpg, jpeg). | Table EXTENSION + référentiel. |

## 3. Points ouverts (à trancher par le maître d'ouvrage)

Aucun de ces points ne bloque le contrat v1.0.0 : chacun est modélisé comme
configuration avec un défaut proposé. Chaque question est posée avec deux
options et un défaut proposé, conformément au protocole d'architecture.

| N° | Question | Option A | Option B | Défaut proposé |
|---|---|---|---|---|
| P1 | Domaines email institutionnels exacts à accepter à l'inscription ? | `@univ-douala.cm` + domaines ENSPD associés | liste stricte fournie par l'école | Option A, via variable `ALLOWED_EMAIL_DOMAINS` |
| P2 | Liste définitive des extensions autorisées ? | pdf, docx, doc, pptx, xlsx, txt, png, jpg, jpeg | liste étendue (ajout zip, odt, odp…) | Option A, via table EXTENSION + référentiel `/referentiels` |
| P3 | Assemblage des photos en PDF lors du scan : côté front ou côté back ? | Front (formule D12 : « photos assemblées en PDF côté front ») | Back (formule normative des endpoints : « le back assemble le PDF ») | **Option B** — le contrat v1.0.0 suit la spécification normative des endpoints (POST /scan reçoit 1..5 images, le back assemble) ; l'option A allégerait le serveur serverless |
| P4 | Liste définitive des 8 types de documents de référence à précharger ? | Voir la proposition dans CONTRAT_API.md §4 (cours, fiche TD, ancien sujet, corrigé, rapport de stage, mémoire, document administratif, autre) | liste imposée par l'école | Option A, modifiable par l'admin sans changement de contrat |

## 4. Processus

- Toute nouvelle décision est ajoutée à ce tableau par PR vers `develop`.
- Le contrat API reflète ces décisions : `openapi.yaml` + `CONTRAT_API.md`
  modifiés ensemble, version SemVer, entrée dans `CHANGELOG.md`.
- Les questions non tranchées restent affichées ici jusqu'à décision.
