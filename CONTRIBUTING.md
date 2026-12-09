# CONTRIBUTING — Conventions de travail DocuWare

Ce document définit les règles de contribution au dépôt **DocuWare**
(GED ENSPD). Elles sont opposables à tous les contributeurs, y compris les
IA (IA-Front React, IA-Back Django).

## 1. Branches

| Branche | Rôle | Protection |
|---|---|---|
| `main` | Versions stabilisées | PR obligatoire depuis `develop`, ≥ 1 validation, force push interdit |
| `develop` | Intégration continue du projet | PR obligatoire, ≥ 1 validation, force push interdit |
| `feature/backend-*` | Travail IA-Back (Django) | Libre, fusion par PR vers `develop` |
| `feature/frontend-*` | Travail IA-Front (React) | Libre, fusion par PR vers `develop` |
| `docs/*` | Documentation et contrat API | Libre, fusion par PR vers `develop` |

Branches actuelles réservées :

```
feature/backend-config       feature/backend-auth       feature/backend-academic
feature/backend-documents    feature/backend-moderation feature/backend-notifications
feature/backend-scan         feature/frontend-core      feature/frontend-auth
feature/frontend-explorateur feature/frontend-depot-scan feature/frontend-moderation
feature/frontend-admin
```

**Règles absolues :**

1. Jamais de push direct sur `main` ou `develop` — tout passe par une branche
   et une pull request vers `develop`.
2. Fusion par **squash** uniquement sur `develop`.
3. Une branche = un sujet. Une PR = un changement cohérent et testable.

## 2. Commits conventionnels

Format : `type(portée): description courte en français`

| Type | Usage | Exemple |
|---|---|---|
| `feat` | Nouvelle fonctionnalité | `feat(auth): connexion par matricule` |
| `fix` | Correction de bug | `fix(documents): refuse un fichier de 21 Mo` |
| `docs` | Documentation | `docs(contrat): ajoute le flux de rejet 48 h` |
| `chore` | Maintenance, configuration | `chore(repo): complète le .gitignore` |
| `refactor` | Réorganisation sans changement de comportement | `refactor(serializers): extrait EnveloppeMixin` |
| `test` | Tests | `test(validation): bannette hors périmètre` |
| `style` | Formatage sans impact logique | `style(front): aligne les classes Tailwind` |
| `perf` | Performance | `perf(recherche): index plein texte sur DOCUMENT` |

## 3. Checklist Pull Request

Avant d'ouvrir une PR vers `develop`, vérifier :

- [ ] La branche part de la dernière version de `develop`.
- [ ] Les commits suivent les commits conventionnels.
- [ ] **Aucun secret** dans le code, les tests, la configuration ou la
      collection Bruno (jetons, mots de passe, clés, URL signées réelles).
- [ ] Toute modification du contrat API respecte le SemVer et est consignée
      dans `docs/api/CHANGELOG.md` (openapi.yaml + CONTRAT_API.md modifiés
      ensemble).
- [ ] Les tests passent : `pytest-django` (back), `Vitest + RTL` (front).
- [ ] Les requêtes Bruno concernées ont été rejouées avec succès.
- [ ] La documentation associée est à jour (README, ARCHITECTURE, DECISIONS).
- [ ] La description de la PR liste les changements, les décisions D1-D18
      concernées et les éventuels points ouverts.

## 4. Contrat API — protocole de modification

Le contrat (`docs/api/openapi.yaml` + `docs/api/CONTRAT_API.md`) est la
**source de vérité unique** pour l'IA-Front et l'IA-Back.

1. Toute modification passe par une branche `docs/*` et une PR.
2. Toute modification change la version du contrat (SemVer) :
   - **MAJOR** : changement incompatible (suppression de champ, de route,
     changement de format) ;
   - **MINOR** : ajout rétrocompatible (nouvel endpoint, nouveau champ
     optionnel) ;
   - **PATCH** : correction de texte, d'exemple ou de description.
3. La modification est consignée dans `docs/api/CHANGELOG.md`.
4. Aucun endpoint supplémentaire n'est ajouté sans validation du maître
   d'ouvrage ; toute question d'architecture est posée avec deux options et
   un défaut proposé.
5. Le back doit faire correspondre sa sortie drf-spectacular au contrat ;
   tout écart est un bug de conformité.

## 5. Secrets et configuration

- Les secrets vivent uniquement en **variables d'environnement** :
  `.env` local (jamais committé), variables Vercel / Railway en production.
- Un `.env.example` sans valeurs réelles est le seul fichier d'environnement
  autorisé dans le dépôt.
- La collection Bruno utilise des variables (`access`, `refresh`,
  `cron_secret`) renseignées à l'exécution — jamais de valeur réelle dans
  les fichiers `.bru`.

## 6. Langue et conventions

- Tout le contenu du dépôt est en français (code, commentaires,
  documentation) ; les identificateurs techniques sont en anglais
  acceptable, les descriptions en français.
- Dates ISO 8601 UTC côté API ; fuseau d'affichage **Africa/Douala (UTC+1)**.
