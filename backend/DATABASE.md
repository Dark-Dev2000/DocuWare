# DATABASE — Schéma et modèle relationnel DocuWare

Ce document décrit le modèle de données implémenté, en correspondance
exacte avec les entités du contrat (§4, 21 entités v1.1.0 + ENSEIGNANT_MODULE v1.2.0). Les migrations Django
(`apps/*/migrations/`) sont la référence exécutable.

## 1. Vue d'ensemble des 21 entités

| Entité | App | Table Django | Rôle |
|---|---|---|---|
| UTILISATEUR | users | `users_utilisateur` | Comptes, rôle unique, statut, promotion |
| PERIMETRE_MODERATEUR | users | `users_perimetremoderateur` | Périmètres de supervision (A7) |
| AVERTISSEMENT | users | `users_avertissement` | Historique disciplinaire (RB11) |
| CODE_VERIFICATION | users | `users_codeverification` | Codes email 6 chiffres (I3) — interne |
| DEPARTEMENT | academic | `academic_departement` | Référentiel racine |
| FILIERE | academic | `academic_filiere` | TC1/TC2/INGENIEUR |
| PROMOTION | academic | `academic_promotion` | niveau + année académique |
| MODULE | academic | `academic_module` | Indexation fine |
| TYPE_DOCUMENT | academic | `academic_typedocument` | 8 types de référence (P4) |
| EXTENSION | academic | `academic_extension` | Extensions + MIME (P2) |
| REGLE_TYPE_EXTENSION | academic | `academic_regletypeextension` | Règles d'upload par type |
| DOCUMENT | documents | `documents_document` | Fiche document |
| VERSION_DOCUMENT | documents | `documents_versiondocument` | Un fichier = une version |
| VALIDATION | documents | `documents_validation` | Décisions (historique) |
| DOCUMENT_ACCES | documents | `documents_documentacces` | Destinataires RESTREINT (A2) |
| COMMENTAIRE | moderation | `moderation_commentaire` | Commentaires modérés (RB9) |
| REQUETE_MODERATEUR | moderation | `moderation_requetemoderateur` | Requêtes admin (RB12/I2) |
| NOTIFICATION | notifications | `notifications_notification` | In-app, 8 types |
| ANNONCE | announcements | `announcements_annonce` | Diffusion ciblée (A6) |
| JOURNAL_ACTIVITE | core | `core_journalactivite` | Traçabilité (RB14) |
| SCAN_JOB | scan | `scan_scanjob` | Jobs OCR (I4/A5/B4) |
| ENSEIGNANT_MODULE | users | `users_enseignantmodule` | Association interne enseignant↔module (v1.2.0 §4.18, P5 — gestion admin, jamais exposée) |

## 2. UTILISATEUR (§4.1)

`AbstractBaseUser + PermissionsMixin` — authentification par **matricule**
(le login accepte email OU matricule via la vue connexion).

- `matricule` VARCHAR(20) **unique** ; `email` unique, institutionnel
  (domaines dans `EMAIL_DOMAINS`) ; `nom`, `prenom` obligatoires.
- `role` TextChoices ETUDIANT/ENSEIGNANT/MODERATEUR/ADMINISTRATEUR —
  **un seul rôle** (champ, pas de table rôles) ; déduit du format du
  matricule à l'inscription (D19), jamais reçu du payload.
- `statut_compte` EN_ATTENTE/ACTIF/SUSPENDU ; `email_verifie` bool.
- FK `id_promotion` (obligatoire pour un étudiant — A1, null sinon) et
  `id_departement` (enseignants/admins) — filière et département **déduits**
  de la promotion.
- `nombre_avertissements` : compteur interne remis à **0 à la réactivation**
  (C4).
- CheckConstraints : valeurs d'enum (`chk_utilisateur_role`,
  `chk_utilisateur_statut`).
- Le mot de passe est stocké **hashé** (PBKDF2) et **jamais sérialisé**.

## 3. Documents et versions (§4.6, §4.7, §4.8, §4.17)

### DOCUMENT
`titre` (150), `description`, `statut` (EN_ATTENTE/VALIDE/REJETE/ARCHIVE),
`visibilite` (PUBLIC/FILIERE/PROMOTION/DEPARTEMENT/RESTREINT), `origine`
(IMPORT/CREATION/SCAN — CREATION réservée v2), `annee_academique`
(`\d{4}-\d{4}`), FK type/promotion/module/departement/auteur,
`id_version_courante` (SET_NULL), `date_expiration_rejet` (fenêtre 48 h — I1),
`nombre_rejets_consecutifs` (remis à 0 à chaque validation — A4),
`date_creation`, `date_mise_a_jour`.

`id_type` est **nullable** : un document d'origine **SCAN** peut être créé
sans type (métadonnées partielles, A5) puis complété via PATCH.

### VERSION_DOCUMENT
`numero_version` (1, 2, …), `chemin_fichier` (clé de stockage générée —
**interne, jamais exposé**), `hash_sha256` CHAR(64) indexé, `taille_octets`,
`commentaire`, `date_depot`, `statut` (suit la décision),
`id_document` (CASCADE — les versions suivent leur document),
`id_auteur` (SET_NULL — anonymisation D7), `date_expiration_rejet`
(fenêtre **propre à la version** pour les nouvelles versions d'un document
VALIDE — A4).

### VALIDATION
`decision` VALIDE/REJETE, `motif`, `date_decision`, FK version (CASCADE),
FK modérateur (SET_NULL) — historique complet, une ligne par décision.

### DOCUMENT_ACCES
Destinataires nommés de la visibilité RESTREINT (A2) — unicité
`(id_document, id_utilisateur)`.

## 4. Modération (§4.11, §4.13)

### COMMENTAIRE
`contenu` (2000 max), `date_depot`, `statut_moderation`
(EN_ATTENTE/VALIDE/REJETE), FK document (CASCADE), FK auteur (CASCADE).
Seuls les VALIDE sont servis par `GET /documents/{id}/commentaires`.

### REQUETE_MODERATEUR
`type` (SUPPRESSION_DOCUMENT/SUPPRESSION_COMPTE/CONTESTATION_REJET — I2),
`motif`, `statut` (EN_ATTENTE/TRAITEE/REJETEE), `decision_admin`
(VALIDE/REJETE nullable), `commentaire_admin`, `date_creation`,
FK `id_moderateur` (émetteur — null pour une contestation d'auteur),
FK `id_document` (SET_NULL : le document peut être supprimé par la décision),
FK `id_utilisateur_cible` (SET_NULL).

## 5. Notifications et annonces (§4.9, §4.10)

### NOTIFICATION
`type` (8 valeurs du contrat), `contenu`, `date_envoi`, `lu`, `lien`
(page front), FK destinataire (CASCADE).

### ANNONCE
`titre`, `contenu`, `date_publication`, FK auteur (SET_NULL — l'annonce
survit à la suppression du compte), `type_cible`
(PUBLIC/PROMOTION/FILIERE/DEPARTEMENT — CLASSE retirée, A6),
`id_cible` (null si PUBLIC).

## 6. Journal et scan (§4.14, §4.16)

### JOURNAL_ACTIVITE
`action`, `cible_type`, `cible_id`, FK utilisateur (SET_NULL — l'historique
survit), `date_action`, `details`. Écrit uniquement via
`apps.core.services.journaliser()` ; **aucune suppression par l'API**.

### SCAN_JOB
`statut` (EN_COURS/TERMINE/ECHEC), `pages_total`, `texte_extrait`,
`suggestions` (JSON : `titre_suggere`, `type_suggere`), `id_externe`
(identifiant côté microservice), `message_erreur`, FK document (CASCADE),
FK utilisateur (CASCADE), `date_creation`, `date_fin`.

## 7. Codes de vérification (§4.15)

`email`, `code` (6 chiffres), `expiration` (15 min), `tentatives`
(max 5), `consomme`, `date_creation`. **Schéma interne** — jamais exposé.
Un nouveau code consomme les anciens non consommés du même email.

## 8. Index et contraintes (contrat §5)

| Index / contrainte | Table |
|---|---|
| `(statut, date_depot)` | VERSION_DOCUMENT — bannette et relances 48 h |
| `(visibilite, statut)` | DOCUMENT — filtre d'accès systématique |
| `(type, lu)` et `(id_destinataire, lu)` | NOTIFICATION — badges non lus |
| UNIQUE `(id_auteur, hash_sha256)` | VERSION_DOCUMENT — détection de doublons (§5.4) |
| UNIQUE `(id_document, numero_version)` | VERSION_DOCUMENT |
| UNIQUE `(id_document, id_utilisateur)` | DOCUMENT_ACCES (A2) |
| `(statut, date_creation)` | DOCUMENT, REQUETE_MODERATEUR |
| `(action, date_action)` | JOURNAL_ACTIVITE |
| CheckConstraints sur toutes les valeurs d'enum | chaque table concernée |

La recherche plein-texte (`q` sur titre/description) utilise `icontains`
(portable SQLite/PostgreSQL). Sur PostgreSQL, un index GIN `SearchVector`
sur (titre, description) peut être ajouté en optimisation (contrat §5.5)
sans changement de comportement.

## 9. Politiques de suppression (on_delete justifiés)

| Relation | on_delete | Justification |
|---|---|---|
| VERSION_DOCUMENT → DOCUMENT | CASCADE | Un document supprimé emporte ses fichiers (RB12/13). |
| DOCUMENT → TYPE/DEPARTEMENT/FILIERE/PROMOTION/MODULE | PROTECT | Référentiels historiques : jamais de perte silencieuse. |
| DOCUMENT/VERSION → UTILISATEUR (auteur) | SET_NULL | Anonymisation à la suppression du compte (D7/RB13), documents conservés. |
| VALIDATION → MODERATEUR | SET_NULL | Historique des décisions conservé. |
| NOTIFICATION/COMMENTAIRE → UTILISATEUR | CASCADE | Contenu personnel : suit le compte. |
| ANNONCE → AUTEUR | SET_NULL | La communication reste visible. |
| JOURNAL → UTILISATEUR | SET_NULL | La traçabilité est conservée (RB14). |
| REQUETE_MODERATEUR → DOCUMENT/CIBLE | SET_NULL | La requête (historique admin) survit à la décision. |
| DOCUMENT_ACCES → UTILISATEUR | CASCADE | Les accès restreints sont personnels. |

## 10. Vérification des migrations

```bash
python manage.py makemigrations --check --dry-run   # aucun changement manquant
python manage.py migrate                            # s'applique proprement
pytest                                              # contraintes testées (SQLite)
TEST_DATABASE_URL=postgresql://… pytest             # idem sur PostgreSQL/Neon
```

Migrations actuelles : 8 applications (core, academic, users, documents,
moderation, notifications, announcements, scan) + migrations SimpleJWT
(token_blacklist). Sur SQLite comme sur PostgreSQL, `migrate` s'applique
sans erreur ; les contraintes d'unicité et CheckConstraints sont créées au
niveau base de données.
