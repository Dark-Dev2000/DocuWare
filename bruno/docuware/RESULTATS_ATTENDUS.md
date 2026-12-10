# Résultats attendus — test de chaque endpoint (collection Bruno)

Complément de [GUIDE_TESTS.md](GUIDE_TESTS.md) : pour chacune des 56 requêtes de
`bruno/docuware/`, le résultat attendu, le rôle nécessaire, les pièges et les
erreurs **utiles à tester**. Sources : `CONTRAT_API.md` (§2.3/§2.4, §3.x) et
comportements vérifiés en direct sur le serveur local.

---

## Rappels universels

- **Enveloppe de succès** : `{ "succes": true, "donnees": …, "meta": … }`
- **Enveloppe d'erreur** : `{ "succes": false, "code": …, "sous_code"?, "message", "erreurs": {} }`
- **Codes** : `VALIDATION_ERREUR` 400 · `AUTHENTIFICATION_REQUISE`/`IDENTIFIANTS_INVALIDES` 401 ·
  `EMAIL_NON_VERIFIE`/`PERMISSION_REFUSEE`/`COMPTE_SUSPENDU` 403 · `INTROUVABLE` 404 ·
  `CONFLIT` 409 · `FICHIER_TROP_GRAND` 413 · `EXTENSION_REFUSEE` 415 · `QUOTA_ATTEINT` 429 (throttling) ·
  `NOT_IMPLEMENTED` 501.
- **Sous-codes** (C1) : `CODE_INVALIDE`, `CODE_EXPIRE`, `CODE_TENTATIVES_EPUISEES`, `MATRICULE_NON_RECONNU`,
  `DOUBLON_FICHIER`, `VERSION_DEJA_TRAITEE`, `DELAI_DEPASSE`, `REDEPOT_FERME`, `EMAIL_OU_MATRICULE_PRIS`.
- **Pagination** : `meta.pagination {page, pages, total, taille_page}` (défaut 20, max 100).
  Non paginées : référentiels, `/auth/moi`, `/scan/{id}`, `/sante`.
- **Auth** : exécuter d'abord « 04 - Connexion » (jetons capturés) ; 401 = relancer
  Connexion ou Rafraîchissement (access = 15 min) ; 403 = mauvais rôle ou compte suspendu.
- **Créations** : `201` ; actions/lectures : `200`.

---

## 01-auth (10 requêtes) — aucun jeton requis, sauf « moi » et changement

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | POST `/auth/inscription` | **201** succes:true + message neutre | Compte EN_ATTENTE ; **code à 6 chiffres dans la console Django** (valable 15 min, 5 essais). Throttling **3/min**. Erreurs utiles : matricule hors règle D19 → 400 `MATRICULE_NON_RECONNU` ; email hors `univ-douala.cm` → 400 ; email/matricule déjà pris (ex. `24G00333`) → **409 `EMAIL_OU_MATRICULE_PRIS`** (message neutre, C3). |
| 2 | POST `/auth/verification-email` | **200** → compte ACTIF | Erreurs utiles : code faux → `CODE_INVALIDE` ; après 15 min → `CODE_EXPIRE` ; après 5 essais → `CODE_TENTATIVES_EPUISEES`. |
| 3 | POST `/auth/renvoi-code` | **200** nouveau code (console) | Deuxième appel à moins de 60 s → **429** (1/min). |
| 4 | POST `/auth/connexion` | **200** `access`+`refresh` **capturés automatiquement** + profil | Testez `24G00333` / `DocuWare2026!`. Erreurs utiles : mauvais mot de passe → **401** (même message pour identifiant inconnu — C2) ; compte EN_ATTENTE → 403 `EMAIL_NON_VERIFIE` ; suspendu → 403 `COMPTE_SUSPENDU` ; 6ᵉ appel → 429 (5/min). |
| 5 | POST `/auth/rafraichissement` | **200** NOUVEAU couple (rotation, recapté) | Relancer l'ancien refresh ensuite → **401** (rotation). |
| 6 | POST `/auth/deconnexion` | **200** refresh blacklisté | Retester la connexion au compte : OK ; le refresh black-listé : 401. |
| 7 | GET `/auth/moi` | **200** profil complet | Rôle, promotion/filière/département, **périmètres si modérateur**, compteurs de non lus. Non paginé. |
| 8 | POST `/auth/mot-de-passe/oubli` | **TOUJOURS 200** (neutre) | Jamais de 404 même pour un email inconnu (pas d'énumération) ; lien signé 1 h imprimé en console. |
| 9 | POST `/auth/mot-de-passe/reinitialisation` | **200** | Toutes les sessions du compte sont invalidées (jetons refusés ensuite). |
| 10 | PATCH `/auth/mot-de-passe` | **200** connecté | Ancien mot de passe vérifié ; après changement, mettre à jour « Connexion ». |

## 02-utilisateurs (5 requêtes) — **ADMIN** (sinon 403)

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/utilisateurs?page=1&taille_page=20` | **200** paginé | Filtres `role`, `statut_compte`, `q`. Remplacer l'URL : aucun id « 12 » magique. |
| 2 | GET `/utilisateurs/{id}` | **200** | Détail + avertissements + documents publiés. Id inexistant → **404 `INTROUVABLE`**. |
| 3 | PATCH `/utilisateurs/{id}` | **200** | Changer le rôle, suspendre (ses jetons → 403 immédiatement, C4), réactiver (**compteur d'avertissements remis à 0**). |
| 4 | DELETE `/utilisateurs/{id}` | **200** | Anonymisation sur les documents valides, suppression des dépôts EN_ATTENTE, tracé au journal. Destructif : tester sur un compte jetable. |
| 5 | GET `/utilisateurs/{id}/avertissements` | **200** paginé | Historique complet. |

## 03-structure (5 requêtes) — public sauf `/modules`

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/departements` | **200** public (sans jeton) | GI-SI, GIT, GMSI, QHSEI, TC + compteurs de documents (vérifié en direct). |
| 2 | GET `/filieres?id_departement=1` | **200** public | `type_cursus` inclus (TC1/TC2/INGENIEUR). |
| 3 | GET `/promotions?id_filiere=3` | **200** public | Alimente l'inscription : **noter un vrai `id`** (vérifié : id 1 en local). |
| 4 | GET `/modules?id_filiere=3` | **200** **authentifié** | Sans jeton → **401** (différence volontaire avec les 3 précédents). |
| 5 | GET `/referentiels` | **200** | Types, extensions, règles type/extension, années — non paginé. |

## 04-documents (13 requêtes)

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/documents?q=…&page=…` | **200** paginé | Visibilité filtrée **par le serveur** (PROMOTION/DEPARTEMENT/PUBLIC) ; `auteur=moi` = ses documents ; filtre `statut` réservé modérateurs/admin. `tri` non autorisé → 400. |
| 2 | POST `/documents` (multipart) | **201** | Version v1 **EN_ATTENTE** (et **VALIDE immédiatement si l'auteur est enseignant**). Fichiers fournis dans `fichiers/`. Erreurs utiles : fichier > 18 Mo → **413** ; `.txt` renommé ou extension hors règle → **415 `EXTENSION_REFUSEE`** ; même fichier re-déposé par le même utilisateur → **409 `DOUBLON_FICHIER`** (SHA-256) ; type/extension incompatibles → 400. |
| 3 | GET `/documents/{id}` | **200** | Métadonnées + version courante + historique des statuts. Hors visibilité → **403** ; id inexistant → 404. |
| 4 | PATCH `/documents/{id}` | **200** | Auteur sur document EN_ATTENTE, ou admin. Sur document VALIDE → refusé : changer le fichier exige une **nouvelle version**. |
| 5 | DELETE `/documents/{id}` | **200** **ADMIN** | Suppression définitive, fichiers inclus, tracée. Non-admin → 403. |
| 6 | GET `/documents/{id}/versions` | **200** | Historique des versions. |
| 7 | POST `/documents/{id}/versions` | **201** | Auteur uniquement ; repasse EN_ATTENTE et **annule la fenêtre de rejet de 48 h**. Erreurs utiles : fenêtre expirée sans contestation → **409 `REDEPOT_FERME`** ; après 3 rejets consécutifs → 409. |
| 8 | GET `/versions/{id}` | **200** | Hash SHA-256, taille, statut. |
| 9 | GET `/versions/{id}/telechargement` | **200 JSON** `{url, expire_le}` | ⚠️ La réponse est une **URL signée de 5 min** (B3), pas le binaire — l'ouvrir ensuite dans un navigateur. Émission tracée au journal. Lien expiré → erreur, relancer. |
| 10 | GET `/versions/{id}/apercu` | **200 JSON** idem | Disposition `inline` pour la visionneuse ; même contrôle d'accès. |
| 11 | GET `/documents/{id}/commentaires` | **200** | Commentaires **VALIDES** uniquement, paginés. |
| 12 | POST `/documents/{id}/commentaires` | **201** | Crée un commentaire **EN_ATTENTE de modération** (invisible jusqu'à décision). |
| 13 | POST `/documents/{id}/archivage` | **200** | Modérateur du périmètre / admin → ARCHIVE : consultable mais sort des résultats courants. |

## 05-validation (2 requêtes) — **MODERATEUR** (périmètre) ou admin

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/validation/bannette?statut=EN_ATTENTE` | **200** | Versions **du périmètre du modérateur** uniquement (depart GIT + TC1 pour `moderateur.demo`). Onglets EN_ATTENTE/VALIDE/REJETE. **Noter l'id de version** pour la décision. |
| 2 | POST `/versions/{id}/decision` | **200** | `VALIDE` → publication selon visibilité + notifications `NOUVEAU_DOCUMENT` aux périmètres concernés. `REJETE` → fenêtre 48 h + notification `DEPOT_REJETE` à l'auteur. Erreurs utiles : décision déjà rendue → **409 `VERSION_DEJA_TRAITEE`** ; version hors périmètre → 403. Piège : un dépôt d'enseignant est déjà VALIDE → pas dans la bannette EN_ATTENTE. |

## 06-scan (2 requêtes)

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | POST `/scan` (multipart `images`) | **201** document + id du job | 1 à 20 images (une par page), ≤ 18 Mo au total ; le back assemble le PDF. **Sans `OCR_SERVICE_URL`, le job passe en ECHEC — normal**, le document existe quand même (métadonnées partielles, A5/B4). |
| 2 | GET `/scan/{id}` | **200** | **Auteur uniquement** (403 sinon). Statut EN_COURS/TERMINE/ECHEC + texte extrait + suggestions d'indexation. Non paginé. |

## 07-notifications (3 requêtes)

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/notifications?lu=false` | **200** paginé | Déclencheurs : `NOUVEAU_DOCUMENT`, `DEPOT_REJETE`, `AVERTISSEMENT`, `ANNONCE`, `CONTESTATION`, `COMPTE_SUSPENDU`, `RELANCE_MODERATEUR`. Faire agir un autre compte pour en générer. |
| 2 | POST `/notifications/{id}/lecture` | **200** | **Destinataire uniquement** (403 sur la notification d'un autre). |
| 3 | POST `/notifications/lecture-totale` | **200** | Compteur de non lus de `/auth/moi` retombe à 0. |

## 08-annonces (3 requêtes)

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/annonces` | **200** | Ciblées sur l'utilisateur + publiques, plus récentes d'abord. |
| 2 | POST `/annonces` | **201** | Modérateur / enseignant / admin. Modérateur : cibles **dans son périmètre** (hors périmètre → 403) ; cible `PUBLIC` réservée admin (P5). Groupe cible notifié (in-app + email). |
| 3 | DELETE `/annonces/{id}` | **200** | Admin : toutes ; auteur : les siennes ; autre → 403. |

## 09-moderation (9 requêtes)

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | POST `/moderation/avertissements` | **201** | Au **3ᵉ avertissement : suspension automatique** + notification `COMPTE_SUSPENDU` + action au journal (D5). À tester sur un compte jetable (ex. `24G00444` créé à l'inscription), puis réactivation par l'admin (02-utilisateurs/03). |
| 2 | GET `/moderation/commentaires` | **200** | Commentaires EN_ATTENTE **du périmètre**. Nécessite le commentaire créé en 04/12. |
| 3 | POST `/commentaires/{id}/decision` | **200** | VALIDE → visible ; REJETE → masqué + notification à l'auteur avec motif. Déjà traité → 409 `VERSION_DEJA_TRAITEE`. |
| 4 | GET `/moderation/requetes?statut=EN_ATTENTE` | **200** **ADMIN** | Requêtes de modérateurs + contestations. |
| 5 | POST `/moderation/requetes` | **201** | Modérateur : `SUPPRESSION_DOCUMENT`/`SUPPRESSION_COMMENTAIRE`. Auteur d'un document rejeté : `CONTESTATION_REJET` — **dans la fenêtre de 48 h**, sinon **409 `DELAI_DEPASSE`** (erreur utile). |
| 6 | PATCH `/moderation/requetes/{id}` | **200** **ADMIN** | VALIDE sur contestation → document remis EN_ATTENTE, fenêtre annulée, émetteur notifié. |
| 7 | GET `/moderation/perimetres` | **200** **ADMIN** | Périmètres par modérateur. |
| 8 | POST `/moderation/perimetres` | **201** **ADMIN** | Le rôle MODERATEUR est attribué automatiquement si nécessaire. |
| 9 | DELETE `/moderation/perimetres/{id}` | **200** **ADMIN** | Le retrait du **dernier** périmètre ne retire PAS le rôle (comportement voulu). |

## 10-journal (1 requête) — **ADMIN**

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/journal?action=…&page=1` | **200** paginé | Filtres `action`, `id_utilisateur`, `date_debut`, `date_fin`. Actions visibles : connexions, décisions, avertissements, téléchargements, suppressions… Non-admin → 403. |

## 11-ops (5 requêtes)

| # | Requête | Attendu | Détails et pièges |
|---|---|---|---|
| 1 | GET `/sante` | **200** public | `api/base_de_donnees/stockage` = `ok` + `version_api` (vérifié en direct). |
| 2 | GET `/cron/purge-rejets` | **200** avec `Bearer {{cron_secret}}` | Supprime les REJETE expirés (48 h) — en base fraîche : `documents_supprimes: 0` (vérifié). **Sans secret → refusé** (vérifié). Secret = `CRON_SECRET` du `.env`. |
| 3 | GET `/cron/relance-moderateurs` | **200** avec Bearer | Notification `RELANCE_MODERATEUR` pour les dépôts EN_ATTENTE > 48 h ; idempotent (relances espacées). |
| 4 | GET `/api/v2/ia/assistant` | **501 `NOT_IMPLEMENTED`** toujours | Réservé v2 (D14) — le 501 est le comportement attendu, pas une panne. |
| 5 | POST `/api/v2/telegram/webhook` | **501 `NOT_IMPLEMENTED`** toujours | Idem. |

---

## IDs d'exemple à remplacer (ils ne correspondent PAS à votre base)

| Requête | Valeur d'exemple | Comment obtenir la vraie valeur |
|---|---|---|
| 02-utilisateurs | `/utilisateurs/12` | Id affiché par « Liste des utilisateurs » (admin) |
| 04-documents | `/documents/91`, `/versions/102` | Id renvoyé par le **dépôt** (`donnees.id`) et par la bannette |
| 06-scan | `/scan/41` | Id du job renvoyé par POST `/scan` |
| 07-notifications | `/notifications/214/lecture` | Id affiché par « Mes notifications » |
| 09-moderation | `/commentaires/35`, `/requetes/22`, `/perimetres/5` | Réponses des requêtes file/requêtes/périmètres |
| 08-annonces | `/annonces/9` | Id renvoyé par « Publier une annonce » |
| 04/02 dépôt | `id_type: 1`, `id_promotion: 7`, `id_module: 15` | `GET /referentiels`, `GET /promotions?id_filiere=…`, `GET /modules?id_filiere=…` (enseignant : module **BD3**) |

## Scénario d'erreurs recommandé (15 minutes, après le parcours nominal)

1. Connexion ×6 → la 6ᵉ renvoie **429** (5/min).
2. Inscription avec `24G00333` → **409** (matricule déjà seedé).
3. `.txt` renommé `.pdf` déposé → **415** (signature réelle exigée).
4. Même PDF déposé 2 fois par le même compte → **409 DOUBLON_FICHIER**.
5. GET `/utilisateurs` avec le compte enseignant → **403** (admin requis).
6. GET d'un document hors visibilité → **403** ; id inexistant → **404**.
7. Rejeter une version puis redéposer **après** 48 h (ou modifier `date_expiration_rejet` en base) → **409 REDEPOT_FERME** ; contestation hors délai → **409 DELAI_DEPASSE**.
8. Décision rendue 2 fois → **409 VERSION_DEJA_TRAITEE**.
9. 3 avertissements au même utilisateur → connexion de ce compte → **403 COMPTE_SUSPENDU**.
10. `/api/v2/*` → **501** (attendu).

## Vérifié en direct (09/12/2026, serveur local + .env pré-rempli)

`/sante` 200 (api/base/stockage ok) · `/departements` (GI-SI, GIT, GMSI, QHSEI, TC) ·
`/promotions` (id réel 1) · `POST /auth/inscription` 201 + code 169373 dans la console ·
`POST /auth/connexion` → access+refresh émis · `/cron/purge-rejets` accepté avec le secret,
refusé sans.
