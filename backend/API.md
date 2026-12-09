# API — DocuWare backend

**Source de vérité** : [`CONTRAT_API.md`](../docs/api/CONTRAT_API.md)
(v1.1.0) + `openapi.yaml` du dépôt IA-0. Ce backend l'implémente **exactly** :
58 endpoints sous `/api/v1/`, enveloppe uniforme, codes d'erreur du contrat.

## Documentation interactive

| URL | Contenu |
|---|---|
| `/api/schema/` | Schéma **OpenAPI généré** par drf-spectacular (accès authentifié) — le hook `apps.core/schema.py` injecte l'enveloppe du contrat. |
| `/api/docs/` | **Swagger UI** (accès authentifié : se connecter puis fournir le jeton). |
| `docs/api/schema_genere.json` | Copie versionnée du schéma généré (contrôle de conformité). |

## Modules du contrat (11 modules, 58 endpoints)

| Module | Endpoints |
|---|---|
| Authentification (§3.1) | inscription, verification-email, renvoi-code, connexion, rafraichissement, deconnexion, moi, mot-de-passe (oubli/réinitialisation/changement) |
| Utilisateurs (§3.2) | GET/GET id/PATCH/DELETE `/utilisateurs`, GET `…/avertissements` |
| Référentiels (§3.3) | /departements, /filieres, /promotions (publics — A1), /modules, /referentiels |
| Documents (§3.4) | GET/POST `/documents`, GET/PATCH/DELETE `/{id}`, GET/POST `/{id}/versions`, GET `/versions/{id}`, telechargement, apercu, GET/POST `/{id}/commentaires`, POST `/{id}/archivage` |
| Validation (§3.5) | GET `/validation/bannette`, POST `/versions/{id}/decision` |
| Scan (§3.6) | POST `/scan`, GET `/scan/{id}` (B4) |
| Notifications (§3.7) | GET `/notifications`, POST `/{id}/lecture`, POST `/lecture-totale` |
| Annonces (§3.8) | GET/POST `/annonces`, DELETE `/{id}` |
| Modération (§3.9) | avertissements, commentaires (file + décision), requêtes (list/decide), périmètres (list/designate/remove) |
| Journal (§3.10) | GET `/journal` (admin) |
| Ops et santé (§3.11) | `/sante`, `/cron/purge-rejets`, `/cron/relance-moderateurs`, `/api/v2/ia/assistant` (501), `/api/v2/telegram/webhook` (501) |

## Conventions

- **Enveloppe** : succès `{succes, donnees, meta?}` ; échec
  `{succes:false, code, sous_code?, message, erreurs}` (§2.3/§2.4).
- **Pagination** : `page` (défaut 1) + `taille_page` (défaut 20, max 100) →
  `meta.pagination {page, pages, total, taille_page}`. Listes **non paginées** :
  référentiels, `/auth/moi`, `/scan/{id}`, `/sante`.
- **Tri** : paramètre `tri` — valeurs autorisées par endpoint (table §2.5),
  toute autre valeur → 400.
- **Dates** ISO 8601 UTC ; fuseau d'affichage métier **Africa/Douala** (D18) ;
  les textes serveur affichent l'heure de Douala (D2).
- **Nommage** : champs snake_case français sans accents (§2.9).
- **Auth** : `Authorization: Bearer <access>` ; 401 = rafraîchir ou reconnecter ;
  403 = permission refusée ou compte suspendu (§2.2).
- **Fichiers** : multipart `fichier` (≤ 18 Mo — B2) ; téléchargement/apercu
  renvoient **200 JSON** avec **URL signée 5 min** (B3) ; aucune URL publique
  permanente.
- **Crons** : GET + `Authorization: Bearer <CRON_SECRET>` (B1).

## Codes d'erreur (§2.4)

`VALIDATION_ERREUR` (400) · `AUTHENTIFICATION_REQUISE` (401) ·
`IDENTIFIANTS_INVALIDES` (401) · `EMAIL_NON_VERIFIE` (403) ·
`PERMISSION_REFUSEE` (403) · `COMPTE_SUSPENDU` (403) · `INTROUVABLE` (404) ·
`CONFLIT` (409) · `FICHIER_TROP_GRAND` (413) · `EXTENSION_REFUSEE` (415) ·
`QUOTA_ATTEINT` (429) · `ERREUR_SERVEUR` (500) · `NOT_IMPLEMENTED` (501).

Sous-codes (C1) : `CODE_INVALIDE`, `CODE_EXPIRE`, `CODE_TENTATIVES_EPUISEES`,
`MATRICULE_NON_RECONNU`, `DOUBLON_FICHIER`, `VERSION_DEJA_TRAITEE`,
`DELAI_DEPASSE`, `REDEPOT_FERME`, `EMAIL_OU_MATRICULE_PRIS`.

## Collection Bruno

La collection `bruno/docuware/` (IA-0, versionnée au dépôt) couvre les 58
endpoints en 11 dossiers ; les environnements Dev/Prod portent les variables
`access`, `refresh`, `cron_secret` (vides, capturées par les scripts
post-réponse de connexion/rafraîchissement). Les requêtes cron utilisent
`Authorization: Bearer {{cron_secret}}`.

## Diff de conformité

`docs/api/schema_genere.json` est la sortie drf-spectacular (avec hook
d'enveloppe). La conformité au contrat se contrôle en comparant cette sortie
à `openapi.yaml` d'IA-0 (diff recommandé en CI) ; les vues APIView simples
sont enrichies progressivement avec `@extend_schema` pour détailler chaque
corps (point de vigilance documenté dans le rapport de livraison).
