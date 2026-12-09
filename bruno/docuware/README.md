# Collection Bruno — DocuWare

Collection de test manuel de l'API DocuWare, **versionnée dans le dépôt**
(décisions D16/D17). Elle couvre les 58 endpoints du contrat API v1.0.0.

## Structure

- `bruno.json` : manifeste de la collection.
- `environments/Dev.bru` : base_url locale (`http://localhost:8000/api/v1`).
- `environments/Prod.bru` : base_url Vercel.
- `01-auth` … `11-ops` : un dossier par module du contrat.

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `base_url` | Base de l'API (`/api/v1`) |
| `access` | Jeton JWT d'accès — capturé automatiquement à la connexion |
| `refresh` | Jeton de rafraîchissement — capturé automatiquement |
| `cron_secret` | Secret des endpoints cron (à renseigner localement, **jamais committé**) |

Les variables `access` et `refresh` restent **vides dans les fichiers versionnés** : elles sont remplies à l'exécution par le script post-réponse des requêtes « Connexion » et « Rafraîchissement » (`bru.setEnvVar`). Aucun jeton réel ne doit être committé.

## Usage

1. Ouvrir Bruno → *Import collection* → sélectionner ce dossier.
2. Choisir l'environnement **Dev** (ou Prod après déploiement).
3. Exécuter « 04 - Connexion » (01-auth) : les jetons sont capturés.
4. Dérouler les autres requêtes ; les en-têtes `Authorization: Bearer {{access}}`
   sont déjà en place sur les requêtes protégées.
5. Pour les uploads multipart (`04-documents`, `06-scan`), les fichiers de
   démonstration sont fournis dans `fichiers/` (voir GUIDE_TESTS.md).
