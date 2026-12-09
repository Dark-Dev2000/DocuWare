# SECURITY — Menaces et protections DocuWare

Chaque exigence du maître d'ouvrage (section « Rappels de sécurité ») est
mappée à son implémentation dans le code et à ses tests. Les tests cités sont
exécutés par `pytest` (146 tests).

## 1. Rôles et élévation de privilèges

| Menace | Protection | Tests |
|---|---|---|
| Choisir un rôle admin/modérateur à l'inscription | Le rôle est **déduit du format du matricule** (D19) côté serveur (`apps/users/services.py::deduire_role_matricule`) ; aucun champ `role` n'existe dans le payload d'inscription ; MODERATEUR/ADMINISTRATEUR attribués **uniquement** par l'admin (`PATCH /utilisateurs/{id}` ou désignation de périmètre). | `test_auth.py::test_inscription_etudiant_role_deduit`, `test_utilisateurs.py::test_patch_role_par_etudiant_impossible` |
| Escalade via PATCH utilisateur | Vue réservée `EstAdmin` ; garde « dernier administrateur » (409) ; réactivation → compteur d'avertissements remis à 0 (C4). | `test_utilisateurs.py::test_dernier_admin_protecte`, `test_moderation.py::test_reactivation_admin_remise_a_zero` |
| Attributions de périmètres | `POST /moderation/perimetres` réservé admin ; cible vérifiée (TRONC_COMMUN exige une filière TC1/TC2 — A7). | `test_moderation.py::TestPerimetres` |
| Confiance dans un champ du payload pour les droits | Toutes les autorisations sont recalculées côté serveur à chaque requête (`apps/core/permissions.py` + services). | matrice RB6 complète (`test_acces_fichiers.py`) |

## 2. Authentification et jetons

| Menace | Protection | Tests |
|---|---|---|
| Vol de jeton long-vécu | access **15 min** ; refresh 7 j **avec rotation** : chaque rafraîchissement émet un nouveau refresh et blackliste l'ancien (SimpleJWT + `token_blacklist`). | `test_auth.py::TestJetons::test_rotation_refresh` |
| Déconnexion | `POST /auth/deconnexion` blackliste le refresh transmis (vérifie l'appartenance au compte). | `test_auth.py::test_deconnexion_blackliste` |
| Compte suspendu toujours actif (C4) | Le statut du compte est contrôlé **à chaque requête** (permission par défaut `EstAuthentifie`) → 403 COMPTE_SUSPENDU même avec un access valide ; suspension → **blacklist de tous les refresh** ; réactivation admin remet le compteur à 0. | `test_moderation.py::test_compte_suspended_access_token_refuse`, `test_auth.py::test_compte_suspendu_403` |
| Énumération d'identifiants | `IDENTIFIANTS_INVALIDES` avec **message identique** pour inconnu/mot de passe incorrect (C2) ; oubli de mot de passe **neutre** ; 409 d'inscription **neutre** (C3). | `test_auth.py::test_identifiants_invalides_message_identique`, `test_oubli_reponse_neutre`, `test_doublon_neutre_409` |
| Compte non vérifié | Statut EN_ATTENTE → connexion refusée `EMAIL_NON_VERIFIE` jusqu'à vérification (RB1). | `test_auth.py::test_email_non_verifie_403` |
| Codes de vérification | 6 chiffres, expiration **15 min**, **5 tentatives max**, renvoi throttlé 1/60 s, anciens codes invalidés. | `test_auth.py::TestVerificationEmail` |
| Session compromises | Réinitialisation de mot de passe → **blacklist de tous les refresh tokens** ; lien signé (TimestampSigner) valable **1 h**. | `test_auth.py::TestMotDePasse` |

## 3. Mots de passe et brute force

| Menace | Protection | Tests |
|---|---|---|
| Mots de passe faibles | Politique contrat §2.11 : **8 caractères min** (72 max), majuscule + minuscule + chiffre + spécial (`apps/users/validateurs.py::ValidatorComplexe`) ; similarité avec les attributs et mots de passe courants exclus (validateurs Django). | `test_auth.py::test_mot_de_passe_faible_refuse` |
| Brute force connexion | DRF throttling : connexion **5/min/IP**, inscription **3/min/IP**, renvoi de code **1/60 s**, vérification email **5/min**, oubli/réinitialisation **3/min** → `429 QUOTA_ATTEINT` ; échecs de connexion **journalisés** (CONNEXION_ECHEC). | `test_utilisateurs.py::TestThrottling` |
| Hachage | PBKDF2 (Django, par défaut) — jamais de stockage en clair. | implicite via `check_password` |

## 4. Uploads malveillants (RB3/B2)

| Menace | Protection | Tests |
|---|---|---|
| Fichier trop gros | Plateau serveur **18 Mo** (413 FICHIER_TROP_GRAND) — marge sous la limite Vercel. | `test_documents.py::test_fichier_trop_grand_413` |
| Extension/MIME mensongers | Extension **et** MIME vérifiés contre `REGLE_TYPE_EXTENSION` (415 EXTENSION_REFUSEE). | `test_mime_incoherent_refuse`, `test_extension_non_autorisee_pour_le_type` |
| Faux PDF / image corrompue | **Signature réelle** : préfixe `%PDF-`, `Pillow.verify()` pour les images, magie ZIP (docx/pptx/xlsx) et OLE (doc), décodage UTF-8 (txt). | `test_documents.py::test_faux_pdf_refuse_415` |
| Double extension (.pdf.exe) | Refusée + liste d'extensions dangereuses (exe, js, php…) dans le nom. | `test_documents.py::test_double_extension_refusee` |
| Fichier vide | Refusé (400). | `test_documents.py::test_fichier_vide_refuse` |
| Doublons | SHA-256 calculé serveur, unicité **par auteur** → `409 CONFLIT / DOUBLON_FICHIER` + contrainte SQL `UNIQUE(id_auteur, hash_sha256)`. | `test_documents.py::test_doublon_sha256_conflit` |
| Exécution de contenu | Aucune exécution : fichiers stockés hors base, servis uniquement par URL signées ; jamais `eval`/shell sur les uploads. | — |
| Nom de fichier original | Jamais conservé : clé de stockage générée (`versions/{id}/{uuid}.{ext}`). | vérifié par les tests d'accès |
| Fichier privé accessible sans droits | RB6 avant chaque téléchargement/apercu ; jeton signé de la route dev /media-prive/ (403 invalide) ; en prod : URL présignée 5 min sur bucket **privé**. | `test_acces_fichiers.py::TestTelechargement` |

## 5. Injection SQL, XSS, CSRF

| Menace | Protection |
|---|---|
| Injection SQL | **ORM exclusivement** ; aucune requête SQL brute avec concaténation dans le projet ; paramètres échappés par Django/psycopg. |
| XSS | Échappement Django par défaut ; l'API ne rend **aucun HTML** du contenu utilisateur (JSONRenderer seul) ; `Content-Type: application/json` strict. |
| CSRF | API JWT par en-tête **sans cookies d'authentification** ; CSRF reste **actif** pour l'admin Django (middleware CsrfViewMiddleware conservé) ; `CSRF_TRUSTED_ORIGINS` configurable. |
| Clickjacking | `X-Frame-Options: DENY` (prod) ; `SECURE_CONTENT_TYPE_NOSNIFF`. |
| CORS | Liste blanche **exacte** (`CORS_ALLOWED_ORIGINS`), méthodes GET/POST/PATCH/DELETE/OPTIONS, en-têtes Authorization/Content-Type ; `Content-Disposition` exposé pour la lecture inline des URL signées ; **sans** `allow_credentials`. |

## 6. Accès aux données (RB6) et traçabilité (RB14)

- La **matrice rôle × visibilité** est implémentée une seule fois
  (`apps/documents/services.py::verifier_acces_document`) et appliquée :
  à la lecture, à la modification/suppression, au dépôt de version, aux
  commentaires et **avant chaque téléchargement/apercu** ; le **filtre
  d'accès est appliqué avant la pagination** (RB7).
- RESTREINT : uniquement les destinataires nommés (DOCUMENT_ACCES — A2),
  l'auteur et l'admin.
- Le **journal d'activité** enregistre dépôts, décisions, publications,
  téléchargements, aperçus, suppressions, purges, avertissements, suspensions,
  désignations, connexions (réussies/échouées), décisions de requêtes ;
  écriture via le service central `journaliser()` ; **aucune suppression
  par l'API** (`GET /journal` réservé admin).
- Tests : `test_acces_fichiers.py` (matrice complète, y compris EN_ATTENTE
  invisible aux autres étudiants), `test_utilisateurs.py::test_journal_*`.

## 7. Endpoints d'exploitation

| Route | Protection |
|---|---|
| `GET /cron/purge-rejets`, `GET /cron/relance-moderateurs` | `Authorization: Bearer <CRON_SECRET>` — **comparaison en temps constant** (`secrets.compare_digest`, B1) ; 401 AUTHENTIFICATION_REQUISE sinon. |
| `GET /api/v2/ia/assistant`, `POST /api/v2/telegram/webhook` | Répondent **501 NOT_IMPLEMENTED** — aucune implémentation MVP (D1/D14). |
| `/api/schema/`, `/api/docs/` | Accès **authentifié** (SERVE_PERMISSIONS). |
| `/admin/` | Protégé par is_staff (rôle ADMINISTRATEUR) + CSRF + session. |

Tests : `test_utilisateurs.py::TestOps`, `test_cron_securite.py::TestProtectionCron`.

## 8. Configuration de production (§8)

- `DEBUG=False` ; `SECRET_KEY`, `DATABASE_URL`, `CRON_SECRET`, clés R2/SMTP
  **uniquement en variables d'environnement** (jamais dans le dépôt ;
  `.env` exclu de Git ; le démarrage échoue sans `SECRET_KEY`/`DATABASE_URL`
  en prod).
- `SECURE_SSL_REDIRECT`, HSTS 1 an (includeSubDomains + preload),
  `SECURE_PROXY_SSL_HEADER`, cookies sécurisés, `X-Frame-Options: DENY`,
  `X-Content-Type-Options` (nosniff), `Referrer-Policy` (header configurable).
- `ALLOWED_HOSTS` liste explicite ; `sslmode=require` imposé sur la connexion
  Neon (`ssl_require=True`).
- Erreurs **sans détail technique** en production (enveloppe générique
  `ERREUR_SERVEUR`) ; traceback uniquement dans les logs plateforme.
- Secrets cron/OCR jamais dans le code ; `.env.example` fourni **sans valeurs
  réelles**.

## 9. Comptes de démonstration

Les comptes créés par `seed_demo --avec-comptes` (mot de passe
`DocuWare2026!`) sont destinés **exclusivement** à l'environnement local :
ne jamais les créer sur l'environnement de production (le seed n'est pas
exécuté au déploiement), et changer tous les mots de passe réels avant la
mise en service.
