# DocuWare — Front-end (GED de l'ENSPD)

Application React de gestion électronique des documents de l'**École
Nationale Supérieure Polytechnique de Douala** : dépôt indexé
(département → filière → promotion → module), validation par un modérateur,
recherche multicritère, versionnage, scan multipage avec OCR, annonces ciblées,
commentaires modérés, notifications et administration.

- **Contrat consommé** : [`docs/api/CONTRAT_API.md`](../docs/api/CONTRAT_API.md)
  v1.2.0 (58 endpoints) — aucune route ni champ hors contrat.
- **Premiers pas** : lire [INSTALLATION.md](./INSTALLATION.md).
- **Captures de vérification** : [docs/captures/](./docs/captures/).

## 1. Pile technique (décisions D1, D13, D17)

| Couche | Choix |
|---|---|
| Framework | React 19 + Vite 7 + JavaScript ES6+ (pas de TypeScript) |
| Style | Tailwind CSS v4 (jetons CSS — deux palettes de 3 couleurs) |
| Routage | React Router 7 (code splitting par route) |
| HTTP | Axios (instance unique + intercepteurs) |
| État serveur | TanStack Query 5 (cache, revalidation, invalidation) |
| Formulaires | React Hook Form + Zod |
| Icônes | Lucide React |
| Tests | Vitest + React Testing Library + MSW |
| PWA | vite-plugin-pwa (manifeste + service worker d'assets) |
| Mouvement | CSS uniquement (transform/opacity, 60 fps, `prefers-reduced-motion`) |

## 2. Arborescence

```
frontend/
├── public/            favicon, logo-enspd.svg, icons/ (PWA), mock-fichiers/ (PDF de démo)
├── src/
│   ├── api/           client.js (enveloppe, camelCase, refresh 401) + 1 fichier par module du contrat
│   ├── mocks/         MSW : données de démonstration ENSPD + handlers fidèles au contrat
│   ├── i18n/          bascule FR/EN (dictionnaires fr.js / en.js)
│   ├── theme/         thème clair « Lumière académique » / sombre « Minuit Douala »
│   ├── context/       AuthContext (session), ToastContext (retours utilisateurs)
│   ├── hooks/         useDocuments, useNotifications, useRoles, useDebounce
│   ├── components/    layout/ (BarreHaut, BarreLaterale, BarreBasse, Coque, CoqueAuth)
│   │                  common/ (Bouton, Carte, BadgeStatut, Champs, Modale, Pagination…)
│   │                  documents/ (CarteDocument, BarreRecherche, modales partagées)
│   ├── pages/         un fichier par écran (18 écrans)
│   ├── routes/        AppRoutes.jsx + gardes par rôle (GarderAuth, GarderRole)
│   ├── utils/         formats.js (heure de Douala, tailles, statuts), cx.js
│   ├── styles/        index.css (design system à jetons)
│   └── tests/         installation MSW, utilitaires RTL, suites Vitest
└── vite.config.js     proxy dev /api → localhost:8000 ; PWA ; config Vitest
```

## 3. Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | développement (<http://localhost:5173>) |
| `npm run build` | build de production dans `dist/` |
| `npm run apercu` | sert le build de production (port 4173) |
| `npm test` | suite de tests (36 tests) |
| `npm run test:watch` | tests en veille |

## 4. Design system

Deux palettes, chacune définie par **3 couleurs principales** (voir
`src/styles/index.css` et l'écran Paramètres) :

| Thème | Couleur 1 — identité | Couleur 2 — action | Couleur 3 — surface |
|---|---|---|---|
| **Clair « Lumière académique »** | Bleu ENSPD `#00355F` | Bleu Horizon `#0B72B9` | Gris Perle `#F5F7FA` |
| **Sombre « Minuit Douala »** | Bleu Minuit `#0B1622` | Azur `#3E8FD0` | Bleu Clair `#7CC0F0` (identité adaptée) |

Statuts : EN_ATTENTE ambre, VALIDE vert, REJETE rouge, ARCHIVE gris,
SUSPENDU rouge foncé. Typographie Inter (auto-hébergée). Aucun dégradé,
aucun effet lumineux : aplats, bordures fines `#E2E8F0`, ombres discrètes,
transitions 150-200 ms, animations transform/opacity uniquement.

## 5. Conventions respectées

- **Enveloppe du contrat** : toute réponse est débarrassée par le client
  (`succes` → `donnees` + `meta.pagination`) ; les échecs remontent en
  `ApiError { code, sousCode, message, erreurs }` et les formulaires mappent
  `erreurs` champ par champ (§2.3-2.4).
- **snake_case → camelCase** : conversion transparente en réception (§2.10) ;
  les paramètres de requête repartent en snake_case du contrat.
- **Session** : access 15 min en mémoire, refresh 7 j en sessionStorage ;
  sur 401 → rotation + file d'attente + rejeu unique (D10) ; sur
  `COMPTE_SUSPENDU` → écran dédié (C4).
- **Rôle** : déduit de `GET /auth/moi`, jamais d'un formulaire (D19) ; gardes
  de routes par rôle ; la référence finale reste le serveur (écran 403).
- **Fichiers** : contrôle client **avant** envoi (18 Mo, extensions par type
  via `/referentiels`), erreurs 413/415/409 lisibles (B2).
- **URL signées** : `/versions/{id}/telechargement` et `/apercu` renvoient une
  URL ouverte dans un `<a>`/iframe — jamais d'en-tête Authorization dans un
  lien (B3) ; expiration 5 minutes affichée.
- **Dates** : ISO 8601 UTC côté API, affichage **Africa/Douala** (D18) ; compte
  à rebours visible sur la fenêtre de contestation 48 h (D6).
- **Sécurité** : aucune donnée sensible dans le bundle ; `VITE_API_URL` et
  `VITE_USE_MOCKS` sont les seules variables ; aucun `dangerouslySetInnerHTML` ;
  session nettoyée à la déconnexion (blacklist du refresh).

## 6. Mode démonstration (MSW)

`VITE_USE_MOCKS=true` démarre les handlers MSW reproduisant le contrat avec
des données ENSPD de démonstration : 13 documents (tous statuts, dont un scan
OCR terminé), 7 comptes, annonces, notifications, requêtes, périmètres,
journal… Les comptes sont listés dans INSTALLATION.md ; le code de vérification
d'email est affiché dans un bandeau « Mode démonstration » (jamais en
production). Le passage à l'API réelle ne change **aucun composant** :
seulement `VITE_USE_MOCKS=false` et `VITE_API_URL`.

> **v1.0.1 — corrections** : (1) `VITE_USE_MOCKS` est désormais **actif par
> défaut** (`!== 'false'`) : l'application démarre en mode démo même sans
> fichier `.env`, plus aucune erreur proxy `ECONNREFUSED` sans backend ;
> (2) correction de l'import `Spinner` dans `src/pages/Document.jsx` qui
> provoquait l'erreur esbuild « No matching export … for import "default" ».

## 7. Tests

- `src/tests/formats.test.js` — utilitaires (Douala, tailles, statuts, 48 h).
- `src/tests/useDebounce.test.js` — debounce 300 ms de la recherche.
- `src/tests/services.test.js` — services API contre MSW : enveloppe, codes
  (`IDENTIFIANTS_INVALIDES`, `EMAIL_NON_VERIFIE`, `COMPTE_SUSPENDU`,
  `PERMISSION_REFUSEE`), camelCase (§2.10), pagination, URL signée.
- `src/tests/parcours.test.jsx` — parcours RTL : connexion + redirection,
  message neutre C2, inscription → vérification à 6 chiffres → compte actif,
  dépôt avec extension refusée côté client, bannette : valider puis rejeter
  avec motif, garde 403 pour un étudiant sur `/admin`, écran 404, accueil.

## 8. Contributions

Voir [`../CONTRIBUTING.md`](../CONTRIBUTING.md) : branches `feature/frontend-*`,
commits conventionnels en français, PR vers `develop`, fusion par squash,
aucun secret dans les fichiers.
