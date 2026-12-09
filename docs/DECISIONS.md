# DECISIONS — Décisions actées et corrections itératives

Ce document consigne les décisions **actées par le maître d'ouvrage**
(D1-D19) et les **corrections itératives** issues du cahier des charges
(I1-I15) puis de la **revue du contrat v1.0.0** (R1-R19), avec les points
encore ouverts. Il fait foi pour toutes les équipes et les IA du projet
DocuWare.

## 1. Décisions actées (D1-D19) — non négociables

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
| D19 | Matricule → rôle | **Acté v1.1.0 (exigence du maître d'ouvrage)** : le rôle est déduit du format du matricule à l'inscription (étudiant vs enseignant — formats très différents à l'ENSPD) ; MODERATEUR/ADMINISTRATEUR restent attribués par l'admin ; formats configurables (`MATRICULE_REGLES`, défauts tranchés — P6). Complète D9 (le défaut ETUDIANT est remplacé par la déduction). |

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

## 2 bis. Corrections de la revue du contrat v1.0.0 (R1-R19) — v1.1.0

Corrections demandées par le maître d'ouvrage lors de la revue du contrat
v1.0.0 (non implémenté), chacune formulée avec deux options et un défaut ;
les défauts actés sont appliqués dans le contrat v1.1.0.

| N° | Correction (revue) | Décision appliquée |
|---|---|---|
| R1 | **A1** — promotion jamais renseignée à l'inscription ; référentiels inaccessibles sans compte. | Option A actée : `id_promotion` obligatoire (étudiant), filière/département déduits, `GET /departements` `/filieres` `/promotions` publics ; changement de promotion par l'admin. |
| R2 | **A2** — visibilité RESTREINT inimplémentable. | Option A actée : champ `destinataires` (POST/PATCH /documents) + table `DOCUMENT_ACCES` (§4.17) ; aucun nouvel endpoint. |
| R3 | **A3** — pas de liste « mes dépôts ». | Paramètre `auteur=moi` sur GET /documents ; filtre `statut` autorisé avec ce paramètre pour tout utilisateur authentifié (ses documents uniquement). |
| R4 | **A4** — nouvelle version sur document VALIDE (non défini). | Règles écrites : document reste VALIDE, `id_version_courante` bascule à la validation, rejet porté par la version (48 h sur VERSION_DOCUMENT), compteur remis à 0 à chaque validation. |
| R5 | **A5** — indexation impossible après OCR (scan VALIDE). | Défaut acté : auteur peut PATCH les métadonnées d'un document SCAN en EN_ATTENTE ou VALIDE (visibilité restrictive, journalisé) ; suggestions ajoutées à SCAN_JOB. |
| R6 | **A6** — annonces : PUBLIC absent, CLASSE inexistante, périmètre enseignant non défini. | `type_cible = PUBLIC/PROMOTION/FILIERE/DEPARTEMENT`, `id_cible` null si PUBLIC, CLASSE retirée ; enseignant limité aux promotions/filières où il enseigne (**P5 tranché** : dérivation automatique — ENSEIGNANT_MODULE, contrat §4.18). |
| R7 | **A7** — périmètres de modération imprécis. | TRONC_COMMUN = filière type_cursus TC1/TC2 ; règle de rattachement document → périmètre écrite. |
| R8 | **B1** — cron : Vercel envoie `Authorization: Bearer <CRON_SECRET>`. | Option A actée : GET + bearer, comparaison temps constante ; idempotence de la relance ; fréquence Vercel à vérifier ; délais contrôlés à la requête. |
| R9 | **B2** — upload 20 Mo impossible par défaut (limite Vercel 4,5 Mo). | Option A actée : mode bêta activé, plateau fixé à **18 Mo** avec marge. |
| R10 | **B3** — téléchargement avec Bearer impossible via `<a>`/iframe. | Option A actée : 200 `{url, expire_le}` (URL signée 5 min) ; liens emails/notifications vers la page front ; CORS du stockage expose Content-Disposition. |
| R11 | **B4** — job OCR : aucun worker ni callback. | GET /scan/{id} interroge le microservice à la demande et met à jour SCAN_JOB (Flux 5). |
| R12 | **C1** — codes trop génériques. | Champ `sous_code` ajouté à l'enveloppe d'échec + table des valeurs (§2.4). |
| R13 | **C2** — connexion : cas non définis. | 401 `IDENTIFIANTS_INVALIDES` (message identique) ; 403 `EMAIL_NON_VERIFIE` → renvoi-code. |
| R14 | **C3** — énumération et throttling. | 409 inscription **neutre** (choix assumé documenté, réversible) ; throttling ajoutés (oubli 3/min, réinitialisation 3/min, vérification 5/min). |
| R15 | **C4** — suspension et jetons. | Refresh blacklistés + contrôle du statut à chaque requête (403 COMPTE_SUSPENDU) ; réactivation remet le compteur à 0 (défaut acté). |
| R16 | **D1-D3** — routes /v2, heure Douala, nommage des paramètres. | `/api/v2/ia/assistant` et `/api/v2/telegram/webhook` ; textes serveur en heure de Douala (17:40) ; paramètres harmonisés `id_*`. |
| R17 | **D4-D6** — P3 bloquant, avertissements/journal, enveloppe. | P3 tranché par le maître d'ouvrage : **scan multipage** (1..20 photos, back assemble) ; 3e avertissement tracé au **journal** ; exceptions d'enveloppe documentées + handler DRF + hook drf-spectacular. |
| R18 | **D7** — décompte entités, CREATION, exemples S3/R2, pagination/tri, §2 à compléter, id_auteur nullable. | 21 entités ; CREATION réservé v2 ; « stockage compatible S3 » + timestamp plausible ; table pagination/tri (§2.5) ; mot de passe + matricule + CORS (§2.11) ; `id_auteur` nullable. |
| R19 | **Exigences maître d'ouvrage** — rôle par matricule, scan multipage, front responsive/Android + page d'accueil animée. | D19 ci-dessus ; R17 (scan multipage) ; exigences front consignées dans `frontend/README.md` (hors périmètre API). |

## 3. Points d'architecture — tous soldés (défauts A validés par le maître d'ouvrage, 2026-12-09)

**Tous les points sont soldés** : le maître d'ouvrage a validé les défauts
proposés (option A). Chaque point reste modélisé comme **configuration**
modifiable sans changement de forme du contrat, conformément au protocole
d'architecture.

| N° | Question | Option A | Option B | Décision (MOA, 2026-12-09) |
|---|---|---|---|---|
| P1 | Domaines email institutionnels exacts à accepter à l'inscription ? | `@univ-douala.cm` + domaines ENSPD associés | liste stricte fournie par l'école | **A — tranché** : variable `ALLOWED_EMAIL_DOMAINS` |
| P2 | Liste définitive des extensions autorisées ? | pdf, docx, doc, pptx, xlsx, txt, png, jpg, jpeg | liste étendue (ajout zip, odt, odp…) | **A — tranché** : table EXTENSION + référentiel `/referentiels` (modifiable) |
| P4 | Liste définitive des 8 types de documents de référence à précharger ? | Voir la proposition dans CONTRAT_API.md §4.4 (cours, fiche TD, ancien sujet, corrigé, rapport de stage, mémoire, document administratif, autre) | liste imposée par l'école | **A — tranché** : les 8 types préchargés, modifiables par l'admin |
| P5 | Périmètre d'annonces d'un ENSEIGNANT (R6/A6) ? | Dérivation automatique : promotions/filières des modules où il enseigne (table d'association ENSEIGNANT→MODULE) | cibles autorisées désignées par l'admin (liste stockée) | **A — tranché** : dérivation automatique — table interne ENSEIGNANT_MODULE (contrat §4.18), gestion Django admin en MVP |
| P6 | Formats exacts des matricules ENSPD (D19) ? | Étudiant `^\d{2}[A-Z]\d{5}$` (ex. `24G00333`) ; enseignant numérique MINFOPRA/MINESUP `^\d{6,9}$` | formats officiels fournis par l'école | **A — tranché** : defaults configurables (`MATRICULE_REGLES`) ; l'école peut affiner les formats sans changement de forme du contrat |

**P3 — tranché (v1.1.0)** : le scan s'effectue sur **plusieurs pages**
(acté par le maître d'ouvrage) ; `POST /scan` reçoit 1 à 20 photos (une par
page) et le back assemble le PDF (option B du v1.0.0, étendue au
multipage).

## 4. Processus

- Toute nouvelle décision est ajoutée à ce tableau par PR vers `develop`.
- Le contrat API reflète ces décisions : `openapi.yaml` + `CONTRAT_API.md`
  modifiés ensemble, version SemVer, entrée dans `CHANGELOG.md`.
- Les questions non tranchées restent affichées ici jusqu'à décision.
