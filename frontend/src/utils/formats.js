// =============================================================
// Utilitaires de formatage — DocuWare ENSPD
// Règle du contrat (D18, §2.7) : l'API renvoie de l'ISO 8601 UTC,
// l'affichage se fait en heure de Douala (Africa/Douala, UTC+1).
// =============================================================

export const FUSEAU_AFFICHAGE = 'Africa/Douala';

const localeDe = (langue) => (langue === 'en' ? 'en-GB' : 'fr-FR');

export function formaterDateTime(iso, langue = 'fr') {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(localeDe(langue), {
    timeZone: FUSEAU_AFFICHAGE,
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(d);
}

export function formaterDate(iso, langue = 'fr') {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(localeDe(langue), {
    timeZone: FUSEAU_AFFICHAGE,
    day: '2-digit', month: 'short', year: 'numeric',
  }).format(d);
}

export function heureDeDouala(langue = 'fr') {
  return new Intl.DateTimeFormat(localeDe(langue), {
    timeZone: FUSEAU_AFFICHAGE, hour: '2-digit', minute: '2-digit',
  }).format(new Date());
}

/** Relatif humain : « il y a 2 h », « dans 3 j »… */
export function formaterRelatif(iso, langue = 'fr', maintenant = new Date()) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const diffMs = d.getTime() - maintenant.getTime();
  const futur = diffMs > 0;
  const abs = Math.abs(diffMs);
  const minutes = Math.round(abs / 60000);
  const heures = Math.round(minutes / 60);
  const jours = Math.round(heures / 24);
  const fr = langue !== 'en';
  let valeur;
  if (minutes < 1) valeur = fr ? "à l'instant" : 'just now';
  else if (minutes < 60) valeur = `${minutes} min`;
  else if (heures < 24) valeur = `${heures} h`;
  else if (jours < 30) valeur = `${jours} j`;
  else {
    return formaterDate(iso, langue);
  }
  if (minutes < 1) return valeur;
  return futur ? (fr ? `dans ${valeur}` : `in ${valeur}`) : fr ? `il y a ${valeur}` : `${valeur} ago`;
}

/** Taille lisible : 512000 → « 512 Ko », 2400000 → « 2,4 Mo ». */
export function formaterTaille(octets) {
  if (octets == null || Number.isNaN(Number(octets))) return '—';
  const o = Number(octets);
  if (o < 1024) return `${o} o`;
  if (o < 1024 * 1024) return `${Math.round(o / 1024)} Ko`;
  const mo = o / (1024 * 1024);
  return `${mo >= 10 ? Math.round(mo) : mo.toFixed(1).replace('.', ',')} Mo`;
}

/** Libellés des statuts dans les deux langues. */
export const LIBELLES_STATUT = {
  EN_ATTENTE: { fr: 'En attente', en: 'Pending' },
  VALIDE: { fr: 'Validé', en: 'Approved' },
  REJETE: { fr: 'Rejeté', en: 'Rejected' },
  ARCHIVE: { fr: 'Archivé', en: 'Archived' },
  ACTIF: { fr: 'Actif', en: 'Active' },
  SUSPENDU: { fr: 'Suspendu', en: 'Suspended' },
  EN_COURS: { fr: 'En cours', en: 'Running' },
  TERMINE: { fr: 'Terminé', en: 'Done' },
  ECHEC: { fr: 'Échec', en: 'Failed' },
  TRAITEE: { fr: 'Traitée', en: 'Processed' },
  REJETEE: { fr: 'Rejetée', en: 'Rejected' },
  IMPORT: { fr: 'Importé', en: 'Uploaded' },
  SCAN: { fr: 'Scanné', en: 'Scanned' },
};

export function libelleStatut(statut, langue = 'fr') {
  const entree = LIBELLES_STATUT[statut];
  if (!entree) return statut;
  return langue === 'en' ? entree.en : entree.fr;
}

/** Compte à rebours avant une échéance (fenêtre 48 h, URL signée…). */
export function dureeRestante(isoEcheance, maintenant = new Date()) {
  if (!isoEcheance) return { expire: true, texte: '—', minutes: 0 };
  const fin = new Date(isoEcheance).getTime();
  const restant = fin - maintenant.getTime();
  if (restant <= 0) return { expire: true, texte: '0 min', minutes: 0 };
  const minutes = Math.floor(restant / 60000);
  const heures = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const jours = Math.floor(heures / 24);
  let texte;
  if (heures >= 24) texte = `${jours} j ${heures % 24} h`;
  else if (heures >= 1) texte = `${heures} h ${String(mins).padStart(2, '0')} min`;
  else texte = `${mins} min`;
  return { expire: false, texte, minutes };
}

/** Initiales « MEBAEL MEKONTSO » → « MM » pour les avatars. */
export function initiales(nom, prenom) {
  const n = (nom || '').trim().charAt(0);
  const p = (prenom || '').trim().charAt(0);
  return ((p + n) || '?').toUpperCase();
}

const SNAKE_RE = /([a-z0-9])([A-Z])/g;
const versSnake = (cle) => cle.replace(SNAKE_RE, '$1_$2').toLowerCase();

/**
 * Paramètres de requête : supprime les valeurs vides et convertit
 * les clés camelCase en snake_case du contrat (idType → id_type,
 * taillePage → taille_page, anneeAcademique → annee_academique).
 */
export function construireParams(objet = {}) {
  const params = {};
  for (const [cle, valeur] of Object.entries(objet)) {
    if (valeur === null || valeur === undefined || valeur === '' || valeur === 'tous') continue;
    params[versSnake(cle)] = valeur;
  }
  return params;
}

/** Limite de fichier du contrat (§2.6, B2) : 18 Mo. */
export const TAILLE_MAX_OCTETS = 18 * 1024 * 1024;

/** Extension d'un nom de fichier, en minuscules. */
export function extensionDe(nomFichier) {
  const i = (nomFichier || '').lastIndexOf('.');
  return i === -1 ? '' : nomFichier.slice(i + 1).toLowerCase();
}

/** Libellé d'une promotion : « Niveau 3 · Génie Informatique (2026-2027) ». */
export function libellePromotion(promotion, langue = 'fr') {
  if (!promotion) return '—';
  const filiereNom = promotion.filiere?.nom ? ` · ${promotion.filiere.nom}` : '';
  return `${langue === 'en' ? 'Level' : 'Niveau'} ${promotion.niveau}${filiereNom} (${promotion.anneeAcademique})`;
}

/** Nom complet d'une personne : « MEBAEL MEKONTSO ». */
export function nomComplet(personne) {
  if (!personne) return '—';
  return `${personne.prenom ?? ''} ${personne.nom ?? ''}`.trim() || '—';
}
