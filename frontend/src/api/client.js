// =============================================================
// Client HTTP unique — DocuWare ENSPD
// Conforme au contrat API v1.2.0 (§2) :
//  - enveloppe uniforme { succes, donnees, meta } / { succes, code, message, erreurs }
//  - conversion transparente snake_case → camelCase (§2.10)
//  - refresh JWT avec rotation + file d'attente sur 401 (D10)
//  - timeout 30 s, messages réseau clairs, aucune logique métier ici.
// =============================================================
import axios from 'axios';

export const URL_BASE =
  (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/+$/, '');

/* ---------- Jetons : access en mémoire, refresh persisté ---------- */

export const jetons = { access: null, refresh: null };
const CLE_REFRESH = 'docuware.jeton_rafraichissement';

export function definirJetons({ access, refresh, persister = true } = {}) {
  if (access !== undefined) jetons.access = access;
  if (refresh !== undefined) jetons.refresh = refresh;
  if (persister) {
    if (jetons.refresh) sessionStorage.setItem(CLE_REFRESH, jetons.refresh);
    else sessionStorage.removeItem(CLE_REFRESH);
  }
}

export function restaurerJetonRefresh() {
  const r = sessionStorage.getItem(CLE_REFRESH);
  if (r) jetons.refresh = r;
  return r;
}

export function viderJetons() {
  jetons.access = null;
  jetons.refresh = null;
  sessionStorage.removeItem(CLE_REFRESH);
}

/* ---------- snake_case → camelCase (§2.10, transparent) ---------- */

const CAMEL_RE = /_([a-z0-9])/g;
const versCamel = (cle) => cle.replace(CAMEL_RE, (_, c) => c.toUpperCase());

export function camelCase(profonde) {
  if (Array.isArray(profonde)) return profonde.map(camelCase);
  if (profonde && typeof profonde === 'object' && !(profonde instanceof Date) && !(profonde instanceof FormData)) {
    const sortie = {};
    for (const [cle, valeur] of Object.entries(profonde)) {
      sortie[versCamel(cle)] = camelCase(valeur);
    }
    return sortie;
  }
  return profonde;
}

/* ---------- Erreur typée du contrat ---------- */

export class ApiError extends Error {
  constructor({ status = 0, code = 'ERREUR_SERVEUR', sousCode = null, message = '', erreurs = {} }) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // code HTTP (0 = réseau)
    this.code = code; // code métier du contrat §2.4
    this.sousCode = sousCode; // sous_code optionnel (C1)
    this.erreurs = erreurs || {}; // { champ: [messages] }
    this.estReseau = status === 0;
  }
}

/* ---------- Gestionnaires globaux (déconnexion, suspension) ---------- */

let gestionnaireDeconnexion = null;
let gestionnaireSuspension = null;

export function definirGestionnaireDeconnexion(fn) { gestionnaireDeconnexion = fn; }
export function definirGestionnaireSuspension(fn) { gestionnaireSuspension = fn; }

/* ---------- Rafraîchissement avec file d'attente (D10) ---------- */

let rafraichissementEnCours = null;

function rafraichirJeton() {
  if (!rafraichissementEnCours) {
    rafraichissementEnCours = axios
      .post(`${URL_BASE}/auth/rafraichissement`, { refresh: jetons.refresh }, { timeout: 30000 })
      .then((rep) => {
        const corps = rep.data;
        if (!corps || corps.succes !== true) throw new Error('rafraichissement refuse');
        definirJetons({ access: corps.donnees.access, refresh: corps.donnees.refresh });
        return jetons.access;
      })
      .finally(() => { rafraichissementEnCours = null; });
  }
  return rafraichissementEnCours;
}

/* ---------- Instance Axios ---------- */

const client = axios.create({ baseURL: URL_BASE, timeout: 30000 });

client.interceptors.request.use((config) => {
  if (jetons.access && !config.headers?.Authorization) {
    config.headers.Authorization = `Bearer ${jetons.access}`;
  }
  return config;
});

client.interceptors.response.use(
  // Succès HTTP : débarrasser l'enveloppe, convertir en camelCase
  (reponse) => {
    const corps = reponse.data;
    if (corps && typeof corps === 'object' && 'succes' in corps) {
      if (corps.succes === true) {
        return { donnees: camelCase(corps.donnees ?? null), meta: camelCase(corps.meta ?? null) };
      }
      throw new ApiError({
        status: reponse.status,
        code: corps.code,
        sousCode: corps.sous_code || null,
        message: corps.message || 'Erreur inattendue.',
        erreurs: camelCase(corps.erreurs ?? {}),
      });
    }
    // Réponse hors enveloppe (plateforme) : renvoyée telle quelle
    return { donnees: corps, meta: null };
  },
  // Échec HTTP
  async (erreur) => {
    const reponse = erreur.response;
    const config = erreur.config || {};

    // Réseau indisponible / timeout
    if (!reponse) {
      throw new ApiError({
        status: 0,
        code: 'RESEAU_INDISPONIBLE',
        message: 'Le serveur DocuWare est injoignable. Vérifiez votre connexion puis réessayez.',
      });
    }

    const corps = reponse.data && typeof reponse.data === 'object' ? reponse.data : {};

    // 401 → rafraîchissement unique, puis rejeu de la requête (jamais sur /auth/)
    if (
      reponse.status === 401 &&
      !config._rejoue &&
      !String(config.url || '').includes('/auth/')
    ) {
      if (jetons.refresh) {
        try {
          await rafraichirJeton();
          config._rejoue = true;
          return client.request(config);
        } catch {
          viderJetons();
          gestionnaireDeconnexion?.();
        }
      } else {
        viderJetons();
        gestionnaireDeconnexion?.();
      }
    }

    // Enveloppe d'échec standard du contrat
    if (corps && typeof corps === 'object' && corps.succes === false) {
      if (reponse.status === 403 && corps.code === 'COMPTE_SUSPENDU') {
        viderJetons();
        gestionnaireSuspension?.();
      }
      throw new ApiError({
        status: reponse.status,
        code: corps.code || 'ERREUR_SERVEUR',
        sousCode: corps.sous_code || null,
        message: corps.message || 'Erreur inattendue.',
        erreurs: camelCase(corps.erreurs ?? {}),
      });
    }

    // Erreurs brutes de plateforme (D6) : 413 du runtime, 429 throttling…
    if (reponse.status === 413) {
      throw new ApiError({
        status: 413,
        code: 'FICHIER_TROP_GRAND',
        message: 'Le fichier dépasse la taille maximale autorisée (18 Mo).',
      });
    }
    if (reponse.status === 429) {
      throw new ApiError({
        status: 429,
        code: 'QUOTA_ATTEINT',
        message: 'Trop de requêtes envoyées. Patientez un instant avant de réessayer.',
      });
    }
    throw new ApiError({
      status: reponse.status,
      code: `HTTP_${reponse.status}`,
      message: erreur.message || 'Erreur inattendue.',
    });
  }
);

export default client;
