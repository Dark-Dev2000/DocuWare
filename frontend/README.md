# Frontend DocuWare — Brief IA-Front (React 19 + Vite + Tailwind)

Ce dossier est **réservé à l'IA-Front** : aucune ligne de code applicatif
n'est écrite par la mission d'architecture (IA-0). Ce brief consigne les
exigences d'interface issues du maître d'ouvrage (dont **trois exigences
explicites ajoutées à la revue du contrat v1.0.0**) et les conventions à
respecter. Le contrat technique à consommer est
[`docs/api/CONTRAT_API.md`](../docs/api/CONTRAT_API.md) (v1.1.0).

## 1. Exigences express du maître d'ouvrage (non négociables)

### 1.1 Application entièrement responsive, ouvrable sur Android

- **Mobile-first** : toutes les interfaces sont conçues d'abord pour un
  écran de téléphone (360-430 px de large), puis adaptées tablette
  (≥ 768 px) et desktop (≥ 1024 px) — jamais l'inverse.
- **Compatibilité Android** : navigateurs Chrome Android et WebView modernes
  (Chrome ≥ 90). Cibles tests : petit téléphone (360×640), grand (412×915),
  tablette, desktop. Pas de dépendance à des API Web propriétaires ;
  fallback systématique pour tout comportement avancé.
- Zones tactiles ≥ 44×44 px, formulaires avec claviers adaptés
  (`inputmode`, `autocomplete`), pas de survol requis (hover ≠ action
  indispensable), scroll fluide, aucun débordement horizontal.
- Le **scan depuis le téléphone** est un cas d'usage premier : accès caméra
  (`capture="environment"` sur les input file), 1 à 20 pages (une photo par
  page), affichage du total et contrôle du poids (≤ 18 Mo, total de la
  requête).
- Performance mobile : chargement initial < 3 s en 3G, images optimisées,
  code splitting par route (React Router lazy), pas de bibliothèque lourde
  non indispensable.

### 1.2 Page d'accueil présentant l'application — entièrement animée et fluide

L'application doit avoir une **page d'accueil publique** (`/`) qui
**présente DocuWare** et doit être **entièrement animée et fluide** :

- Contenu : présentation de la plateforme (GED de l'ENSPD), les 4 rôles et
  leurs usages, les fonctionnalités clés (dépôt et validation, scan OCR
  multipage, recherche multicritère, annonces, notifications), statistiques
  publiques si disponibles, appel à l'action « Se connecter / S'inscrire ».
- Animations exigées : transitions au scroll (apparition progressive des
  sections — IntersectionObserver), animations d'entrée (héro), micro-
  interactions sur les boutons et cartes, carrousel/défilement fluide des
  fonctionnalités, indicateurs animés. Le rendu doit rester à **60 fps**,
  sans à-coups sur mobile : animations **transform/opacity** uniquement,
  `prefers-reduced-motion` respecté (désactivation gracieuse).
- Bibliothèque suggérée : **Framer Motion** (animations déclaratives,
  compatibles React 19) ; alternative CSS-only acceptable. Aucune autre
  dépendance d'animation lourde sans validation.
- L'accueil est **publique** et coexiste avec les référentiels publics
  (`GET /departements`, `/filieres`, `/promotions` — sans authentification)
  qui alimentent le formulaire d'inscription (correction A1 du contrat).

### 1.3 Accessibilité et langue

- Français partout (contenus, messages d'erreur affichés à partir de
  `message` de l'enveloppe API).
- Base WCAG AA : contrastes, focus visible, navigation clavier, labels de
  formulaires.

## 2. Conventions techniques (décisions D1, D17)

- React 19 + Vite + **JavaScript ES6+** (pas de TypeScript), Tailwind CSS,
  React Router, Axios, TanStack Query (cache et états serveur), React Hook
  Form + Zod (validation), Lucide (icônes).
- Adaptateur snake_case → camelCase optionnel via interceptor Axios (§2.10
  du contrat) ; l'API reste l'autorité.
- Authentification : access 15 min / refresh 7 j avec rotation — interceptor
  de rafraîchissement + file d'attente sur 401 ; gestion des codes
  `IDENTIFIANTS_INVALIDES`, `EMAIL_NON_VERIFIE` (→ renvoi-code),
  `COMPTE_SUSPENDU`, et des `sous_code` (§2.4 du contrat).
- Téléchargement/apercu : appeler `GET /versions/{id}/telechargement` ou
  `/apercu`, puis **ouvrir l'URL signée** renvoyée dans `donnees.url`
  (jamais de header Authorization dans un lien `<a>`/iframe — B3).
- Tests : Vitest + React Testing Library (D17) ; composants clés testés
  (inscription, dépôt, bannette, accueil animé au moins par des tests de
  présence/structure).

## 3. Livraison

- Branche de travail : `feature/frontend-*` ; PR vers `develop` ; fusion par
  squash. Aucun secret dans le code : `VITE_API_BASE_URL` via `.env`.
- Déploiement : Vercel (statique). L'application doit être **installable et
  utilisable sur Android** sans installation (PWA légère optionnelle, à
  valider avec le maître d'ouvrage).
