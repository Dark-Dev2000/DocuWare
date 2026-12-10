# Rapport de conformité au contrat API v1.2.0

**Date** : 2026-12-10 · **Référence** : `CONTRAT_API.md` v1.2.0 (contrat gelé,
source de vérité, fourni par le client) · **Méthode** : audit automatisé — les
58 endpoints normatifs de la section §3 du contrat sont comparés au résolveur
d'URLs officiel de Django (routes réellement enregistrées, pas la documentation).

## Verdict

**58/58 endpoints du contrat sont implémentés avec correspondance exacte**
de chemin (0 approximation, 0 manquant). La liste normative §3 est complète ;
aucun endpoint supplémentaire n'existe sous `/api/v1/` (seules les routes hors
contrat attendues existent : `/admin`, `/api/schema/`, `/api/docs/`).

## Table de correspondance (extrait audit — 58 exact)

| Module | Endpoints du contrat | Routes Django | Statut |
|---|---|---|---|
| Auth (10) | inscription, verification-email, renvoi-code, connexion, rafraichissement, deconnexion, moi, mot-de-passe/oubli, /reinitialisation, PATCH mot-de-passe | `api/v1/auth/…` identiques | 10/10 exact |
| Utilisateurs (5) | GET liste, GET/PATCH/DELETE id, avertissements | `api/v1/utilisateurs…` | 5/5 exact |
| Référentiels (5) | departements, filieres, promotions, modules, referentiels | `api/v1/…` | 5/5 exact |
| Documents (13) | GET/POST documents, GET/PATCH/DELETE id, versions (GET/POST id), GET version, telechargement, apercu, commentaires (GET/POST), archivage | `api/v1/documents…`, `api/v1/versions…` | 13/13 exact |
| Validation (2) | bannette, decision | `api/v1/validation/bannette`, `versions/id/decision` | 2/2 exact |
| Scan (2) | POST scan, GET scan id | `api/v1/scan…` | 2/2 exact |
| Notifications (3) | liste, lecture, lecture-totale | `api/v1/notifications…` | 3/3 exact |
| Annonces (3) | liste, publier, supprimer | `api/v1/annonces…` | 3/3 exact |
| Modération (9) | avertissements, commentaires (file+décision), requetes (list+create+traiter), perimetres (GET/POST/DELETE) | `api/v1/moderation…`, `api/v1/commentaires/id/decision` | 9/9 exact |
| Journal (1) | GET journal | `api/v1/journal` | 1/1 exact |
| Ops (5) | sante, 2 crons, 2 endpoints v2 (501) | `api/v1/sante`, `api/v1/cron…`, `api/v2/…` | 5/5 exact |

**Conventions également vérifiées** (§2 du contrat) : enveloppe
`{succes, donnees, meta}` / `{succes:false, code, sous_code?, message, erreurs}`,
pagination `page/taille_page` + `meta.pagination`, codes d'erreur du catalogue
§2.4 (`IDENTIFIANTS_INVALIDES` 401, `COMPTE_SUSPENDU` 403, `VERSION_DEJA_TRAITEE`
409, `FICHIER_TROP_GRAND` 413, `EXTENSION_REFUSEE` 415, `QUOTA_ATTEINT` 429,
`NOT_IMPLEMENTED` 501…), URL signées 5 min (B3), crons GET + Bearer (B1),
throttling inscription 3/min et connexion 5/min. Suite automatisée : 146 tests.

## Test en direct (serveur local, 2026-12-10)

| Requête | Résultat |
|---|---|
| GET `/api/v1/sante` | **200** — api/base_de_donnees/stockage = ok |
| POST `/api/v1/auth/connexion` (24G00333) | **200** — jetons émis |
| GET `/api/v1/documents` (Bearer) | **200** |
| GET `/api/v1/validation/bannette` (compte étudiant) | **403** — permission (voulu) |
| GET `/api/v1/machin-inexistant` | **404** — seule cause de 404 : chemin inexistant |

## Pourquoi « 404 partout » dans Bruno alors que le serveur est conforme ?

Un 404 systématique sur des routes qui existent = le chemin demandé ne
correspond pas à ce que le serveur sert. Trois causes possibles, à éliminer
dans l'ordre :

1. **`base_url` de l'environnement Dev modifiée localement** — elle doit valoir
   exactement `http://127.0.0.1:8000/api/v1`. Si elle a été éditée dans l'UI
   Bruno (ex. pour tester Prod, ou sans le suffixe `/api/v1`), un `git pull`
   ne l'écrase pas forcément. Chaque requête devient alors `/auth/connexion`
   au lieu de `/api/v1/auth/connexion` → 404 sur TOUT.
2. **Environnement Prod encore sélectionné** — Vercel répond
   `{"error":{"code":"404","message":"The deployment could not be found…"}}`
   (rien n'est déployé à ce jour).
3. **Un autre service répond sur le port 8000** (ancien process, autre
   application) → le serveur qui répond n'est pas Django.

Test discriminant : ouvrir `http://127.0.0.1:8000/api/v1/sante` dans le
navigateur. Si le JSON `{"succes": true…}` s'affiche, le backend est bon et le
problème est 100 % côté Bruno (cause 1 ou 2). Si le navigateur affiche la page
Django « Page not found », lire les patterns listés : ils montrent le chemin
réellement demandé et la faute de frappe/suffixe manquant.
