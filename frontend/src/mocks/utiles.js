// Utilitaires des handlers MSW : enveloppes conformes au contrat
// (succes/donnees/meta), pagination, authentification par jeton.
import { HttpResponse } from 'msw';
import { dbUtilisateurs, sessions } from './donnees';

export const BASE = '*/api/v1';

/** Délai réaliste de réseau (démonstration). */
export const attente = (ms = 280) => new Promise((r) => setTimeout(r, ms));

export function reussir(donnees, meta) {
  const corps = { succes: true, donnees };
  if (meta) corps.meta = meta;
  return HttpResponse.json(corps, { status: 200 });
}

export function echec(status, code, message, erreurs = {}, sousCode = null) {
  const corps = { succes: false, code, message, erreurs };
  if (sousCode) corps.sous_code = sousCode;
  return HttpResponse.json(corps, { status });
}

export function paginer(liste, url, tailleDefaut = 20) {
  const params = new URL(url).searchParams;
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const taille = Math.min(100, Math.max(1, Number(params.get('taille_page') ?? tailleDefaut) || tailleDefaut));
  const debut = (page - 1) * taille;
  const pageListe = liste.slice(debut, debut + taille);
  return {
    liste: pageListe,
    meta: { pagination: { page, pages: Math.max(1, Math.ceil(liste.length / taille)), total: liste.length, taille_page: taille } },
  };
}

/** Utilisateur courant depuis l'en-tête Authorization (ou null). */
export function utilisateurCourant(requete) {
  const entete = requete.headers.get('authorization') || '';
  const jeton = entete.replace(/^Bearer\s+/i, '');
  if (!jeton) return null;
  const id = sessions.get(jeton);
  if (!id) return null;
  return dbUtilisateurs.find((u) => u.id === id) ?? null;
}

/** Exige une session valide ; sinon 401 conforme au contrat. */
export function exigerAuth(requete) {
  const utilisateur = utilisateurCourant(requete);
  if (!utilisateur) {
    return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
  }
  return utilisateur;
}
