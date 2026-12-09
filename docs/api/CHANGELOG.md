# CHANGELOG — Contrat API DocuWare

Toutes les évolutions du contrat API sont consignées ici.
Le versionnage suit le **SemVer** (MAJOR.MINOR.PATCH) : MAJOR = changement
incompatible, MINOR = ajout rétrocompatible, PATCH = correction de contenu.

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
