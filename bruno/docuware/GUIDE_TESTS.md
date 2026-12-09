# Tester l'API DocuWare avec Bruno

Ce guide explique comment exécuter la collection Bruno versionnée dans le dépôt
(`bruno/docuware/`) contre l'API DocuWare — en local d'abord, puis contre le
déploiement Vercel. La collection couvre les 58 endpoints du contrat (11
dossiers, 56 requêtes) et capture automatiquement les jetons JWT à la connexion.

---

## 1. Prérequis

### a) Backend lancé en local

```bash
git clone https://github.com/Dark-Dev2000/DocuWare.git
cd DocuWare/backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_demo --avec-comptes    # référentiels + comptes de démo
python manage.py runserver                   # http://localhost:8000
```

En dev, les e-mails (codes de vérification à 6 chiffres, notifications) sont
imprimés dans la **console du serveur Django** (`EMAIL_BACKEND=console`).

### b) Comptes de démonstration créés par `seed_demo --avec-comptes`

| Rôle | Email | Matricule |
|---|---|---|
| ADMINISTRATEUR | `admin.demo@univ-douala.cm` | `1000001` |
| MODERATEUR | `moderateur.demo@univ-douala.cm` | `1000002` |
| ENSEIGNANT | `enseignant.demo@univ-douala.cm` | `0987654` |
| ETUDIANT | `etudiant.demo@univ-douala.cm` | `24G00333` |

Mot de passe commun : **`DocuWare2026!`** (démonstration locale uniquement).
L'enseignant est rattaché au module **BD3** (filière GIT-ING) ; le modérateur
couvre le département **GIT** et le tronc commun **TC1**. Les comptes sont
créés déjà ACTIF et vérifiés : la connexion fonctionne directement.

### c) Fichiers d'exemple pour les uploads

Les requêtes multipart référencent 4 fichiers dans `bruno/docuware/fichiers/` :
`exemple-cours.pdf` (dépôt), `exemple-cours-v2.pdf` (nouvelle version),
`photo-1.jpg` et `photo-2.jpg` (scan). Ils sont fournis dans le dossier `fichiers/` de la collection.

Le serveur **contrôle la signature réelle** des fichiers (PDF, image, ZIP) :
ne pas renommer un `.txt` en `.pdf`, le dépôt serait refusé.

### d) Secret des crons (optionnel)

Pour le dossier `11-ops` : renseigner la variable `cron_secret` de
l'environnement avec la valeur `CRON_SECRET` du `.env` du backend.

---

## 2. Ouvrir la collection

### Option A — Application Bruno (recommandée pour le test manuel)

1. Installer Bruno : <https://www.usebruno.com/downloads>.
2. **Open Collection** (pas « Import » : c'est déjà une collection Bruno) →
   sélectionner le dossier `DocuWare/bruno/docuware`.
3. Choisir l'environnement **Dev** en haut à droite
   (`base_url = http://localhost:8000/api/v1`). L'environnement **Prod** cible
   `https://docuware-backend.vercel.app/api/v1`.
4. Exécuter **« 04 - Connexion »** (dossier `01-auth`) : le script
   post-réponse capture `access` et `refresh` dans l'environnement actif ;
   toutes les requêtes protégées envoient déjà
   `Authorization: Bearer {{access}}`.
5. Dérouler les dossiers dans l'ordre `01` → `11`.

### Option B — CLI (idéal pour une vérification rapide ou la CI)

```bash
npm install -g @usebruno/cli
cd DocuWare/bruno/docuware

bru run 01-auth --env Dev          # un dossier
bru run --env Dev                  # toute la collection, dans l'ordre
bru run "05-validation" --env Dev --reporter-json resultats.json
```

Les jetons capturés (`bru.setEnvVar`) restent valables **pendant le run** :
un run complet de la collection fonctionne sans retoucher les environnements.
L'`access` dure 15 min : relancer « Connexion » ou « Rafraîchissement » s'il
expire en cours de route.

---

## 3. Scénario de test recommandé

Exécuter dans cet ordre, en changeant de compte via la requête « Connexion »
(modifier `identifiant` : email **ou** matricule) :

| Ordre | Dossier | Compte | Ce qu'on vérifie |
|---|---|---|---|
| 1 | `01-auth` | étudiant | Connexion, jetons capturés, `/auth/moi`, inscription d'un nouveau compte (code à lire dans la console Django) |
| 2 | `03-structure` | étudiant | Départements/filières/promotions/modules publics — **noter les vrais IDs** |
| 3 | `04-documents` | enseignant | Dépôt multipart (fichier réel), fiche, versions, téléchargement = URL signée 5 min, aperçu |
| 4 | `05-validation` | modérateur | Bannette du périmètre, décision VALIDE/REJETE sur une version, notification à l'auteur |
| 5 | `06-scan` | étudiant | Dépôt de 2 images → job de scan ; `GET /scan/{id}` interroge l'OCR si `OCR_SERVICE_URL` est configuré |
| 6 | `07-notifications` | étudiant | Liste, compteur de non lus, marquage lu |
| 7 | `08-annonces` | modérateur | Publication dans le périmètre ; `PUBLIC` réservé à l'admin |
| 8 | `09-moderation` | modérateur | Avertissement (le 3ᵉ suspend automatiquement), commentaires à modérer, requêtes SUPPRESSION |
| 9 | `10-journal` | admin | Journal d'activité (RB14) |
| 10 | `11-ops` | — | Sondes de santé (publiques), crons avec `Bearer {{cron_secret}}`, endpoints v2 réservés |

---

## 4. Remplacer les IDs littéraux

Certaines requêtes contiennent des IDs d'exemple issus du contrat — à remplacer
par les IDs réels de votre base :

- `04-documents/02 - Depot` : `id_type`, `id_promotion`, `id_module`
  → les récupérer via `03-structure` (avec `enseignant.demo`, viser le module
  **BD3** et sa promotion pour respecter le périmètre du dépôt RB3).
- `04-documents/03 - Fiche`, `06 - Versions`, `09 - Telechargement`… :
  remplacer l'ID du document par celui **renvoyé par le dépôt** (champ
  `donnees.id` de la réponse).
- `05-validation/02 - Decision` : `/versions/102/decision` → remplacer `102`
  par l'ID de la version EN_ATTente affichée dans la bannette (`05-validation/01`).
- `09-moderation` : même principe (ID du commentaire, de la requête, de
  l'utilisateur averti).

Astuce : après chaque création (dépôt, version, annonce), lire l'ID dans la
réponse et le copier dans la requête suivante.

---

## 5. Lire les réponses (enveloppe uniforme)

Toute réponse suit le contrat :

```json
{ "succes": true, "donnees": { ... }, "meta": { "page": 1, "taille_page": 20, "total": 42 } }
```

En cas d'erreur : `succes: false` + un `code` métier explicite, par exemple
`IDENTIFIANTS_INVALIDES` (401), `COMPTE_SUSPENDU` (403), `PERMISSION_REFUSEE`
(403), `FICHIER_TROP_VOLUMINEUX` (413), `EXTENSION_NON_AUTORISEE` (400),
`DOCUMENT_DEJA_EXISTANT` (409), `VERSION_DEJA_TRAITEE` (409),
`DELAI_DEPASSE` (400). Le `code` est la référence à chercher dans
`backend/API.md` (§2.4) et `SECURITY.md`.

---

## 6. Dépannage rapide

| Symptôme | Cause probable / solution |
|---|---|
| 401 `IDENTIFIANTS_INVALIDES` à la connexion | Mot de passe de démo : `DocuWare2026!` (la collection est alignée sur `seed_demo`) |
| Connexion bloquée 429 | Throttling connexion : 5 tentatives/min — attendre une minute |
| Compte non vérifié / code requis | En dev, le code à 6 chiffres s'affiche dans la **console Django** (15 min de validité, 5 tentatives) |
| 403 sur une requête | Mauvais rôle pour cet endpoint : reconnectez-vous avec le compte indiqué au tableau du §3 |
| 404 sur `/versions/102`… | ID littéral d'exemple : remplacer par un ID réel (§4) |
| Dépôt refusé (signature) | Le fichier doit être un **vrai** PDF/JPEG ; utiliser les fixtures fournies |
| Erreur « file not found » dans Bruno | Les 4 fichiers manquent dans `bruno/docuware/fichiers/` — les copier depuis `fichiers-bruno/` |
| Job de scan en ECHEC | Aucun microservice OCR derrière `OCR_SERVICE_URL` : normal en local sans OCR, le document reste déposé (métadonnées partielles, A5) |
| URL signée expirée | Les liens de téléchargement/apercu expirent après **5 min** (B3) : relancer la requête |
| Compte suspendu au milieu des tests | 3ᵉ avertissement = suspension automatique (C4) : reconnecter un autre compte ou réinitialiser la base |
| `cron_secret` rejeté (403) | Renseigner `cron_secret` dans l'environnement Bruno avec la valeur `CRON_SECRET` du `.env` |

Après un test complet (notamment avertissements/suspension), le plus simple est
de repartir d'une base propre : supprimer `db.sqlite3` puis relancer
`migrate` + `seed_demo --avec-comptes`.

---

## 7. Rappels de sécurité

- Les variables `access`, `refresh` et `cron_secret` **restent vides dans les
  fichiers versionnés** ; elles sont remplies à l'exécution dans la session
  Bruno — ne jamais committer un jeton réel.
- Le mot de passe `DocuWare2026!` n'est valable **qu'en local** (comptes de
  démonstration) : ne jamais l'utiliser en production.
- Les requêtes `11-ops/04` et `11-ops/05` (v2) sont **réservées** : leurs
  réponses servent à vérifier que les endpoints futurs sont bien verrouillés.
