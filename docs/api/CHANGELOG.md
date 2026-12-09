# CHANGELOG — Contrat API DocuWare

Toutes les évolutions du contrat API sont consignées ici.
Le versionnage suit le **SemVer** (MAJOR.MINOR.PATCH) : MAJOR = changement
incompatible, MINOR = ajout rétrocompatible, PATCH = correction de contenu.

## [1.2.0] — 2026-12-09

Solder des cinq points d'architecture restants (P1, P2, P4, P5, P6) avec
les défauts proposés (option A), **validés par le maître d'ouvrage**. Le
contrat est **gelé** pour le démarrage des missions IA-Back et IA-Front.

### Ajouté

- **ENSEIGNANT_MODULE (P5 tranché — §4.18)** : table interne associant
  chaque enseignant aux modules où il enseigne (aucun endpoint — gestion
  Django admin en MVP) ; le périmètre d'annonces d'un enseignant est dérivé
  automatiquement des promotions/filières de ses modules. Composant
  `EnseignantModuleModeleInterne` ajouté à openapi.yaml ; index d'unicité
  `(id_enseignant, id_module)` documenté en §5.

### Modifié

- **P1 tranché** : domaines email institutionnels par défaut
  `@univ-douala.cm` + domaines ENSPD associés (variable
  `ALLOWED_EMAIL_DOMAINS`).
- **P2 tranché** : extensions par défaut pdf, docx, doc, pptx, xlsx, txt,
  png, jpg, jpeg (table EXTENSION, modifiable par l'admin).
- **P4 tranché** : les 8 types de référence préchargés (modifiables par
  l'admin sans changement de contrat).
- **P6 tranché** : formats de matricules par défaut (étudiant
  `^\d{2}[A-Z]\d{5}$`, enseignant numérique `^\d{6,9}$`) via
  `MATRICULE_REGLES` ; l'école peut affiner les formats sans changement de
  forme du contrat.
- Libellés « point ouvert » remplacés par le statut tranché dans §2.11,
  §3, §4.4, §4.5 et §8 du contrat ; §8 renommé « Points d'architecture —
  tous soldés » ; modèle relationnel porté de 21 à **22 entités**.

## [1.1.0] — 2026-12-09

Application des corrections de revue du maître d'ouvrage (A1-A7
fonctionnel, B1-B4 hébergement Vercel, C1-C4 erreurs/authentification,
D1-D7 incohérences) et de **trois nouvelles exigences du maître
d'ouvrage** : rôle déduit du matricule, scan multipage, exigences front
(responsive / Android / page d'accueil animée — hors périmètre API,
consignées dans `frontend/README.md`). Le contrat n'étant pas encore
implémenté, les ajustements de forme des endpoints existants sont traités
en MINOR conformément à la demande du maître d'ouvrage.

### Ajouté

- **Rôle déduit du matricule (D19 — exigence maître d'ouvrage)** : le
  format du matricule détermine le rôle à l'inscription (étudiant
  `^\d{2}[A-Z]\d{5}$`, ex. `24G00333` ; enseignant numérique
  MINFOPRA/MINESUP — formats configurables via `MATRICULE_REGLES`, à
  confirmer : point ouvert **P6**) ; 400 avec sous_code
  `MATRICULE_NON_RECONNU` si le format est inconnu ; MODERATEUR et
  ADMINISTRATEUR restent attribués par l'admin. Le rôle est renvoyé dans
  la réponse d'inscription.
- **Promotion à l'inscription (A1)** : champ `id_promotion` obligatoire
  pour un étudiant ; filière et département déduits de la promotion ;
  changement de promotion en cours d'année par l'admin ;
  `GET /departements`, `/filieres`, `/promotions` passent **publics** pour
  alimenter le formulaire.
- **Visibilité RESTREINT opérationnelle (A2)** : champ `destinataires`
  (liste d'id_utilisateur) dans POST/PATCH /documents ; table
  `DOCUMENT_ACCES` (§4.17) + index d'unicité ; aucun nouvel endpoint.
- **Liste « mes dépôts » (A3)** : paramètre `auteur=moi` sur
  `GET /documents` ; combiné à ce paramètre, le filtre `statut` est
  autorisé pour tout utilisateur authentifié (sur ses propres documents).
- **Nouvelle version sur document VALIDE (A4)** : règles écrites — le
  document reste VALIDE, `id_version_courante` inchangé tant que la
  nouvelle version est EN_ATTENTE, bascule à la validation ;
  `nombre_rejets_consecutifs` remis à 0 à chaque validation ; rejet porté
  par `VERSION_DOCUMENT.date_expiration_rejet` (nouveau champ), purge de
  la version uniquement.
- **Indexation post-OCR (A5)** : l'auteur peut modifier les métadonnées
  d'un document d'origine SCAN aux statuts EN_ATTENTE **ou** VALIDE
  (visibilité restrictive uniquement, journalisée) ; suggestions
  `titre_suggere` / `type_suggere` confirmées dans SCAN_JOB (§4.16).
- **Sous-codes d'erreur (C1)** : champ `sous_code` dans l'enveloppe
  d'échec — `CODE_INVALIDE`, `CODE_EXPIRE`, `CODE_TENTATIVES_EPUISEES`,
  `MATRICULE_NON_RECONNU` (VALIDATION_ERREUR) ; `DOUBLON_FICHIER`,
  `VERSION_DEJA_TRAITEE`, `DELAI_DEPASSE`, `REDEPOT_FERME`,
  `EMAIL_OU_MATRICULE_PRIS` (CONFLIT).
- **Codes de connexion (C2)** : `IDENTIFIANTS_INVALIDES` (401, message
  identique pour identifiant inconnu et mauvais mot de passe) et
  `EMAIL_NON_VERIFIE` (403, avec renvoi vers `/auth/renvoi-code`).
- **Throttling complémentaires (C3)** : `/auth/mot-de-passe/oubli` 3/min,
  `/auth/mot-de-passe/reinitialisation` 3/min, `/auth/verification-email`
  5/min.
- **Suspension et jetons (C4)** : blacklist des refresh tokens et contrôle
  du statut à chaque requête (403 COMPTE_SUSPENDU) ; réactivation =
  compteur d'avertissements remis à zéro (défaut acté).
- **Scan multipage (exigence maître d'ouvrage, P3 tranché)** :
  `POST /scan` accepte **1 à 20 photos (une page par photo)**, total ≤
  18 Mo ; le back assemble le PDF ; `pages_total` dans SCAN_JOB.
- **Job OCR à la demande (B4)** : `GET /scan/{id}` interroge le
  microservice OCR à chaque appel et met à jour SCAN_JOB (pas de callback
  ni de worker) — documenté dans le Flux 5.
- **Pagination et tri normatifs (D7)** : table des listes paginées et des
  valeurs de `tri` autorisées par endpoint (§2.5) ; politique de mot de
  passe, formats de matricule et **configuration CORS** (§2.11).
- **DOCUMENT_ACCES** : index d'unicité `(id_document, id_utilisateur)`.

### Modifié

- **Cron (B1)** : `GET /cron/purge-rejets` et
  `GET /cron/relance-moderateurs` (au lieu de POST), protégés par
  `Authorization: Bearer <CRON_SECRET>` (format Vercel Cron), comparaison
  en temps constant ; relance-moderateurs **idempotent** (date de
  dernière relance mémorisée) ; fréquence de cron du plan Vercel à
  vérifier ; délais métier contrôlés à la requête.
- **Plateau d'upload (B2)** : 20 Mo → **18 Mo** (marge sous la limite
  Vercel de 4,5 Mo par défaut, mode bêta de corps étendu activé — mémoire
  4 Go, runtime Python).
- **Téléchargement / aperçu (B3)** : plus de `302` ni de flux binaire —
  `GET /versions/{id}/telechargement` et `/apercu` renvoient **200**
  `{succes, donnees: {url, expire_le}}` (URL signée 5 min, « stockage
  compatible S3 ») ; le front ouvre l'URL ; journalisation à l'émission ;
  les liens emails/notifications pointent vers la page front
  `/documents/{id}` ; `Content-Disposition` exposé via CORS du stockage.
- **Annonces (A6)** : `type_cible` = `PUBLIC / PROMOTION / FILIERE /
  DEPARTEMENT` (CLASSE retirée), `id_cible` null si PUBLIC ; périmètre
  d'un enseignant : promotions/filières où il enseigne (point ouvert
  **P5**).
- **Périmètres (A7)** : TRONC_COMMUN défini (cible = filière
  type_cursus TC1/TC2) ; règle de rattachement document → périmètre
  écrite (FILIERE = filière de la promotion, DEPARTEMENT = id_departement).
- **Routes réservées v2 (D1)** : `/api/v1/v2/ia/assistant` →
  **`/api/v2/ia/assistant`** et `/api/v1/v2/telegram/webhook` →
  **`/api/v2/telegram/webhook`** (cohérence avec le versionnage §2.1).
- **Heure dans les messages (D2)** : exemple corrigé « 11/12/2026 à
  17:40 » ; règle ajoutée : les textes générés côté serveur sont formatés
  en heure de Douala.
- **Nommage des paramètres (D3)** : harmonisation vers `id_departement`,
  `id_filiere`, `id_type`, `id_promotion`, `id_module` (GET /documents,
  /filieres, /promotions, /modules), comme dans les corps de requête.
- **3e avertissement (D5)** : aligné sur le **journal** (aucun type de
  requête SUSPENSION) — Flux 8 et §3.9.
- **Enveloppe (D6)** : exceptions documentées (erreurs plateforme,
  preflight CORS) ; obligation d'un exception handler DRF global et d'un
  hook drf-spectacular pour le diff de conformité.
- **Décompte des entités (D7)** : 17 → **21** (tables §4.3 séparées +
  DOCUMENT_ACCES) ; `origine = CREATION` marqué **réservé v2** ;
  exemple de stockage corrigé (« stockage compatible S3 », domaine R2
  plausible, timestamp `1796811420` valide) ; `id_auteur` de DOCUMENT et
  VERSION_DOCUMENT **nullable** (anonymisation à la suppression du
  compte).
- Inscription : 409 **neutre** sans détail par champ (C3 — choix assumé
  documenté, réversible).

### Points ouverts mis à jour

- **P3 tranché** : scan multipage (acté par le maître d'ouvrage) — retiré
  des points ouverts.
- **P5 (nouveau)** : périmètre d'annonces d'un enseignant — défaut :
  dérivation depuis les modules enseignés.
- **P6 (nouveau)** : formats exacts des matricules ENSPD — défauts
  configurables (`MATRICULE_REGLES`), confirmation demandée à l'école.

## [1.0.0] — 2026-12-09

Création initiale du contrat, source de vérité unique pour l'IA-Front et
l'IA-Back (décision D16).

### Ajouté

- **Conventions** : enveloppe de réponse uniforme (`succes/donnees/meta`,
  `succes/code/message/erreurs`), codes d'erreur métier, pagination
  (`page`, `taille_page`), tri, uploads multipart (20 Mo, SHA-256 serveur,
  doublons par utilisateur), dates ISO 8601 UTC, throttling auth
  (connexion 5/min, inscription 3/min, renvoi de code 1/60 s),
  version d'API dans le chemin `/api/v1/`.
- **58 endpoints normatifs** répartis en 11 modules :
  - Authentification (10) — inscription avec code email, connexion par
    email/matricule, JWT access 15 min / refresh 7 j avec rotation,
    blacklist, mots de passe ;
  - Utilisateurs (5) — administration admin (rôles, statuts,
    anonymisation, avertissements) ;
  - Référentiels académiques (5) — départements, filières, promotions,
    modules, référentiels d'indexation ;
  - Documents (9) — recherche multicritère, dépôt sous validation,
    métadonnées, commentaires modérés, archivage ;
  - Versions (4) — historique, nouvelle version, téléchargement et aperçu
    par URL signée 5 min ;
  - Validation (2) — bannette du modérateur, décision VALIDE/REJETE avec
    fenêtre de 48 h ;
  - Scan (2) — upload 1..5 photos, assemblage PDF, job OCR asynchrone
    (PaddleOCR) ;
  - Notifications (3) — liste, lecture, lecture totale ;
  - Annonces (3) — diffusion ciblée avec notifications de groupe ;
  - Modération (9) — avertissements (suspension au 3e), file de
    commentaires, requêtes et contestations, périmètres ;
  - Journal (1) — journal d'activité admin ;
  - Opérations (5) — santé, crons protégés par X-Cron-Secret, endpoints
    réservés v2 en 501.
- **77 composants de schéma** OpenAPI, dont les 17 entités du modèle
  relationnel (UTILISATEUR, PERIMETRE_MODERATEUR, référentiel académique,
  TYPE_DOCUMENT, EXTENSION + REGLE_TYPE_EXTENSION, DOCUMENT,
  VERSION_DOCUMENT, VALIDATION, NOTIFICATION, ANNONCE, COMMENTAIRE,
  AVERTISSEMENT, REQUETE_MODERATEUR, JOURNAL_ACTIVITE, CODE_VERIFICATION,
  SCAN_JOB) et les ajouts actés (`date_expiration_rejet`,
  `CONTESTATION_REJET`, `CODE_VERIFICATION`, `SCAN_JOB`).
- **8 flux métier** documentés pas à pas (inscription→connexion,
  dépôt étudiant→publication, dépôt enseignant, rejet 48 h, scan OCR,
  accès fichiers par matrice rôle × visibilité, commentaires,
  avertissements/suspension).
- **Collection Bruno** complète (58 requêtes, 11 dossiers, environnements
  Dev/Prod, capture automatique des jetons).
- Index recommandés pour l'IA-Back (5 index dont unicité SHA-256 par
  utilisateur et recherche plein texte).

### Points ouverts (non bloquants, modélisés en configuration)

- P1 — domaines email institutionnels exacts (défaut : `univ-douala.cm`).
- P2 — extensions autorisées définitives (défaut : pdf, docx, doc, pptx,
  xlsx, txt, png, jpg, jpeg).
- P3 — assemblage PDF du scan côté front (formule D12) ou côté back
  (spécification normative) — contrat aligné sur le back.
- P4 — liste définitive des 8 types de documents de référence (défaut :
  proposition dans CONTRAT_API.md §4.4).

[1.0.0]: https://github.com/Dark-Dev2000/DocuWare/releases/tag/contrat-v1.0.0

[1.1.0]: https://github.com/Dark-Dev2000/DocuWare/releases/tag/contrat-v1.1.0

[1.2.0]: https://github.com/Dark-Dev2000/DocuWare/releases/tag/contrat-v1.2.0
