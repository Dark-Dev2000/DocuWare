# CONTRAT API — DocuWare (GED ENSPD)

| | |
|---|---|
| **Version** | 1.0.0 |
| **Statut** | Source de vérité unique — approuvée pour l'implémentation IA-Front / IA-Back |
| **Date** | 2026-12-09 |
| **Spécification machine** | [`openapi.yaml`](./openapi.yaml) (OpenAPI 3.1, validée) |
| **Historique** | [`CHANGELOG.md`](./CHANGELOG.md) |
| **Décisions d'origine** | [`../DECISIONS.md`](../DECISIONS.md) (D1-D18, I1-I15) |

---

## 1. Objet et autorité du contrat

Ce document décrit l'intégralité de l'API REST de DocuWare, plateforme de
gestion électronique des documents de l'ENSPD (Université de Douala,
Cameroun). Il est **la source de vérité unique** partagée par l'IA-Front
(React) et l'IA-Back (Django REST Framework) :

- l'IA-Back **implémente exactement** ces endpoints, ces schémas et ces
  enveloppes de réponse (la sortie drf-spectacular doit coïncider avec
  `openapi.yaml` ; tout écart est un bug de conformité) ;
- l'IA-Front **consomme uniquement** ces endpoints (le front n'accède jamais
  directement à la base de données) ;
- toute modification passe par une nouvelle version (SemVer) et une entrée
  dans le CHANGELOG, via une pull request vers `develop`.

La liste d'endpoints de la section 3 est **normative** : aucun endpoint
supplémentaire ne doit être ajouté sans validation du maître d'ouvrage.

## 2. Conventions générales

### 2.1 URLs de base et versionnage

| Environnement | Base |
|---|---|
| Production (Vercel serverless) | `https://<backend>.vercel.app/api/v1/` |
| Développement local | `http://localhost:8000/api/v1/` |

La version d'API est **dans le chemin** (`/api/v1/`). Une évolution majeure
future passera par un préfixe `/api/v2/`, jamais par un changement de format
des réponses existantes.

### 2.2 Authentification (D10)

- En-tête : `Authorization: Bearer <access_token>`.
- JWT **SimpleJWT** : `access` **15 minutes**, `refresh` **7 jours avec
  rotation** (chaque rafraîchissement émet un nouveau refresh et invalide
  l'ancien) ; `refresh` **blacklisté à la déconnexion**.
- `401` = token absent, invalide ou expiré → le front rafraîchit ou renvoie
  à la connexion.
- `403` = token valide mais **permission refusée** (rôle, périmètre,
  visibilité) — ou compte suspendu (`COMPTE_SUSPENDU`).

### 2.3 Enveloppe de réponse uniforme

**Succès** (toutes les routes) :

```json
{
  "succes": true,
  "donnees": { "...": "..." },
  "meta": { "pagination": { "page": 1, "pages": 5, "total": 87, "taille_page": 20 } }
}
```

`meta` n'est présent que sur les listes paginées.

**Échec** (toutes les routes) :

```json
{
  "succes": false,
  "code": "VALIDATION_ERREUR",
  "message": "Message lisible en français.",
  "erreurs": { "champ": ["Message précis par champ."] }
}
```

Le front teste toujours `succes` puis, en cas d'échec, affiche `message` et
utilise `erreurs` pour le mapping champ par champ (React Hook Form + Zod).

### 2.4 Codes d'erreur métier

| Code | HTTP | Signification |
|---|---|---|
| `VALIDATION_ERREUR` | 400 | Requête invalide (champ manquant, format, code expiré…) |
| `AUTHENTIFICATION_REQUISE` | 401 | Jeton absent, invalide, expiré — ou secret cron invalide |
| `PERMISSION_REFUSEE` | 403 | Rôle, périmètre ou visibilité insuffisants |
| `COMPTE_SUSPENDU` | 403 | Compte suspendu (connexion refusée) |
| `INTROUVABLE` | 404 | Ressource inexistante ou non visible |
| `CONFLIT` | 409 | Doublon SHA-256, version déjà traitée, contestation hors délai, redépôt fermé (3 rejets) |
| `FICHIER_TROP_GRAND` | 413 | Fichier > 20 Mo (plateau serveur) |
| `EXTENSION_REFUSEE` | 415 | Extension / MIME refusé(e) pour ce type de document |
| `QUOTA_ATTEINT` | 429 | Throttling dépassé |
| `ERREUR_SERVEUR` | 500 | Erreur interne |
| `NOT_IMPLEMENTED` | 501 | Endpoint réservé v2 (D14) |

### 2.5 Pagination et tri

- Paramètres : `page` (défaut **1**) et `taille_page` (défaut **20**,
  maximum **100**).
- Réponse : bloc `meta.pagination` = `{page, pages, total, taille_page}`.
- Triage : paramètre `tri` — valeurs courantes `recent` (défaut),
  `ancien`, `pertinence` (recherche textuelle), `titre`.

### 2.6 Uploads de fichiers

- `multipart/form-data` ; champ fichier : `fichier` (dépôt, nouvelle
  version) ou `images` (1 à 5 images de scan).
- Taille maximale : **20 Mo** côté serveur → `413 FICHIER_TROP_GRAND`.
- Extension **et** MIME vérifiés contre la table `REGLE_TYPE_EXTENSION` →
  `415 EXTENSION_REFUSEE`.
- Hash **SHA-256** calculé côté serveur ; unicité **par utilisateur** →
  doublon détecté = `409 CONFLIT`.
- Les fichiers ne sont **jamais** en base : un fichier = une
  `VERSION_DOCUMENT` (identifiant de stockage interne).

### 2.7 Dates et fuseaux (D18)

- Format d'échange : **ISO 8601 UTC** (`2026-12-09T10:12:00Z`).
- Fuseau d'affichage côté front : **Africa/Douala (UTC+1)**.
- Années académiques : format `2026-2027`.

### 2.8 Throttling

| Endpoint | Limite |
|---|---|
| `POST /auth/connexion` | 5 tentatives / minute |
| `POST /auth/inscription` | 3 requêtes / minute |
| `POST /auth/renvoi-code` | 1 requête / 60 secondes |
| Autres routes | Limite globale raisonnable (à calibrer par l'IA-Back) |

Dépassement → `429 QUOTA_ATTEINT`.

### 2.9 Nommage et conventions de langage

- Champs JSON en **snake_case** français sans accents
  (`prenom`, `statut_compte`, `date_expiration_rejet`, `hash_sha256`).
- Les chemins d'URL n'acceptent pas d'accents :
  `/departements`, `/filieres`, `/referentiels`, `/sante`.
- Identifiants techniques (operationId, codes d'erreur) en anglais acceptable ;
  tous les messages et descriptions sont **en français**.
- Identifiants numériques : entiers (clés primaires Django).

### 2.10 Correspondance camelCase côté front (React)

L'API émet du snake_case ; l'IA-Front convient librement d'un adaptateur
(Axios interceptor) qui convertit en **camelCase** pour les composants React :

| API (snake_case) | Front (camelCase) |
|---|---|
| `statut_compte` | `statutCompte` |
| `date_expiration_rejet` | `dateExpirationRejet` |
| `annee_academique` | `anneeAcademique` |
| `hash_sha256` | `hashSha256` |

Cette conversion est **transparente** et ne modifie jamais le contrat :
`openapi.yaml` reste l'autorité.

## 3. Référence des endpoints (v1.0.0)

58 endpoints répartis en 11 modules. Les exemples ci-dessous sont normatifs.

### 3.1 Module Authentification (10 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `POST /auth/inscription` | Public | Corps : `email`, `matricule`, `nom`, `prenom`, `mot_de_passe`, `confirmation`. Crée un compte ETUDIANT inactif + envoi du code email (6 chiffres, 15 min, 5 tentatives). 409 si email/matricule déjà pris. Throttling 3/min. |
| `POST /auth/verification-email` | Public | Corps : `email`, `code`. Vérifie et active le compte. Retourne le message de confirmation. |
| `POST /auth/renvoi-code` | Public | Corps : `email`. Renvoie un nouveau code (throttling 1 requête/60 s). |
| `POST /auth/connexion` | Public | Corps : `identifiant` (email OU matricule), `mot_de_passe`. Retourne `access`, `refresh` et le profil. Comptes suspendus : 403 COMPTE_SUSPENDU. Throttling 5/min. |
| `POST /auth/rafraichissement` | Public | Corps : `refresh`. Retourne un nouvel `access` + un **nouveau** `refresh` (rotation). |
| `POST /auth/deconnexion` | Authentifié | Corps : `refresh`. Blackliste le refresh (SimpleJWT blacklist). |
| `GET /auth/moi` | Authentifié | Profil courant complet : rôle, promotion/filière/département, périmètres si modérateur, compteurs non lus. |
| `POST /auth/mot-de-passe/oubli` | Public | Corps : `email`. Envoie un lien de réinitialisation signé (expiration 1 h). Réponse **neutre** (pas d'énumération d'emails). |
| `POST /auth/mot-de-passe/reinitialisation` | Public | Corps : `jeton`, `nouveau_mot_de_passe`. Réinitialise et invalide les sessions. |
| `PATCH /auth/mot-de-passe` | Authentifié | Corps : `ancien_mot_de_passe`, `nouveau_mot_de_passe`. Changement connecté. |

**Exemple normatif — connexion :**

```
POST /api/v1/auth/connexion
{ "identifiant": "24G00333", "mot_de_passe": "MotDePasseFort1!" }

200 OK
{ "succes": true,
  "donnees": { "access": "eyJ...", "refresh": "eyJ...",
    "profil": { "id": 12, "nom": "MEKONTSO", "prenom": "MEBAEL",
                "role": "ETUDIANT", "statut_compte": "ACTIF",
                "promotion": { "id": 7, "niveau": 3, "annee_academique": "2026-2027" } } } }

403 (compte suspendu)
{ "succes": false, "code": "COMPTE_SUSPENDU", "message": "Ce compte est suspendu.", "erreurs": {} }
```

**Exemple — inscription :**

```
POST /api/v1/auth/inscription
{ "email": "mebael.mekontso@univ-douala.cm", "matricule": "24G00333",
  "nom": "MEKONTSO", "prenom": "MEBAEL",
  "mot_de_passe": "MotDePasseFort1!", "confirmation": "MotDePasseFort1!" }

201 Created
{ "succes": true,
  "donnees": { "message": "Compte créé. Un code de vérification à 6 chiffres a été envoyé à votre adresse email (valable 15 minutes).",
               "utilisateur": { "id": 12, "matricule": "24G00333",
                                "email": "mebael.mekontso@univ-douala.cm",
                                "statut_compte": "EN_ATTENTE" } } }

409 Conflict (email déjà pris)
{ "succes": false, "code": "CONFLIT", "message": "Cet email ou ce matricule est déjà utilisé.",
  "erreurs": { "email": ["Un compte existe déjà avec cette adresse."] } }
```

### 3.2 Module Utilisateurs (5 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /utilisateurs` | Admin | Liste paginée ; filtres `role`, `statut_compte`, `q` (nom/email/matricule). |
| `GET /utilisateurs/{id}` | Admin | Détail d'un utilisateur avec avertissements et documents publiés. |
| `PATCH /utilisateurs/{id}` | Admin | Modifie `role`, `statut_compte` (ACTIF/SUSPENDU), infos. Jamais accessible aux autres rôles. |
| `DELETE /utilisateurs/{id}` | Admin | Supprime le compte : anonymisation de l'auteur sur ses documents valides, suppression des dépôts en attente, tracé au journal. |
| `GET /utilisateurs/{id}/avertissements` | Admin | Historique des avertissements d'un utilisateur. |

**Exemple — réactivation d'un compte suspendu :**

```
PATCH /api/v1/utilisateurs/12
Authorization: Bearer <access>
{ "statut_compte": "ACTIF" }

200 OK
{ "succes": true,
  "donnees": { "id": 12, "matricule": "24G00333", "email": "mebael.mekontso@univ-douala.cm",
               "nom": "MEKONTSO", "prenom": "MEBAEL", "role": "ETUDIANT",
               "statut_compte": "ACTIF", "email_verifie": true,
               "date_creation": "2026-09-15T08:30:00Z" } }

403 (rôle insuffisant)
{ "succes": false, "code": "PERMISSION_REFUSEE",
  "message": "Vous n'avez pas les droits requis pour cette action.", "erreurs": {} }
```

### 3.3 Module Référentiels académiques (5 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /departements` | Authentifié | Liste des départements avec compteurs de documents. |
| `GET /filieres?departement_id=` | Authentifié | Filières d'un département (type_cursus inclus : TC1/TC2/INGENIEUR). |
| `GET /promotions?filiere_id=` | Authentifié | Promotions d'une filière (niveau, annee_academique). |
| `GET /modules?filiere_id=` | Authentifié | Modules d'une filière (niveau). |
| `GET /referentiels` | Authentifié | Types de documents (avec visibilite_defaut), extensions autorisées, règles type/extension, années académiques : alimente le formulaire d'indexation. |

**Exemple — référentiels (extrait) :**

```
GET /api/v1/referentiels
Authorization: Bearer <access>

200 OK
{ "succes": true,
  "donnees": { "types_documents": [
                 { "id": 1, "code": "COURS", "libelle": "Cours", "visibilite_defaut": "PROMOTION" },
                 { "id": 3, "code": "ANCIEN_SUJET", "libelle": "Ancien sujet d'examen", "visibilite_defaut": "FILIERE" } ],
               "extensions": [
                 { "id": 1, "code": "pdf", "mime_type": "application/pdf" },
                 { "id": 2, "code": "docx", "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" } ],
               "regles_type_extension": [ { "id_type_document": 1, "id_extension": 1 } ],
               "annees_academiques": ["2024-2025", "2025-2026", "2026-2027"] } }
```
### 3.4 Module Documents et versions (13 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /documents` | Authentifié | Recherche multicritère : `q`, `type`, `departement`, `filiere`, `promotion`, `module`, `annee_academique`, `origine`, `tri`, pagination. Le **filtre d'accès par visibilité est appliqué serveur**. Filtre `statut` seulement pour moderateurs/admin (403 sinon). |
| `POST /documents` | Étudiant+ | Multipart : `fichier` (max 20 Mo), `titre`, `description`, `id_type`, `id_promotion?`, `id_module?`, `id_departement?`, `visibilite`, `annee_academique`, `commentaire_version`. Crée version v1 statut EN_ATTENTE (ou VALIDE si auteur ENSEIGNANT), notifie les modérateurs du périmètre. Vérifications : extension, MIME, taille, doublon SHA-256 (409). |
| `GET /documents/{id}` | Selon accès | Fiche complète : métadonnées, version courante, historique de statuts. |
| `PATCH /documents/{id}` | Auteur (EN_ATTENTE) / Admin | Modifie uniquement les métadonnées d'indexation ; un document VALIDE exige une nouvelle version pour changer de fichier (403 sinon). |
| `DELETE /documents/{id}` | Admin | Suppression définitive (fichiers inclus), tracé au journal. |
| `GET /documents/{id}/versions` | Selon accès | Historique des versions (numéro, auteur, taille, hash, statut, dates). |
| `POST /documents/{id}/versions` | Auteur | Multipart : `fichier` + `commentaire_version`. Nouvelle version ; si le document était REJETE dans sa fenêtre de 48 h, la fenêtre s'annule et la version repasse EN_ATTENTE (enseignant : VALIDE direct). 409 si 3 rejets consécutifs (redépôt fermé). |
| `GET /versions/{id}` | Selon accès | Détail d'une version. |
| `GET /versions/{id}/telechargement` | Selon accès | Vérifie les droits puis renvoie **302** vers une URL signée S3 (5 min) en prod, ou le flux protégé (200) en dev. Comptabilise la consultation au journal. |
| `GET /versions/{id}/apercu` | Selon accès | Même contrôle ; renvoie le fichier inline (`Content-Disposition: inline`) pour la visionneuse. |
| `GET /documents/{id}/commentaires` | Selon accès | Commentaires VALIDES uniquement, paginés. |
| `POST /documents/{id}/commentaires` | Selon accès | Corps : `contenu`. Crée un commentaire EN_ATTENTE de modération. |
| `POST /documents/{id}/archivage` | Modérateur du périmètre / Admin | Passe le document en ARCHIVE (consultable, sort des résultats courants). |

**Exemple — dépôt d'un document :**

```
POST /api/v1/documents
Authorization: Bearer <access>
Content-Type: multipart/form-data

fichier=@td-bd-ch2.pdf
titre="TD corrigés — Bases de données (chapitre 2)"
description="Exercices corrigés de normalisation et SQL."
id_type=2
id_promotion=7
id_module=16
visibilite=PROMOTION
annee_academique=2026-2027
commentaire_version="Dépôt initial"

201 Created
{ "succes": true,
  "donnees": { "id": 91,
               "titre": "TD corrigés — Bases de données (chapitre 2)",
               "description": "Exercices corrigés de normalisation et SQL.",
               "statut": "EN_ATTENTE", "visibilite": "PROMOTION", "origine": "IMPORT",
               "annee_academique": "2026-2027",
               "type": { "id": 2, "code": "FICHE_TD", "libelle": "Fiche de TD" },
               "auteur": { "id": 12, "nom": "MEKONTSO", "prenom": "MEBAEL" },
               "promotion": { "id": 7, "niveau": 3, "annee_academique": "2026-2027" },
               "module": { "id": 16, "code": "BD3", "nom": "Bases de données" },
               "departement": { "id": 1, "code": "INFO", "nom": "Département Génie Informatique" },
               "version_courante": { "id": 102, "numero_version": 1, "taille_octets": 512000 },
               "date_expiration_rejet": null,
               "date_creation": "2026-12-09T10:12:00Z",
               "date_mise_a_jour": "2026-12-09T10:12:00Z" } }

409 Conflict (doublon SHA-256 du même utilisateur)
{ "succes": false, "code": "CONFLIT", "message": "Un document identique existe déjà dans vos dépôts.",
  "erreurs": { "fichier": ["Empreinte SHA-256 identique à un document déjà déposé par vous."] } }
```

**Exemple — téléchargement (production) :**

```
GET /api/v1/versions/102/telechargement
Authorization: Bearer <access>

302 Found
Location: https://r2.docuware.example/docuware/versions/102/td-bd-ch2.pdf?X-Expires=1730000000&X-Signature=abc123
```

### 3.5 Module Validation (2 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /validation/bannette` | Modérateur | Versions EN_ATTENTE du périmètre du modérateur ; filtre `statut` (EN_ATTENTE/VALIDE/REJETE) pour les onglets ; inclut documents VALIDE/REJETE récents du périmètre. |
| `POST /versions/{id}/decision` | Modérateur du périmètre | Corps : `decision` (VALIDE/REJETE), `motif` ? (recommandé pour REJETE). VALIDE : publication selon visibilité + notification in-app/email au périmètre cible (NOUVEAU_DOCUMENT) + lien de téléchargement dans la notification. REJETE : statut REJETE, `date_expiration_rejet` = maintenant + 48 h, notification DEPOT_REJETE avec motif et date limite. |

**Exemple — rejet motivé :**

```
POST /api/v1/versions/102/decision
Authorization: Bearer <access_moderateur>
{ "decision": "REJETE", "motif": "Pages manquantes : chapitre 2 incomplet." }

200 OK
{ "succes": true,
  "donnees": { "validation": { "id": 57, "decision": "REJETE",
                               "motif": "Pages manquantes : chapitre 2 incomplet.",
                               "date_decision": "2026-12-09T16:40:00Z",
                               "id_version": 102,
                               "moderateur": { "id": 3, "nom": "NDONGO", "prenom": "SIMON" } },
               "document": { "id": 91, "statut": "REJETE",
                             "date_expiration_rejet": "2026-12-11T16:40:00Z",
                             "nombre_rejets_consecutifs": 1 } } }
```

### 3.6 Module Scan et OCR (2 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `POST /scan` | Étudiant+ | Multipart : `images` (1..5, jpg/png) + métadonnées partielles (`titre?`, `id_type?`, `id_promotion?`, `id_module?`, `visibilite`, `annee_academique`). Le back assemble le PDF (origine SCAN — point ouvert P3), crée le document EN_ATTENTE (enseignant : VALIDE) et lance le job OCR du microservice. Retourne le document + l'id du job. |
| `GET /scan/{id}` | Auteur | Statut du job (EN_COURS/TERMINE/ECHEC) et, si terminé, texte extrait et suggestions d'indexation (titre, type détecté). |

**Exemple — suivi du job OCR :**

```
GET /api/v1/scan/41
Authorization: Bearer <access>

200 OK
{ "succes": true,
  "donnees": { "id": 41, "statut": "TERMINE",
               "date_creation": "2026-12-09T14:00:05Z",
               "date_fin": "2026-12-09T14:02:31Z",
               "texte_extrait": "CHAPITRE 1 — INTRODUCTION AUX RESEAUX ...\n1.1 Notions de base ...",
               "suggestions": { "titre_suggere": "Cours — Introduction aux réseaux (chapitre 1)",
                                "type_suggere": { "id": 1, "code": "COURS", "libelle": "Cours" } },
               "id_document": 95 } }
```

### 3.7 Module Notifications (3 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /notifications` | Authentifié | Notifications du destinataire, paginées, filtre `lu=` (true/false). |
| `POST /notifications/{id}/lecture` | Destinataire | Marque une notification comme lue. |
| `POST /notifications/lecture-totale` | Authentifié | Marque toutes les notifications comme lues. |

**Exemple — liste (extrait) :**

```
GET /api/v1/notifications?lu=false
Authorization: Bearer <access>

200 OK
{ "succes": true,
  "donnees": [ { "id": 214, "type": "DEPOT_REJETE",
                 "contenu": "Votre document « TD corrigés — Bases de données (chapitre 2) » a été rejeté : Pages manquantes : chapitre 2 incomplet. Vous pouvez corriger ou contester jusqu'au 11/12/2026 à 16:40.",
                 "date_envoi": "2026-12-09T16:40:05Z", "lu": false,
                 "lien": "/documents/91", "id_destinataire": 12 } ],
  "meta": { "pagination": { "page": 1, "pages": 1, "total": 4, "taille_page": 20 } } }
```

### 3.8 Module Annonces (3 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /annonces` | Authentifié | Annonces visibles : ciblées sur l'utilisateur (classe, promotion, filière ou département) ou publiques, les plus récentes d'abord. |
| `POST /annonces` | Modérateur / Enseignant / Admin | Corps : `titre`, `contenu`, `type_cible` (CLASSE/PROMOTION/FILIERE/DEPARTEMENT), `id_cible`. Notifie le groupe cible (in-app + email). Modérateur : cibles dans son périmètre uniquement (403 sinon). |
| `DELETE /annonces/{id}` | Admin (ou auteur) | Supprime une annonce (admin : toutes ; auteur : les siennes). |

**Exemple — publication d'une annonce :**

```
POST /api/v1/annonces
Authorization: Bearer <access_enseignant>
{ "titre": "Examen d'algorithmique — salle et horaires",
  "contenu": "L'examen aura lieu le 15/12/2026 de 08h à 10h en salle A2. Calculatrices non programmables autorisées.",
  "type_cible": "PROMOTION", "id_cible": 7 }

201 Created
{ "succes": true,
  "donnees": { "id": 9, "titre": "Examen d'algorithmique — salle et horaires",
               "contenu": "L'examen aura lieu le 15/12/2026 de 08h à 10h en salle A2. Calculatrices non programmables autorisées.",
               "date_publication": "2026-12-08T09:00:00Z",
               "auteur": { "id": 5, "nom": "TCHOUPO", "prenom": "ALAIN" },
               "type_cible": "PROMOTION", "id_cible": 7 } }
```

### 3.9 Module Modération (9 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `POST /moderation/avertissements` | Modérateur | Corps : `id_utilisateur`, `motif`. Crée un avertissement ; au 3e, suspension automatique + notification COMPTE_SUSPENDU + requête tracée. |
| `GET /moderation/commentaires` | Modérateur | File des commentaires EN_ATTENTE du périmètre. |
| `POST /commentaires/{id}/decision` | Modérateur du périmètre | Corps : `decision` (VALIDE/REJETE), `motif` ?. VALIDE : visible. REJETE : masqué + notification à l'auteur. |
| `GET /moderation/requetes` | Admin | Requêtes des modérateurs, filtre `statut`. |
| `POST /moderation/requetes` | Modérateur / Auteur | Corps : `type` (SUPPRESSION_DOCUMENT/SUPPRESSION_COMPTE/CONTESTATION_REJET), `motif`, `id_document?` ou `id_utilisateur_cible?`. Le CONTESTATION_REJET est créé par l'auteur d'un document rejeté (dans les 48 h) et transféré à l'admin. Hors délai : 409. |
| `PATCH /moderation/requetes/{id}` | Admin | Corps : `decision` (VALIDE/REJETE), `commentaire?`. VALIDE sur suppression : exécute (doc/compte). VALIDE sur contestation : remet le document en circuit (EN_ATTENTE) et annule la fenêtre de 48 h ; notifie l'émetteur. |
| `GET /moderation/perimetres` | Admin | Liste des périmètres de modération par modérateur. |
| `POST /moderation/perimetres` | Admin | Corps : `id_utilisateur`, `type_perimetre` (FILIERE/DEPARTEMENT/TRONC_COMMUN), `id_cible`. Désigne un périmètre (le rôle MODERATEUR est attribué si nécessaire). |
| `DELETE /moderation/perimetres/{id}` | Admin | Retire un périmètre. |

**Exemple — avertissement (2e d'une série) :**

```
POST /api/v1/moderation/avertissements
Authorization: Bearer <access_moderateur>
{ "id_utilisateur": 12, "motif": "Répétition de commentaires hors sujet malgré un premier rappel." }

201 Created
{ "succes": true,
  "donnees": { "avertissement": { "id": 5,
                                  "motif": "Répétition de commentaires hors sujet malgré un premier rappel.",
                                  "date_avertissement": "2026-12-09T15:20:00Z",
                                  "utilisateur": { "id": 12, "nom": "MEKONTSO", "prenom": "MEBAEL" },
                                  "emetteur": { "id": 3, "nom": "NDONGO", "prenom": "SIMON" } },
               "compteur_avertissements": 2, "compte_suspendu": false } }
```

**Exemple — décision admin sur une contestation :**

```
PATCH /api/v1/moderation/requetes/22
Authorization: Bearer <access_admin>
{ "decision": "VALIDE", "commentaire": "Contestation recevable — problème de rendu confirmé." }

200 OK
{ "succes": true,
  "donnees": { "id": 22, "type": "CONTESTATION_REJET",
               "motif": "Le chapitre 2 était complet ; les pages manquantes sont un problème de rendu de ma visionneuse.",
               "statut": "TRAITEE", "decision_admin": "VALIDE",
               "date_creation": "2026-12-09T17:10:00Z",
               "moderateur": null,
               "document": { "id": 91, "titre": "TD corrigés — Bases de données (chapitre 2)" },
               "utilisateur_cible": null } }
```

### 3.10 Module Journal (1 endpoint)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /journal` | Admin | Journal d'activité paginé ; filtres `action`, `id_utilisateur`, période (`date_debut`, `date_fin`). |

**Exemple :**

```
GET /api/v1/journal?action=VERSION_DECISION&id_utilisateur=3
Authorization: Bearer <access_admin>

200 OK
{ "succes": true,
  "donnees": [ { "id": 1523, "action": "VERSION_DECISION",
                 "cible_type": "VERSION_DOCUMENT", "cible_id": 102,
                 "utilisateur": { "id": 3, "nom": "NDONGO", "prenom": "SIMON" },
                 "date_action": "2026-12-09T16:40:00Z",
                 "details": "décision=REJETE ; document=91" } ],
  "meta": { "pagination": { "page": 1, "pages": 4, "total": 76, "taille_page": 20 } } }
```

### 3.11 Module Opérations et santé (5 endpoints)

| Endpoint | Rôle | Description |
|---|---|---|
| `GET /sante` | Public | Vérifie l'API, la base et le stockage ; pour les checks de déploiement. |
| `POST /cron/purge-rejets` | Secret cron | Supprime les documents REJETE dont `date_expiration_rejet` est dépassée sans contestation ni redépôt (fichiers inclus). Protégé par l'en-tête `X-Cron-Secret` ; appelé par Vercel Cron. |
| `POST /cron/relance-moderateurs` | Secret cron | Envoie RELANCE_MODERATEUR aux modérateurs des dépôts EN_ATTENTE de plus de 48 h sans examen. Protégé par `X-Cron-Secret`. |
| `GET /v2/ia/assistant` | Public (réservé) | Endpoint réservé v2 : répond 501 NOT_IMPLEMENTED avec message explicite. Aucune implémentation MVP. |
| `POST /v2/telegram/webhook` | Public (réservé) | Endpoint réservé v2 : répond 501 NOT_IMPLEMENTED avec message explicite. Aucune implémentation MVP. |

**Exemples :**

```
GET /api/v1/sante

200 OK
{ "succes": true,
  "donnees": { "api": "ok", "base_de_donnees": "ok", "stockage": "ok",
               "version_api": "1.0.0", "horodatage": "2026-12-09T10:00:00Z" } }

POST /api/v1/cron/purge-rejets
X-Cron-Secret: <CRON_SECRET>

200 OK
{ "succes": true, "donnees": { "documents_supprimes": 3 } }

GET /api/v1/v2/ia/assistant

501 Not Implemented
{ "succes": false, "code": "NOT_IMPLEMENTED",
  "message": "L'assistant IA est prévu pour la version 2 de DocuWare et n'est pas disponible en MVP.",
  "erreurs": {} }
```
## 4. Schémas de données de référence

Les 17 entités du modèle relationnel du cahier des charges. Chaque entité
correspond à un composant de `openapi.yaml` et sera implémentée par l'IA-Back
en modèle Django. Les schémas internes (jamais exposés par l'API) sont
signalés.

### 4.1 UTILISATEUR

| Champ | Type | Contraintes |
|---|---|---|
| `id` | entier | PK |
| `matricule` | chaîne | unique |
| `email` | email | unique, institutionnel (domaines configurables — P1) |
| `nom`, `prenom` | chaîne | obligatoires |
| `mot_de_passe_hash` | chaîne | **interne, jamais sérialisé** (hash Django) |
| `role` | enum | `ETUDIANT / ENSEIGNANT / MODERATEUR / ADMINISTRATEUR` — un seul rôle par utilisateur (enum, pas de table Rôle), déduit du compte |
| `statut_compte` | enum | `EN_ATTENTE / ACTIF / SUSPENDU` |
| `date_creation` | date-heure | ISO 8601 UTC |
| `email_verifie` | booléen | |
| `id_promotion` | FK | nullable (enseignants, admins) |
| `id_departement` | FK | nullable |

### 4.2 PERIMETRE_MODERATEUR

| Champ | Type | Contraintes |
|---|---|---|
| `id` | entier | PK |
| `id_utilisateur` | FK | → UTILISATEUR (le modérateur) |
| `type_perimetre` | enum | `FILIERE / DEPARTEMENT / TRONC_COMMUN` |
| `id_cible` | entier | identifiant de la cible supervisée |
| `date_designation` | date-heure | |

Définit ce que chaque modérateur supervise (bannette, commentaires, annonces).

### 4.3 Département / Filière / Promotion / Module

| Entité | Champs | Notes |
|---|---|---|
| DEPARTEMENT | `id`, `code`, `nom` | Référentiel racine |
| FILIERE | `id`, `code`, `nom`, `type_cursus` (TC1/TC2/INGENIEUR), `id_departement` FK | |
| PROMOTION | `id`, `niveau`, `annee_academique`, `id_filiere` FK | Ex. `{id: 7, niveau: 3, annee_academique: "2026-2027"}` |
| MODULE | `id`, `code`, `nom`, `niveau`, `id_filiere` FK | Indexation fine du dépôt |

Référentiel académique du dépôt et de l'explorateur ; exposé par
`GET /departements`, `GET /filieres`, `GET /promotions`, `GET /modules`,
`GET /referentiels`.

### 4.4 TYPE_DOCUMENT

| Champ | Type | Contraintes |
|---|---|---|
| `id` | entier | PK |
| `code` | chaîne | ex. COURS, FICHE_TD |
| `libelle` | chaîne | |
| `visibilite_defaut` | enum visibilité | valeur pré-cochée du formulaire |

**8 types de référence à précharger** — proposition (point ouvert P4) :
`COURS`, `FICHE_TD`, `ANCIEN_SUJET`, `CORRIGE`, `RAPPORT_STAGE`, `MEMOIRE`,
`DOCUMENT_ADMINISTRATIF`, `AUTRE`.

### 4.5 EXTENSION + REGLE_TYPE_EXTENSION

- EXTENSION : `id`, `code`, `mime_type`. Défaut proposé (point ouvert P2) :
  `pdf`, `docx`, `doc`, `pptx`, `xlsx`, `txt`, `png`, `jpg`, `jpeg`.
- REGLE_TYPE_EXTENSION : `id`, `id_type_document` FK, `id_extension` FK —
  table d'association qui définit les règles d'upload par type de document
  (vérifiées à chaque upload : extension **et** MIME).

### 4.6 DOCUMENT

| Champ | Type | Contraintes |
|---|---|---|
| `id` | entier | PK |
| `titre`, `description` | chaîne | recherche plein texte |
| `statut` | enum | `EN_ATTENTE / VALIDE / REJETE / ARCHIVE` |
| `visibilite` | enum | `PUBLIC / FILIERE / PROMOTION / DEPARTEMENT / RESTREINT` (D7) |
| `origine` | enum | `IMPORT / CREATION / SCAN` |
| `annee_academique` | chaîne | ex. 2026-2027 |
| `id_type` | FK | → TYPE_DOCUMENT |
| `id_promotion` | FK | nullable selon le type |
| `id_module` | FK | nullable |
| `id_departement` | FK | |
| `id_auteur` | FK | → UTILISATEUR |
| `id_version_courante` | FK | → VERSION_DOCUMENT |
| `date_expiration_rejet` | date-heure | **ajout acté (I1)** : règle 48 h, null sinon |
| `nombre_rejets_consecutifs` | entier | règle des 3 rejets (D6) |

### 4.7 VERSION_DOCUMENT

| Champ | Type | Contraintes |
|---|---|---|
| `id` | entier | PK |
| `numero_version` | entier | 1, 2, 3… |
| `chemin_fichier` | chaîne | identifiant stockage — **interne, jamais exposé** |
| `hash_sha256` | chaîne | 64 caractères, calculé serveur |
| `taille_octets` | entier | |
| `commentaire` | chaîne | commentaire de version |
| `date_depot` | date-heure | |
| `statut` | enum statut document | suit la décision |
| `id_document` | FK | → DOCUMENT |
| `id_auteur` | FK | → UTILISATEUR |

**Un fichier = une version ; jamais de binaire en base.**

### 4.8 VALIDATION

| Champ | Type |
|---|---|
| `id` | PK |
| `decision` | enum `VALIDE / REJETE` |
| `motif` | chaîne (recommandé pour REJETE) |
| `date_decision` | date-heure |
| `id_version` | FK → VERSION_DOCUMENT |
| `id_moderateur` | FK → UTILISATEUR |

Historique complet des décisions (une ligne par décision).

### 4.9 NOTIFICATION

| Champ | Type |
|---|---|
| `id` | PK |
| `type` | enum `DEPOT_VALIDE / DEPOT_REJETE / RELANCE_MODERATEUR / NOUVEAU_DOCUMENT / AVERTISSEMENT / ANNONCE / CONTESTATION / COMPTE_SUSPENDU` |
| `contenu` | texte |
| `date_envoi` | date-heure |
| `lu` | booléen |
| `lien` | chaîne nullable (ex. lien document dans NOUVEAU_DOCUMENT) |
| `id_destinataire` | FK → UTILISATEUR |

### 4.10 ANNONCE

| Champ | Type |
|---|---|
| `id` | PK |
| `titre`, `contenu` | chaînes |
| `date_publication` | date-heure |
| `id_auteur` | FK → UTILISATEUR |
| `type_cible` | enum `CLASSE / PROMOTION / FILIERE / DEPARTEMENT` |
| `id_cible` | entier |

Diffusion ciblée + notifications du groupe (in-app + email).

### 4.11 COMMENTAIRE

| Champ | Type |
|---|---|
| `id` | PK |
| `contenu` | texte (2000 max) |
| `date_depot` | date-heure |
| `statut_moderation` | enum `EN_ATTENTE / VALIDE / REJETE` |
| `id_document` | FK → DOCUMENT |
| `id_auteur` | FK → UTILISATEUR |

Les commentaires sont **modérés avant affichage** (seuls les VALIDE sont
retournés par `GET /documents/{id}/commentaires`).

### 4.12 AVERTISSEMENT

| Champ | Type |
|---|---|
| `id` | PK |
| `motif` | texte |
| `date_avertissement` | date-heure |
| `id_utilisateur` | FK → UTILISATEUR (destinataire) |
| `id_emetteur` | FK → UTILISATEUR (modérateur) |

3 avertissements = **suspension automatique** (COMPTE_SUSPENDU).

### 4.13 REQUETE_MODERATEUR

| Champ | Type |
|---|---|
| `id` | PK |
| `type` | enum `SUPPRESSION_DOCUMENT / SUPPRESSION_COMPTE / CONTESTATION_REJET` (CONTESTATION_REJET = **ajout acté I2**) |
| `motif` | texte |
| `statut` | enum `EN_ATTENTE / TRAITEE / REJETEE` |
| `decision_admin` | enum nullable `VALIDE / REJETE` |
| `date_creation` | date-heure |
| `id_moderateur` | FK nullable (null pour une contestation d'auteur) |
| `id_document` | FK nullable |
| `id_utilisateur_cible` | FK nullable |

### 4.14 JOURNAL_ACTIVITE

| Champ | Type |
|---|---|
| `id` | PK |
| `action` | chaîne (ex. DOCUMENT_DEPOT, VERSION_DECISION, FICHIER_TELECHARGEMENT) |
| `cible_type` | chaîne |
| `cible_id` | entier |
| `id_utilisateur` | FK (acteur) |
| `date_action` | date-heure |

Trace tout événement métier (dépôts, décisions, téléchargements,
suppressions, avertissements, connexions…).

### 4.15 CODE_VERIFICATION (ajout acté I3)

| Champ | Type |
|---|---|
| `id` | PK |
| `email` | chaîne |
| `code` | 6 chiffres |
| `expiration` | date-heure (15 min) |
| `tentatives` | entier (max 5) |
| `consomme` | booléen |

**Schéma interne** — jamais exposé par l'API (nécessaire à la décision D9).

### 4.16 SCAN_JOB (ajout acté I4)

| Champ | Type |
|---|---|
| `id` | PK |
| `statut` | enum `EN_COURS / TERMINE / ECHEC` |
| `texte_extrait` | texte nullable |
| `id_document` | FK → DOCUMENT |
| `id_utilisateur` | FK → UTILISATEUR |
| `date_creation`, `date_fin` | dates-heures |

Suivi du job OCR du microservice (exposé via `GET /scan/{id}` pour l'auteur).

## 5. Index recommandés (pour l'IA-Back)

À créer côté Django/PostgreSQL dès l'implémentation :

1. **VERSION_DOCUMENT** : index composite `(statut, date_depot)` — bannette
   et relances à 48 h.
2. **DOCUMENT** : index composite `(visibilite, statut)` — filtre d'accès
   systématique sur la recherche.
3. **NOTIFICATION** : index composite `(type, lu)` — badges et compteurs.
4. **VERSION_DOCUMENT.hash_sha256** : unicité **par utilisateur** (contrainte
   `UniqueConstraint(id_auteur, hash_sha256)`) pour la détection de doublons.
5. **DOCUMENT** : recherche plein texte sur `titre` et `description`
   (PostgreSQL `SearchVector` ou trigrammes).

## 6. Flux métier pas à pas

### Flux 1 — Inscription → connexion

1. `POST /auth/inscription` → compte ETUDIANT statut EN_ATTENTE, code à
   6 chiffres envoyé (15 min, 5 tentatives).
2. L'étudiant saisit le code → `POST /auth/verification-email` → compte
   ACTIF. Code expiré ? → `POST /auth/renvoi-code` (1/60 s).
3. `POST /auth/connexion` (identifiant = email **ou** matricule) → `access`
   (15 min) + `refresh` (7 j, rotation) + profil.
4. `GET /auth/moi` alimente le front (rôle, promotion, périmètres, compteurs
   de notifications non lues).

### Flux 2 — Dépôt étudiant → publication

1. `POST /documents` (multipart) : contrôles serveur extension / MIME /
   taille (20 Mo) / doublon SHA-256 par utilisateur.
2. Version **v1** statut EN_ATTENTE ; fichier stocké hors base.
3. Notification aux modérateurs du **périmètre**.
4. Sans examen à 48 h : le cron `POST /cron/relance-moderateurs` envoie
   RELANCE_MODERATEUR aux modérateurs concernés.
5. Décision `POST /versions/{id}/decision` VALIDE : publication selon la
   visibilité + notifications **in-app et email** au périmètre cible
   (NOUVEAU_DOCUMENT avec lien de téléchargement).

### Flux 3 — Dépôt enseignant

Même circuit mais publication **immédiate** (statut VALIDE dès le dépôt,
sans validation), tracée au journal avec la mention
**publication directe enseignant**.

### Flux 4 — Rejet 48 h (D6)

1. Décision REJETE + motif → statut REJETE, `date_expiration_rejet`
   = maintenant + 48 h ; notification DEPOT_REJETE (motif + date limite).
2. Pendant la fenêtre, l'auteur peut :
   - déposer une **nouvelle version** (`POST /documents/{id}/versions`) :
     la fenêtre s'annule, la version repasse EN_ATTENTE ;
   - ou **contester** (`POST /moderation/requetes`, type
     CONTESTATION_REJET) : l'admin décide ; VALIDE → document remis en
     circuit (EN_ATTENTE) et fenêtre annulée ; REJETE → notification.
3. À l'expiration **sans action** : suppression automatique par le cron
   `POST /cron/purge-rejets` (fichiers inclus).
4. Au **3e rejet consécutif** : le redépôt est fermé (409 sur nouvelle
   version), suppression à l'expiration + avertissement possible.

### Flux 5 — Scan OCR (D12)

1. Le front capture 1..5 photos → `POST /scan` (multipart `images`).
2. Le back assemble le PDF (origine SCAN) — point ouvert P3 —, crée le
   document EN_ATTENTE (enseignant : VALIDE) et lance le job OCR.
3. Le microservice PaddleOCR traite asynchronement.
4. `GET /scan/{id}` (auteur) : statut puis texte extrait + suggestions
   d'indexation (titre, type détecté).
5. L'auteur complète l'indexation via `PATCH /documents/{id}`.

### Flux 6 — Accès aux fichiers (matrice rôle × visibilité)

| Rôle | Accès |
|---|---|
| ADMINISTRATEUR | tout |
| MODERATEUR | tout dans son périmètre |
| ENSEIGNANT | tout sauf RESTREINT hors cible |
| ETUDIANT | PUBLIC + sa promotion (PROMOTION) + sa filière (FILIERE) + son département (DEPARTEMENT) |
| RESTREINT | uniquement les destinataires nommément autorisés |

Téléchargement **toujours** après contrôle + URL signée **5 min** + tracé au
journal. Jamais d'URL publique permanente (D4).

### Flux 7 — Commentaires

1. `POST /documents/{id}/commentaires` → statut EN_ATTENTE.
2. Modération par le modérateur du périmètre
   (`POST /commentaires/{id}/decision`).
3. VALIDE → visible dans `GET /documents/{id}/commentaires` ;
   REJETE → masqué + notification à l'auteur (avec motif).

### Flux 8 — Avertissements et suspension

1. Avertissement créé par un modérateur (`POST /moderation/avertissements`).
2. Compteur incrémenté, notification à l'étudiant.
3. **3e avertissement** → suspension automatique du compte + notification
   COMPTE_SUSPENDU + action tracée au journal.
4. Réactivation uniquement par l'admin (`PATCH /utilisateurs/{id}`,
   `statut_compte: ACTIF`).

## 7. Collection Bruno

La collection `bruno/docuware/` est **versionnée dans le dépôt** et couvre
les 58 endpoints, organisée en 11 dossiers :

```
01-auth  02-utilisateurs  03-structure  04-documents  05-validation
06-scan  07-notifications 08-annonces   09-moderation 10-journal  11-ops
```

- Deux **environnements** : `Dev` (`http://localhost:8000/api/v1`) et
  `Prod` (URL Vercel).
- Variables (`access`, `refresh`, `cron_secret`) : vides dans les
  environnements versionnés, **renseignées à l'exécution** — jamais de jeton
  réel dans les fichiers `.bru`.
- `POST /auth/connexion` et `POST /auth/rafraichissement` embarquent un
  **script post-réponse** qui capture `access` et `refresh` dans
  l'environnement actif :

```
script:post-response {
  const donnees = res.body.donnees || {};
  if (donnees.access) { bru.setEnvVar('access', donnees.access); }
  if (donnees.refresh) { bru.setEnvVar('refresh', donnees.refresh); }
}
```

- Les requêtes protégées utilisent l'en-tête
  `Authorization: Bearer {{access}}`.
- Usage : ouvrir Bruno → importer la collection (`bruno/docuware/`) → choisir
  l'environnement Dev → exécuter « Connexion » → les tokens sont capturés →
  dérouler les autres requêtes.

## 8. Points ouverts et questions au maître d'ouvrage

Aucun de ces points ne bloque l'implémentation v1.0.0 ; chaque point est
modélisé comme **configuration** avec un défaut proposé (deux options, un
défaut — protocole d'architecture). Détails : [`../DECISIONS.md`](../DECISIONS.md).

| N° | Question | Option A | Option B | Défaut proposé |
|---|---|---|---|---|
| P1 | Domaines email institutionnels exacts | `@univ-douala.cm` + domaines ENSPD associés | liste stricte fournie par l'école | A — variable `ALLOWED_EMAIL_DOMAINS` |
| P2 | Extensions autorisées définitives | pdf, docx, doc, pptx, xlsx, txt, png, jpg, jpeg | liste étendue (zip, odt, odp…) | A — table EXTENSION + `/referentiels` |
| P3 | Assemblage PDF du scan : front ou back ? | Front (formule D12) | Back (spécification normative des endpoints) | **B** — le contrat suit la liste normative (`POST /scan` reçoit 1..5 images, le back assemble) |
| P4 | 8 types de documents de référence | Proposition dans §4.4 | liste imposée par l'école | A — préchargement modifiable |

## 9. Processus d'évolution du contrat

1. **SemVer** : MAJOR = rupture (suppression de route/champ, changement de
   format) ; MINOR = ajout rétrocompatible ; PATCH = correction de texte ou
   d'exemple.
2. Toute évolution : branche `docs/*` → pull request vers `develop` →
   modification **simultanée** de `openapi.yaml` et `CONTRAT_API.md` →
   entrée dans `CHANGELOG.md`.
3. Aucun endpoint supplémentaire sans validation du maître d'ouvrage ; toute
   question d'architecture est posée avec **deux options et un défaut
   proposé**.
4. L'IA-Back doit faire coïncider sa sortie **drf-spectacular** avec
   `openapi.yaml` (diff de conformité recommandé en CI).
5. L'IA-Front code ses clients Axios / TanStack Query **d'après** ce contrat
   (types snake_case API, adaptateur camelCase optionnel — §2.10).
