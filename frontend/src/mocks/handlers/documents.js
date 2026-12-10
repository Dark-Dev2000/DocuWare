// Handlers MSW — Documents, versions, fichiers, commentaires
// (contrat §3.4, 13 endpoints). Logique métier reproduite : visibilité
// serveur, statut autorisé pour les filtres, doublon SHA-256 (409),
// 413/415, URL signée 5 min (B3), nouvelle version sur document VALIDE
// reste EN_ATTENTE (A4), fenêtre de rejet 48 h (D6).
import { http, HttpResponse } from 'msw';
import { BASE, attente, reussir, echec, paginer, utilisateurCourant } from '../utiles';
import {
  db, dbDocuments, dbVersions, dbNotifications, dbCommentaires, dbJournal, dbUtilisateurs,
} from '../donnees';
import { FICHIERS_PDF, pdfParDefaut } from '../fichiers';

const TAILLE_MAX = 18 * 1024 * 1024;

/* ---------- Sérialisation ---------- */

export function documentResume(d) {
  const type = db.types_documents.find((t) => t.id === d.id_type);
  const auteur = dbUtilisateurs.find((u) => u.id === d.id_auteur);
  const promotion = db.promotions.find((p) => p.id === d.id_promotion);
  const filiere = promotion ? db.filieres.find((f) => f.id === promotion.id_filiere) : null;
  const moduleDoc = db.modules.find((m) => m.id === d.id_module);
  const departement = db.departements.find((dep) => dep.id === d.id_departement);
  const versionCourante = dbVersions.find((v) => v.id === d.id_version_courante);
  return {
    id: d.id, titre: d.titre, description: d.description, statut: d.statut,
    visibilite: d.visibilite, origine: d.origine, annee_academique: d.annee_academique,
    type: type ? { id: type.id, code: type.code, libelle: type.libelle } : null,
    auteur: auteur ? { id: auteur.id, nom: auteur.nom, prenom: auteur.prenom } : null,
    promotion: promotion ? {
      id: promotion.id, niveau: promotion.niveau, annee_academique: promotion.annee_academique,
      filiere: filiere ? {
        id: filiere.id, code: filiere.code, nom: filiere.nom, type_cursus: filiere.type_cursus,
        departement: departement ? { id: departement.id, code: departement.code, nom: departement.nom } : null,
      } : null,
    } : null,
    module: moduleDoc ? { id: moduleDoc.id, code: moduleDoc.code, nom: moduleDoc.nom } : null,
    departement: departement ? { id: departement.id, code: departement.code, nom: departement.nom } : null,
    version_courante: versionCourante ? {
      id: versionCourante.id, numero_version: versionCourante.numero_version, taille_octets: versionCourante.taille_octets,
    } : null,
    date_expiration_rejet: d.date_expiration_rejet, nombre_rejets_consecutifs: d.nombre_rejets_consecutifs,
    nombre_commentaires: dbCommentaires.filter((c) => c.id_document === d.id && c.statut_moderation === 'VALIDE').length,
    date_creation: d.date_creation, date_mise_a_jour: d.date_mise_a_jour,
  };
}

function documentDetail(d) {
  const resume = documentResume(d);
  return {
    ...resume,
    destinataires: (d.destinataires ?? []).map((id) => {
      const u = dbUtilisateurs.find((x) => x.id === id);
      return u ? { id: u.id, nom: u.nom, prenom: u.prenom } : null;
    }).filter(Boolean),
    historique_statuts: d.historique_statuts ?? [],
  };
}

/* ---------- Visibilité serveur ---------- */

function documentVisible(d, utilisateur) {
  if (!utilisateur) return false;
  if (d.id_auteur === utilisateur.id) return true;
  if (d.statut === 'VALIDE' || d.statut === 'ARCHIVE') {
    switch (d.visibilite) {
      case 'PUBLIC': return true;
      case 'DEPARTEMENT': return d.id_departement != null;
      case 'FILIERE': case 'PROMOTION': return true; // démonstration : toute l'école voit
      case 'RESTREINT': return (d.destinataires ?? []).includes(utilisateur.id);
      default: return false;
    }
  }
  // EN_ATTENTE / REJETE : auteur et modérateurs du périmètre
  if (utilisateur.role === 'MODERATEUR' || utilisateur.role === 'ADMINISTRATEUR') return true;
  return false;
}

function versionVisible(v, utilisateur) {
  const doc = dbDocuments.find((d) => d.id === v.id_document);
  if (!doc) return false;
  if (doc.id_auteur === utilisateur.id || v.id_auteur === utilisateur.id) return true;
  if (utilisateur.role === 'MODERATEUR' || utilisateur.role === 'ADMINISTRATEUR') return true;
  return documentVisible(doc, utilisateur);
}

function notifierDestinataires(d, type, contenu, lien) {
  const cibles = d.id_auteur != null ? [d.id_auteur] : [];
  if (d.visibilite === 'PROMOTION' || d.visibilite === 'FILIERE') {
    const promo = db.promotions.find((p) => p.id === d.id_promotion);
    if (promo) {
      dbUtilisateurs.forEach((u) => {
        if (u.id_promotion === promo.id && u.id !== d.id_auteur) cibles.push(u.id);
      });
    }
  }
  cibles.forEach((id) => {
    dbNotifications.unshift({
      id: 300 + Math.floor(Math.random() * 6000), type, contenu, date_envoi: new Date().toISOString(),
      lu: false, lien, id_destinataire: id,
    });
  });
}

function journaliser(action, cibleType, cibleId, idUtilisateur, details) {
  dbJournal.unshift({
    id: 1600 + Math.floor(Math.random() * 400),
    action, cible_type: cibleType, cible_id: cibleId,
    id_utilisateur: idUtilisateur, date_action: new Date().toISOString(), details,
  });
}

async function calculerSha256(octets) {
  const empreinte = await crypto.subtle.digest('SHA-256', octets);
  return Array.from(new Uint8Array(empreinte)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const handlersDocuments = [
  // GET /documents
  http.get(`${BASE}/documents`, async ({ request }) => {
    await attente(260);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const url = new URL(request.url);
    const params = url.searchParams;

    const estModerateur = ['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role);
    const auteurMoi = params.get('auteur') === 'moi';
    const statut = params.get('statut');
    if (statut && !estModerateur && !auteurMoi) {
      return echec(403, 'PERMISSION_REFUSEE', "Le filtre par statut est réservé aux modérateurs et administrateurs.");
    }

    let liste = dbDocuments.filter((d) => documentVisible(d, utilisateur));
    if (auteurMoi) liste = dbDocuments.filter((d) => d.id_auteur === utilisateur.id);
    if (statut) liste = liste.filter((d) => d.statut === statut);

    const q = params.get('q');
    if (q) {
      const terme = q.toLowerCase();
      liste = liste.filter((d) => d.titre.toLowerCase().includes(terme) || (d.description ?? '').toLowerCase().includes(terme));
    }
    const filtresNum = { id_type: params.get('id_type'), id_departement: params.get('id_departement'), id_promotion: params.get('id_promotion'), id_module: params.get('id_module') };
    for (const [cle, valeur] of Object.entries(filtresNum)) {
      if (valeur != null && valeur !== '') {
        liste = liste.filter((d) => {
          if (cle === 'id_departement') {
            const promo = db.promotions.find((p) => p.id === d.id_promotion);
            const filiere = promo ? db.filieres.find((f) => f.id === promo.id_filiere) : null;
            return (d.id_departement ?? filiere?.id_departement) === Number(valeur);
          }
          return d[cle] === Number(valeur);
        });
      }
    }
    if (params.get('id_filiere')) {
      const filiereCible = Number(params.get('id_filiere'));
      liste = liste.filter((d) => {
        const promo = db.promotions.find((p) => p.id === d.id_promotion);
        return promo && promo.id_filiere === filiereCible;
      });
    }
    const annee = params.get('annee_academique');
    if (annee) liste = liste.filter((d) => d.annee_academique === annee);
    const origine = params.get('origine');
    if (origine) liste = liste.filter((d) => d.origine === origine);

    // tri normatif (§2.5)
    const tri = params.get('tri') ?? 'recent';
    if (tri === 'ancien') liste = [...liste].sort((a, b) => a.date_creation.localeCompare(b.date_creation));
    else if (tri === 'titre') liste = [...liste].sort((a, b) => a.titre.localeCompare(b.titre));
    else liste = [...liste].sort((a, b) => b.date_creation.localeCompare(a.date_creation)); // recent / pertinence

    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map(documentResume), page.meta);
  }),

  // POST /documents (multipart)
  http.post(`${BASE}/documents`, async ({ request }) => {
    await attente(700);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const fd = await request.formData();
    const fichier = fd.get('fichier');
    if (!(fichier instanceof File)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { fichier: ['Fichier manquant.'] });
    }
    if (fichier.size > TAILLE_MAX) {
      return echec(413, 'FICHIER_TROP_GRAND', 'Le fichier dépasse la taille maximale autorisée (18 Mo).');
    }
    const ext = (fichier.name.split('.').pop() ?? '').toLowerCase();
    const extensionConnue = db.extensions.find((e) => e.code === ext);
    if (!extensionConnue) {
      return echec(415, 'EXTENSION_REFUSEE', `L'extension « .${ext} » n'est pas autorisée pour ce type de document.`);
    }

    const octets = new Uint8Array(await fichier.arrayBuffer());
    const sha = await calculerSha256(octets);
    const doublon = dbVersions.find((v) => v.hash_sha256 === sha && v.id_auteur === utilisateur.id);
    if (doublon) {
      return echec(409, 'CONFLIT', 'Un document identique existe déjà dans vos dépôts.', {
        fichier: ['Empreinte SHA-256 identique à un document déjà déposé par vous.'],
      }, 'DOUBLON_FICHIER');
    }

    const idDoc = 200 + Math.floor(Math.random() * 2000);
    const idVersion = 300 + Math.floor(Math.random() * 2000);
    const enseignantPlus = ['ENSEIGNANT', 'MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role);
    const dateMaintenant = new Date().toISOString();

    const version = {
      id: idVersion, numero_version: 1, id_document: idDoc, id_auteur: utilisateur.id,
      statut: enseignantPlus ? 'VALIDE' : 'EN_ATTENTE', taille_octets: fichier.size,
      hash_sha256: sha, commentaire: fd.get('commentaire_version') ?? 'Dépôt initial',
      date_depot: dateMaintenant, date_expiration_rejet: null,
    };
    const destinataires = fd.get('destinataires')
      ? String(fd.get('destinataires')).split(',').map((x) => {
          const v = x.trim();
          const parEmail = dbUtilisateurs.find((u) => u.email.toLowerCase() === v.toLowerCase());
          const parMatricule = dbUtilisateurs.find((u) => u.matricule === v);
          if (parEmail?.id) return parEmail.id;
          if (parMatricule?.id) return parMatricule.id;
          if (/^\d+$/.test(v)) return Number(v);
          return null;
        }).filter(Boolean)
      : [];

    const document = {
      id: idDoc, titre: String(fd.get('titre') ?? 'Document sans titre'),
      description: String(fd.get('description') ?? ''),
      statut: version.statut, visibilite: String(fd.get('visibilite') ?? 'PROMOTION'),
      origine: 'IMPORT', annee_academique: String(fd.get('annee_academique') ?? '2026-2027'),
      id_type: Number(fd.get('id_type') ?? 8), id_auteur: utilisateur.id,
      id_promotion: fd.get('id_promotion') ? Number(fd.get('id_promotion')) : null,
      id_module: fd.get('id_module') ? Number(fd.get('id_module')) : null,
      id_departement: fd.get('id_departement') ? Number(fd.get('id_departement')) : null,
      id_version_courante: idVersion, date_expiration_rejet: null,
      nombre_rejets_consecutifs: 0, destinataires,
      date_creation: dateMaintenant, date_mise_a_jour: dateMaintenant,
      historique_statuts: [{ statut: version.statut, motif: null, date: dateMaintenant, auteur: { id: utilisateur.id, nom: utilisateur.nom, prenom: utilisateur.prenom } }],
    };
    dbVersions.push(version);
    dbDocuments.unshift(document);
    journaliser('DOCUMENT_DEPOT', 'DOCUMENT', idDoc, utilisateur.id, `version=1 ; visibilite=${document.visibilite}`);

    if (!enseignantPlus) {
      // notification aux modérateurs du périmètre (FILIERE / DEPARTEMENT — A7)
      const promo = db.promotions.find((p) => p.id === document.id_promotion);
      const filiere = promo ? db.filieres.find((f) => f.id === promo.id_filiere) : null;
      dbNotifications.unshift({
        id: 300 + Math.floor(Math.random() * 6000), type: 'NOUVEAU_DOCUMENT',
        contenu: `Nouveau dépôt à examiner : « ${document.titre} ».`,
        date_envoi: dateMaintenant, lu: false, lien: '/validation', id_destinataire: 3,
      });
    }
    notifierDestinataires(document, 'DEPOT_VALIDE', `Votre document « ${document.titre} » a été déposé.`, `/documents/${idDoc}`);

    return HttpResponse.json({ succes: true, donnees: documentDetail(document) }, { status: 201 });
  }),

  // GET /documents/{id}
  http.get(`${BASE}/documents/:id`, async ({ request, params }) => {
    await attente(220);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const document = dbDocuments.find((d) => d.id === Number(params.id));
    if (!document || !documentVisible(document, utilisateur)) {
      return echec(404, 'INTROUVABLE', 'Document introuvable ou non visible.');
    }
    return reussir(documentDetail(document));
  }),

  // PATCH /documents/{id}
  http.patch(`${BASE}/documents/:id`, async ({ request, params }) => {
    await attente(320);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const document = dbDocuments.find((d) => d.id === Number(params.id));
    if (!document) return echec(404, 'INTROUVABLE', 'Document introuvable.');
    const estAuteur = document.id_auteur === utilisateur.id;
    const estAdmin = utilisateur.role === 'ADMINISTRATEUR';
    const scanAutorise = document.origine === 'SCAN' && ['EN_ATTENTE', 'VALIDE'].includes(document.statut);
    if (!(estAdmin || (estAuteur && (document.statut === 'EN_ATTENTE' || scanAutorise)))) {
      return echec(403, 'PERMISSION_REFUSEE', 'Vous ne pouvez modifier ce document que s\'il est en attente de validation.');
    }
    const corps = await request.json();
    if (corps.titre != null) document.titre = corps.titre;
    if (corps.description != null) document.description = corps.description;
    if (corps.id_type != null) document.id_type = Number(corps.id_type);
    if (corps.visibilite != null) {
      if (document.statut === 'VALIDE' && document.origine === 'SCAN') {
        // A5 : visibilité restrictive uniquement, tracée au journal
        journaliser('DOCUMENT_MODIF', 'DOCUMENT', document.id, utilisateur.id, `visibilite restrictive=${corps.visibilite}`);
      }
      document.visibilite = corps.visibilite;
    }
    if (corps.id_module !== undefined) document.id_module = corps.id_module ? Number(corps.id_module) : null;
    document.date_mise_a_jour = new Date().toISOString();
    return reussir(documentDetail(document));
  }),

  // DELETE /documents/{id}
  http.delete(`${BASE}/documents/:id`, async ({ request, params }) => {
    await attente(300);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') return echec(403, 'PERMISSION_REFUSEE', 'Suppression réservée à l\'administrateur.');
    const index = dbDocuments.findIndex((d) => d.id === Number(params.id));
    if (index === -1) return echec(404, 'INTROUVABLE', 'Document introuvable.');
    const [document] = dbDocuments.splice(index, 1);
    journaliser('DOCUMENT_SUPPRESSION', 'DOCUMENT', document.id, utilisateur.id, 'fichiers inclus');
    return reussir({ message: 'Document supprimé définitivement.' });
  }),

  // GET /documents/{id}/versions
  http.get(`${BASE}/documents/:id/versions`, async ({ request, params }) => {
    await attente(240);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const document = dbDocuments.find((d) => d.id === Number(params.id));
    if (!document || !documentVisible(document, utilisateur)) {
      return echec(404, 'INTROUVABLE', 'Document introuvable ou non visible.');
    }
    const url = new URL(request.url);
    const tri = url.searchParams.get('tri') ?? 'ancien';
    let liste = dbVersions.filter((v) => v.id_document === document.id);
    liste = tri === 'recent'
      ? [...liste].sort((a, b) => b.numero_version - a.numero_version)
      : [...liste].sort((a, b) => a.numero_version - b.numero_version);
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map((v) => ({
      ...v,
      auteur: (() => {
        const u = dbUtilisateurs.find((x) => x.id === v.id_auteur);
        return u ? { id: u.id, nom: u.nom, prenom: u.prenom } : null;
      })(),
    })), page.meta);
  }),

  // POST /documents/{id}/versions (A4)
  http.post(`${BASE}/documents/:id/versions`, async ({ request, params }) => {
    await attente(650);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const document = dbDocuments.find((d) => d.id === Number(params.id));
    if (!document) return echec(404, 'INTROUVABLE', 'Document introuvable.');
    if (document.id_auteur !== utilisateur.id) {
      return echec(403, 'PERMISSION_REFUSEE', 'Seul l\'auteur peut soumettre une nouvelle version.');
    }
    if (document.nombre_rejets_consecutifs >= 3) {
      return echec(409, 'CONFLIT', 'Redépôt fermé : trois rejets consécutifs ont été prononcés sur ce document.', {}, 'REDEPOT_FERME');
    }
    const fd = await request.formData();
    const fichier = fd.get('fichier');
    if (!(fichier instanceof File)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { fichier: ['Fichier manquant.'] });
    }
    if (fichier.size > TAILLE_MAX) {
      return echec(413, 'FICHIER_TROP_GRAND', 'Le fichier dépasse la taille maximale autorisée (18 Mo).');
    }
    const sha = await calculerSha256(new Uint8Array(await fichier.arrayBuffer()));
    const numero = Math.max(...dbVersions.filter((v) => v.id_document === document.id).map((v) => v.numero_version)) + 1;
    const dateMaintenant = new Date().toISOString();
    const version = {
      id: 300 + Math.floor(Math.random() * 2000), numero_version: numero,
      id_document: document.id, id_auteur: utilisateur.id,
      statut: 'EN_ATTENTE', taille_octets: fichier.size, hash_sha256: sha,
      commentaire: String(fd.get('commentaire_version') ?? ''), date_depot: dateMaintenant,
      date_expiration_rejet: null,
    };
    dbVersions.push(version);
    if (document.statut === 'REJETE') {
      // la fenêtre s'annule : le document repasse en attente (A4)
      document.statut = 'EN_ATTENTE';
      document.date_expiration_rejet = null;
    }
    document.date_mise_a_jour = dateMaintenant;
    journaliser('DOCUMENT_NOUVELLE_VERSION', 'VERSION_DOCUMENT', version.id, utilisateur.id, `version=${numero} ; document=${document.id}`);
    dbNotifications.unshift({
      id: 300 + Math.floor(Math.random() * 6000), type: 'NOUVEAU_DOCUMENT',
      contenu: `Nouveau dépôt à examiner : « ${document.titre} » (version ${numero}).`,
      date_envoi: dateMaintenant, lu: false, lien: '/validation', id_destinataire: 3,
    });
    return HttpResponse.json({ succes: true, donnees: { ...version, statut: version.statut } }, { status: 201 });
  }),

  // GET /versions/{id}
  http.get(`${BASE}/versions/:id`, async ({ request, params }) => {
    await attente(200);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const version = dbVersions.find((v) => v.id === Number(params.id));
    if (!version || !versionVisible(version, utilisateur)) return echec(404, 'INTROUVABLE', 'Version introuvable.');
    const u = dbUtilisateurs.find((x) => x.id === version.id_auteur);
    return reussir({ ...version, auteur: u ? { id: u.id, nom: u.nom, prenom: u.prenom } : null });
  }),

  // GET /versions/{id}/telechargement (B3)
  http.get(`${BASE}/versions/:id/telechargement`, async ({ request, params }) => {
    await attente(300);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const version = dbVersions.find((v) => v.id === Number(params.id));
    if (!version || !versionVisible(version, utilisateur)) return echec(404, 'INTROUVABLE', 'Version introuvable.');
    journaliser('FICHIER_TELECHARGEMENT', 'VERSION_DOCUMENT', version.id, utilisateur.id, 'téléchargement via URL signée');
    return reussir({
      url: `/mock-fichiers/${version.id}.pdf`,
      expire_le: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
  }),

  // GET /versions/{id}/apercu (B3)
  http.get(`${BASE}/versions/:id/apercu`, async ({ request, params }) => {
    await attente(300);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const version = dbVersions.find((v) => v.id === Number(params.id));
    if (!version || !versionVisible(version, utilisateur)) return echec(404, 'INTROUVABLE', 'Version introuvable.');
    return reussir({
      url: `/mock-fichiers/${version.id}.pdf`,
      expire_le: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    });
  }),

  // GET /documents/{id}/commentaires
  http.get(`${BASE}/documents/:id/commentaires`, async ({ request, params }) => {
    await attente(220);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const document = dbDocuments.find((d) => d.id === Number(params.id));
    if (!document || !documentVisible(document, utilisateur)) {
      return echec(404, 'INTROUVABLE', 'Document introuvable ou non visible.');
    }
    const liste = dbCommentaires
      .filter((c) => c.id_document === document.id && c.statut_moderation === 'VALIDE')
      .sort((a, b) => b.date_depot.localeCompare(a.date_depot));
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map((c) => ({
      ...c,
      auteur: (() => {
        const u = dbUtilisateurs.find((x) => x.id === c.id_auteur);
        return u ? { id: u.id, nom: u.nom, prenom: u.prenom } : null;
      })(),
    })), page.meta);
  }),

  // POST /documents/{id}/commentaires
  http.post(`${BASE}/documents/:id/commentaires`, async ({ request, params }) => {
    await attente(350);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const document = dbDocuments.find((d) => d.id === Number(params.id));
    if (!document || !documentVisible(document, utilisateur)) {
      return echec(404, 'INTROUVABLE', 'Document introuvable ou non visible.');
    }
    const { contenu } = await request.json();
    if (!contenu || contenu.length < 2 || contenu.length > 2000) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { contenu: ['Le commentaire doit compter entre 2 et 2000 caractères.'] });
    }
    const commentaire = {
      id: 50 + Math.floor(Math.random() * 5000), id_document: document.id, id_auteur: utilisateur.id,
      contenu, date_depot: new Date().toISOString(), statut_moderation: 'EN_ATTENTE',
    };
    dbCommentaires.push(commentaire);
    return HttpResponse.json({ succes: true, donnees: { ...commentaire, message: 'Commentaire envoyé — soumis à modération avant affichage.' } }, { status: 201 });
  }),

  // POST /documents/{id}/archivage
  http.post(`${BASE}/documents/:id/archivage`, async ({ request, params }) => {
    await attente(280);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'Archivage réservé aux modérateurs du périmètre et administrateurs.');
    }
    const document = dbDocuments.find((d) => d.id === Number(params.id));
    if (!document) return echec(404, 'INTROUVABLE', 'Document introuvable.');
    document.statut = 'ARCHIVE';
    document.date_mise_a_jour = new Date().toISOString();
    journaliser('DOCUMENT_ARCHIVAGE', 'DOCUMENT', document.id, utilisateur.id, '');
    return reussir(documentDetail(document));
  }),

  // Fichiers PDF de démonstration (URL signée simulée)
  http.get('*/mock-fichiers/:nom', async ({ params }) => {
    await attente(160);
    const nom = String(params.nom);
    const idVersion = Number(nom.replace(/\D/g, ''));
    const version = dbVersions.find((v) => v.id === idVersion);
    const cleDoc = version ? String(version.id_document) : null;
    const b64 = (cleDoc && FICHIERS_PDF[cleDoc]) || FICHIERS_PDF.genere;
    const octets = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new HttpResponse(octets, {
      headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline' },
    });
  }),
];

function dDepartementId(doc) {
  const promo = db.promotions.find((p) => p.id === doc.id_promotion);
  const filiere = promo ? db.filieres.find((f) => f.id === promo.id_filiere) : null;
  return doc.id_departement ?? filiere?.id_departement ?? null;
}
