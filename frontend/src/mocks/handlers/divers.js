// Handlers MSW — Notifications (§3.7), Annonces (§3.8), Modération
// (§3.9), Utilisateurs (§3.2), Journal (§3.10) et Santé (§3.11).
import { http, HttpResponse } from 'msw';
import { BASE, attente, reussir, echec, paginer, utilisateurCourant } from '../utiles';
import {
  db, dbDocuments, dbNotifications, dbAnnonces, dbAvertissements, dbRequetes,
  dbPerimetres, dbJournal, dbUtilisateurs, dbCommentaires, refreshSessions,
} from '../donnees';
import { documentResume } from './documents';

function journaliser(action, cibleType, cibleId, idUtilisateur, details) {
  dbJournal.unshift({
    id: 1600 + Math.floor(Math.random() * 400),
    action, cible_type: cibleType, cible_id: cibleId,
    id_utilisateur: idUtilisateur, date_action: new Date().toISOString(), details,
  });
}

function nom(u) { return u ? { id: u.id, nom: u.nom, prenom: u.prenom } : null; }
function utilisateurPar(id) { return dbUtilisateurs.find((x) => x.id === id); }

export const handlersDivers = [
  /* ---------- Notifications (§3.7) ---------- */
  http.get(`${BASE}/notifications`, async ({ request }) => {
    await attente(220);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const url = new URL(request.url);
    const lu = url.searchParams.get('lu');
    let liste = dbNotifications.filter((n) => n.id_destinataire === utilisateur.id);
    if (lu === 'true') liste = liste.filter((n) => n.lu);
    if (lu === 'false') liste = liste.filter((n) => !n.lu);
    liste = [...liste].sort((a, b) => b.date_envoi.localeCompare(a.date_envoi)); // tri recent (§2.5)
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste, page.meta);
  }),

  http.post(`${BASE}/notifications/:id/lecture`, async ({ request, params }) => {
    await attente(180);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const notification = dbNotifications.find((n) => n.id === Number(params.id) && n.id_destinataire === utilisateur.id);
    if (!notification) return echec(404, 'INTROUVABLE', 'Notification introuvable.');
    notification.lu = true;
    return reussir({ ...notification });
  }),

  http.post(`${BASE}/notifications/lecture-totale`, async ({ request }) => {
    await attente(250);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    dbNotifications.forEach((n) => { if (n.id_destinataire === utilisateur.id) n.lu = true; });
    return reussir({ message: 'Toutes les notifications ont été marquées comme lues.' });
  }),

  /* ---------- Annonces (§3.8) ---------- */
  http.get(`${BASE}/annonces`, async ({ request }) => {
    await attente(230);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const promotionUtilisateur = db.promotions.find((p) => p.id === utilisateur.id_promotion);
    const filiereUtilisateur = promotionUtilisateur?.id_filiere;
    const departementUtilisateur = (() => {
      const filiere = db.filieres.find((f) => f.id === filiereUtilisateur);
      return filiere?.id_departement ?? utilisateur.id_departement ?? null;
    })();

    let liste = dbAnnonces.filter((a) => {
      if (a.type_cible === 'PUBLIC') return true;
      if (a.type_cible === 'PROMOTION') return a.id_cible === promotionUtilisateur?.id;
      if (a.type_cible === 'FILIERE') return a.id_cible === filiereUtilisateur;
      if (a.type_cible === 'DEPARTEMENT') return a.id_cible === departementUtilisateur;
      return false;
    });
    liste = [...liste].sort((a, b) => b.date_publication.localeCompare(a.date_publication)); // recent (§2.5)
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map((a) => ({ ...a, auteur: nom(utilisateurPar(a.id_auteur)) })), page.meta);
  }),

  http.post(`${BASE}/annonces`, async ({ request }) => {
    await attente(480);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (!['MODERATEUR', 'ENSEIGNANT', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'Publication réservée aux modérateurs, enseignants et administrateurs.');
    }
    const corps = await request.json();
    if (!corps.titre || !corps.contenu) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { titre: ['Titre et contenu requis.'] });
    }
    if (!['PUBLIC', 'PROMOTION', 'FILIERE', 'DEPARTEMENT'].includes(corps.type_cible)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { type_cible: ['Cible non autorisée (A6).'] });
    }
    if (corps.type_cible !== 'PUBLIC' && !corps.id_cible) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { id_cible: ['Identifiant de la cible requis.'] });
    }
    // Modérateur : cibles dans son périmètre uniquement (403 sinon)
    if (utilisateur.role === 'MODERATEUR' && corps.type_cible !== 'PUBLIC') {
      const autorisee = dbPerimetres.some((p) =>
        p.id_utilisateur === utilisateur.id
        && ((p.type_perimetre === 'FILIERE' && corps.type_cible === 'FILIERE' && p.id_cible === corps.id_cible)
          || (p.type_perimetre === 'DEPARTEMENT' && corps.type_cible === 'DEPARTEMENT' && p.id_cible === corps.id_cible)));
      if (!autorisee) {
        return echec(403, 'PERMISSION_REFUSEE', 'Cette cible est hors de votre périmètre de modération.');
      }
    }
    const annonce = {
      id: 30 + Math.floor(Math.random() * 2000), titre: corps.titre, contenu: corps.contenu,
      date_publication: new Date().toISOString(), id_auteur: utilisateur.id,
      type_cible: corps.type_cible, id_cible: corps.type_cible === 'PUBLIC' ? null : Number(corps.id_cible),
    };
    dbAnnonces.unshift(annonce);
    journaliser('ANNONCE_PUBLICATION', 'ANNONCE', annonce.id, utilisateur.id, `cible=${corps.type_cible}:${corps.id_cible ?? '-'}`);
    // notification du groupe cible (in-app)
    dbUtilisateurs.forEach((u) => {
      if (u.id === utilisateur.id) return;
      dbNotifications.unshift({
        id: 300 + Math.floor(Math.random() * 6000), type: 'ANNONCE',
        contenu: `Nouvelle annonce : « ${annonce.titre} ».`, date_envoi: annonce.date_publication,
        lu: false, lien: '/annonces', id_destinataire: u.id,
      });
    });
    return HttpResponse.json({ succes: true, donnees: { ...annonce, auteur: nom(utilisateur) } }, { status: 201 });
  }),

  http.delete(`${BASE}/annonces/:id`, async ({ request, params }) => {
    await attente(300);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const index = dbAnnonces.findIndex((a) => a.id === Number(params.id));
    if (index === -1) return echec(404, 'INTROUVABLE', 'Annonce introuvable.');
    const annonce = dbAnnonces[index];
    if (utilisateur.role !== 'ADMINISTRATEUR' && annonce.id_auteur !== utilisateur.id) {
      return echec(403, 'PERMISSION_REFUSEE', 'Suppression réservée à l\'administrateur ou à l\'auteur.');
    }
    dbAnnonces.splice(index, 1);
    return reussir({ message: 'Annonce supprimée.' });
  }),

  /* ---------- Modération (§3.9) ---------- */
  http.post(`${BASE}/moderation/avertissements`, async ({ request }) => {
    await attente(420);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'Avertissement réservé aux modérateurs.');
    }
    const corps = await request.json();
    const cible = utilisateurPar(Number(corps.id_utilisateur));
    if (!cible) return echec(404, 'INTROUVABLE', 'Utilisateur introuvable.');
    const avertissement = {
      id: 10 + Math.floor(Math.random() * 2000), id_utilisateur: cible.id, id_emetteur: utilisateur.id,
      motif: corps.motif, date_avertissement: new Date().toISOString(),
    };
    dbAvertissements.push(avertissement);
    journaliser('AVERTISSEMENT', 'UTILISATEUR', cible.id, utilisateur.id, `motif=${corps.motif}`);
    const compteur = dbAvertissements.filter((a) => a.id_utilisateur === cible.id).length;
    let compteSuspendu = false;
    if (compteur >= 3) {
      cible.statut_compte = 'SUSPENDU';
      compteSuspendu = true;
      journaliser('UTILISATEUR_MODIF', 'UTILISATEUR', cible.id, utilisateur.id, 'statut=SUSPENDU ; 3e avertissement');
      refreshSessions.forEach((idUtilisateur, jeton) => {
        if (idUtilisateur === cible.id) refreshSessions.delete(jeton);
      });
      dbNotifications.unshift({
        id: 300 + Math.floor(Math.random() * 6000), type: 'COMPTE_SUSPENDU',
        contenu: 'Votre compte a été suspendu après trois avertissements.', date_envoi: new Date().toISOString(),
        lu: false, lien: null, id_destinataire: cible.id,
      });
    } else {
      dbNotifications.unshift({
        id: 300 + Math.floor(Math.random() * 6000), type: 'AVERTISSEMENT',
        contenu: `Avertissement : ${corps.motif}`, date_envoi: new Date().toISOString(),
        lu: false, lien: '/profil', id_destinataire: cible.id,
      });
    }
    return HttpResponse.json({
      succes: true,
      donnees: {
        avertissement: { ...avertissement, utilisateur: nom(cible), emetteur: nom(utilisateur) },
        compteur_avertissements: compteur, compte_suspendu: compteSuspendu,
      },
    }, { status: 201 });
  }),

  http.get(`${BASE}/moderation/commentaires`, async ({ request }) => {
    await attente(260);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'File des commentaires réservée aux modérateurs.');
    }
    let liste = dbCommentaires.filter((c) => c.statut_moderation === 'EN_ATTENTE');
    liste = [...liste].sort((a, b) => a.date_depot.localeCompare(b.date_depot)); // ancien d'abord (§2.5)
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map((c) => ({
      ...c,
      auteur: nom(utilisateurPar(c.id_auteur)),
      document: (() => {
        const d = dbDocuments.find((x) => x.id === c.id_document);
        return d ? { id: d.id, titre: d.titre } : null;
      })(),
    })), page.meta);
  }),

  http.post(`${BASE}/commentaires/:id/decision`, async ({ request, params }) => {
    await attente(360);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'Décision réservée aux modérateurs du périmètre.');
    }
    const commentaire = dbCommentaires.find((c) => c.id === Number(params.id));
    if (!commentaire) return echec(404, 'INTROUVABLE', 'Commentaire introuvable.');
    const corps = await request.json();
    if (!['VALIDE', 'REJETE'].includes(corps.decision)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { decision: ['VALIDE ou REJETE attendu.'] });
    }
    commentaire.statut_moderation = corps.decision;
    journaliser('COMMENTAIRE_DECISION', 'COMMENTAIRE', commentaire.id, utilisateur.id, `décision=${corps.decision}`);
    dbNotifications.unshift({
      id: 300 + Math.floor(Math.random() * 6000), type: corps.decision === 'VALIDE' ? 'DEPOT_VALIDE' : 'DEPOT_REJETE',
      contenu: corps.decision === 'VALIDE'
        ? 'Votre commentaire a été approuvé et est désormais visible.'
        : `Votre commentaire a été masqué après modération${corps.motif ? ` : ${corps.motif}` : '.'}`,
      date_envoi: new Date().toISOString(), lu: false, lien: `/documents/${commentaire.id_document}`,
      id_destinataire: commentaire.id_auteur,
    });
    return reussir({ ...commentaire, auteur: nom(utilisateurPar(commentaire.id_auteur)) });
  }),

  http.get(`${BASE}/moderation/requetes`, async ({ request }) => {
    await attente(260);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Requêtes réservées à l\'administrateur.');
    }
    const url = new URL(request.url);
    const statut = url.searchParams.get('statut');
    let liste = dbRequetes;
    if (statut) liste = liste.filter((r) => r.statut === statut);
    liste = [...liste].sort((a, b) => b.date_creation.localeCompare(a.date_creation));
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map((r) => ({
      ...r,
      moderateur: nom(utilisateurPar(r.id_moderateur)),
      document: (() => {
        const d = dbDocuments.find((x) => x.id === r.id_document);
        return d ? { id: d.id, titre: d.titre } : null;
      })(),
      utilisateur_cible: nom(utilisateurPar(r.id_utilisateur_cible)),
    })), page.meta);
  }),

  http.post(`${BASE}/moderation/requetes`, async ({ request }) => {
    await attente(420);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const corps = await request.json();
    if (!['SUPPRESSION_DOCUMENT', 'SUPPRESSION_COMPTE', 'CONTESTATION_REJET'].includes(corps.type)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { type: ['Type de requête inconnu.'] });
    }
    const dateMaintenant = new Date().toISOString();
    if (corps.type === 'CONTESTATION_REJET') {
      const document = dbDocuments.find((d) => d.id === Number(corps.id_document));
      if (!document || document.id_auteur !== utilisateur.id) {
        return echec(404, 'INTROUVABLE', 'Document introuvable.');
      }
      if (document.statut !== 'REJETE') {
        return echec(400, 'VALIDATION_ERREUR', 'Ce document n\'est pas dans une fenêtre de contestation.');
      }
      const echeance = document.date_expiration_rejet ? new Date(document.date_expiration_rejet).getTime() : 0;
      if (Date.now() > echeance) {
        return echec(409, 'CONFLIT', 'Délai de contestation dépassé (48 heures).', {}, 'DELAI_DEPASSE');
      }
      const requete = {
        id: 40 + Math.floor(Math.random() * 2000), type: 'CONTESTATION_REJET',
        motif: corps.motif, statut: 'EN_ATTENTE', decision_admin: null,
        date_creation: dateMaintenant, id_moderateur: null,
        id_document: document.id, id_utilisateur_cible: null,
      };
      dbRequetes.unshift(requete);
      journaliser('CONTESTATION_REJET', 'REQUETE_MODERATEUR', requete.id, utilisateur.id, `document=${document.id}`);
      return HttpResponse.json({ succes: true, donnees: { ...requete, message: 'Requête transmise à l\'administrateur.' } }, { status: 201 });
    }
    if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'Requête réservée aux modérateurs.');
    }
    const requete = {
      id: 40 + Math.floor(Math.random() * 2000), type: corps.type, motif: corps.motif,
      statut: 'EN_ATTENTE', decision_admin: null, date_creation: dateMaintenant,
      id_moderateur: utilisateur.id, id_document: corps.id_document ?? null,
      id_utilisateur_cible: corps.id_utilisateur_cible ?? null,
    };
    dbRequetes.unshift(requete);
    return HttpResponse.json({ succes: true, donnees: { ...requete } }, { status: 201 });
  }),

  http.patch(`${BASE}/moderation/requetes/:id`, async ({ request, params }) => {
    await attente(480);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Décision réservée à l\'administrateur.');
    }
    const requete = dbRequetes.find((r) => r.id === Number(params.id));
    if (!requete) return echec(404, 'INTROUVABLE', 'Requête introuvable.');
    const corps = await request.json();
    if (!['VALIDE', 'REJETE'].includes(corps.decision)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { decision: ['VALIDE ou REJETE attendu.'] });
    }
    const dateMaintenant = new Date().toISOString();
    if (requete.statut !== 'EN_ATTENTE') {
      return echec(409, 'CONFLIT', 'Cette requête a déjà été traitée.', {}, 'VERSION_DEJA_TRAITEE');
    }
    requete.statut = 'TRAITEE';
    requete.decision_admin = corps.decision;

    if (corps.decision === 'VALIDE') {
      if (requete.type === 'SUPPRESSION_DOCUMENT' && requete.id_document) {
        const docs = dbDocuments;
        const index = docs.findIndex((d) => d.id === requete.id_document);
        if (index !== -1) docs.splice(index, 1);
        journaliser('DOCUMENT_SUPPRESSION', 'DOCUMENT', requete.id_document, utilisateur.id, `suite requête #${requete.id}`);
      }
      if (requete.type === 'SUPPRESSION_COMPTE' && requete.id_utilisateur_cible) {
        const cible = utilisateurPar(requete.id_utilisateur_cible);
        if (cible) {
          cible.statut_compte = 'SUSPENDU';
          journaliser('UTILISATEUR_MODIF', 'UTILISATEUR', cible.id, utilisateur.id, 'statut=SUSPENDU (suppression demandée)');
        }
      }
      if (requete.type === 'CONTESTATION_REJET' && requete.id_document) {
        const document = dbDocuments.find((d) => d.id === requete.id_document);
        if (document) {
          document.statut = 'EN_ATTENTE';
          document.date_expiration_rejet = null;
          document.date_mise_a_jour = dateMaintenant;
          journaliser('VERSION_DECISION', 'DOCUMENT', document.id, utilisateur.id, 'contestation recevable : retour EN_ATTENTE');
          dbNotifications.unshift({
            id: 300 + Math.floor(Math.random() * 6000), type: 'CONTESTATION',
            contenu: `Votre contestation du document « ${document.titre} » a été acceptée : le document repasse en cours d'examen.`,
            date_envoi: dateMaintenant, lu: false, lien: `/documents/${document.id}`, id_destinataire: document.id_auteur,
          });
        }
      }
    }
    if (corps.decision === 'REJETE' && requete.type === 'CONTESTATION_REJET' && requete.id_document) {
      const document = dbDocuments.find((d) => d.id === requete.id_document);
      if (document) {
        dbNotifications.unshift({
          id: 300 + Math.floor(Math.random() * 6000), type: 'CONTESTATION',
          contenu: `Votre contestation du document « ${document.titre} » a été refusée${corps.commentaire ? ` : ${corps.commentaire}` : '.'}`,
          date_envoi: dateMaintenant, lu: false, lien: `/documents/${document.id}`, id_destinataire: document.id_auteur,
        });
      }
    }
    return reussir({
      ...requete,
      moderateur: nom(utilisateurPar(requete.id_moderateur)),
      document: (() => {
        const d = dbDocuments.find((x) => x.id === requete.id_document);
        return d ? { id: d.id, titre: d.titre } : null;
      })(),
      utilisateur_cible: nom(utilisateurPar(requete.id_utilisateur_cible)),
    });
  }),

  http.get(`${BASE}/moderation/perimetres`, async ({ request }) => {
    await attente(240);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Périmètres réservés à l\'administrateur.');
    }
    const liste = [...dbPerimetres].sort((a, b) => b.date_designation.localeCompare(a.date_designation));
    const page = paginer(liste, request.url, 50);
    return reussir(page.liste.map((p) => ({
      ...p,
      utilisateur: nom(utilisateurPar(p.id_utilisateur)),
      libelle: libellePerimetre(p),
    })), page.meta);
  }),

  http.post(`${BASE}/moderation/perimetres`, async ({ request }) => {
    await attente(420);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Désignation réservée à l\'administrateur.');
    }
    const corps = await request.json();
    const cible = utilisateurPar(Number(corps.id_utilisateur));
    if (!cible) return echec(404, 'INTROUVABLE', 'Utilisateur introuvable.');
    if (!['FILIERE', 'DEPARTEMENT', 'TRONC_COMMUN'].includes(corps.type_perimetre)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { type_perimetre: ['Type de périmètre inconnu (A7).'] });
    }
    const perimetre = {
      id: 10 + Math.floor(Math.random() * 2000), id_utilisateur: cible.id,
      type_perimetre: corps.type_perimetre, id_cible: Number(corps.id_cible),
      date_designation: new Date().toISOString(),
    };
    if (cible.role === 'ETUDIANT' || cible.role === 'ENSEIGNANT') cible.role = 'MODERATEUR'; // rôle attribué si nécessaire
    dbPerimetres.push(perimetre);
    journaliser('PERIMETRE_DESIGNATION', 'PERIMETRE_MODERATEUR', perimetre.id, utilisateur.id, `utilisateur=${cible.id}`);
    return HttpResponse.json({ succes: true, donnees: { ...perimetre, utilisateur: nom(cible), libelle: libellePerimetre(perimetre) } }, { status: 201 });
  }),

  http.delete(`${BASE}/moderation/perimetres/:id`, async ({ request, params }) => {
    await attente(300);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Retrait réservé à l\'administrateur.');
    }
    const index = dbPerimetres.findIndex((p) => p.id === Number(params.id));
    if (index === -1) return echec(404, 'INTROUVABLE', 'Périmètre introuvable.');
    dbPerimetres.splice(index, 1);
    return reussir({ message: 'Périmètre retiré.' });
  }),

  /* ---------- Utilisateurs (§3.2) ---------- */
  http.get(`${BASE}/utilisateurs`, async ({ request }) => {
    await attente(260);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Gestion des comptes réservée à l\'administrateur.');
    }
    const url = new URL(request.url);
    const q = url.searchParams.get('q');
    const role = url.searchParams.get('role');
    const statut = url.searchParams.get('statut_compte');
    let liste = [...dbUtilisateurs];
    if (q) {
      const terme = q.toLowerCase();
      liste = liste.filter((u) => u.nom.toLowerCase().includes(terme) || u.email.toLowerCase().includes(terme) || u.matricule.toLowerCase().includes(terme));
    }
    if (role) liste = liste.filter((u) => u.role === role);
    if (statut) liste = liste.filter((u) => u.statut_compte === statut);
    const tri = url.searchParams.get('tri') ?? 'recent';
    liste = tri === 'nom'
      ? [...liste].sort((a, b) => a.nom.localeCompare(b.nom))
      : [...liste].sort((a, b) => b.date_creation.localeCompare(a.date_creation));
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map((u) => ({
      id: u.id, matricule: u.matricule, email: u.email, nom: u.nom, prenom: u.prenom,
      role: u.role, statut_compte: u.statut_compte, email_verifie: u.email_verifie,
      date_creation: u.date_creation, id_promotion: u.id_promotion ?? null, id_departement: u.id_departement ?? null,
    })), page.meta);
  }),

  http.get(`${BASE}/utilisateurs/:id`, async ({ request, params }) => {
    await attente(240);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Détail réservé à l\'administrateur.');
    }
    const cible = utilisateurPar(Number(params.id));
    if (!cible) return echec(404, 'INTROUVABLE', 'Utilisateur introuvable.');
    return reussir({
      id: cible.id, matricule: cible.matricule, email: cible.email, nom: cible.nom, prenom: cible.prenom,
      role: cible.role, statut_compte: cible.statut_compte, email_verifie: cible.email_verifie,
      date_creation: cible.date_creation, id_promotion: cible.id_promotion ?? null,
    });
  }),

  http.patch(`${BASE}/utilisateurs/:id`, async ({ request, params }) => {
    await attente(400);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Modification réservée à l\'administrateur.');
    }
    const cible = utilisateurPar(Number(params.id));
    if (!cible) return echec(404, 'INTROUVABLE', 'Utilisateur introuvable.');
    const corps = await request.json();
    if (corps.role && ['ETUDIANT', 'ENSEIGNANT', 'MODERATEUR', 'ADMINISTRATEUR'].includes(corps.role)) {
      cible.role = corps.role;
    }
    if (corps.statut_compte && ['ACTIF', 'SUSPENDU'].includes(corps.statut_compte)) {
      cible.statut_compte = corps.statut_compte;
      if (corps.statut_compte === 'ACTIF') {
        // réactivation : compteur d'avertissements remis à zéro (C4)
        for (let i = dbAvertissements.length - 1; i >= 0; i -= 1) {
          if (dbAvertissements[i].id_utilisateur === cible.id) dbAvertissements.splice(i, 1);
        }
      }
    }
    if (corps.id_promotion != null) cible.id_promotion = Number(corps.id_promotion); // changement de promotion (A1)
    journaliser('UTILISATEUR_MODIF', 'UTILISATEUR', cible.id, utilisateur.id,
      `role=${cible.role} ; statut=${cible.statut_compte}`);
    return reussir({
      id: cible.id, matricule: cible.matricule, email: cible.email, nom: cible.nom, prenom: cible.prenom,
      role: cible.role, statut_compte: cible.statut_compte, email_verifie: cible.email_verifie,
      date_creation: cible.date_creation,
    });
  }),

  http.delete(`${BASE}/utilisateurs/:id`, async ({ request, params }) => {
    await attente(380);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Suppression réservée à l\'administrateur.');
    }
    const index = dbUtilisateurs.findIndex((u) => u.id === Number(params.id));
    if (index === -1) return echec(404, 'INTROUVABLE', 'Utilisateur introuvable.');
    const [cible] = dbUtilisateurs.splice(index, 1);
    // anonymisation de l'auteur sur ses documents valides (D7)
    dbDocuments.forEach((d) => {
      if (d.id_auteur === cible.id) d.id_auteur = null;
    });
    journaliser('UTILISATEUR_SUPPRESSION', 'UTILISATEUR', cible.id, utilisateur.id, 'anonymisation des documents');
    return reussir({ message: 'Compte supprimé ; documents anonymisés.' });
  }),

  http.get(`${BASE}/utilisateurs/:id/avertissements`, async ({ request, params }) => {
    await attente(220);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Historique réservé à l\'administrateur.');
    }
    const liste = dbAvertissements.filter((a) => a.id_utilisateur === Number(params.id));
    const page = paginer(liste, request.url, 50);
    return reussir(page.liste.map((a) => ({ ...a, utilisateur: nom(utilisateurPar(a.id_utilisateur)), emetteur: nom(utilisateurPar(a.id_emetteur)) })), page.meta);
  }),

  /* ---------- Journal (§3.10) ---------- */
  http.get(`${BASE}/journal`, async ({ request }) => {
    await attente(280);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (utilisateur.role !== 'ADMINISTRATEUR') {
      return echec(403, 'PERMISSION_REFUSEE', 'Journal réservé à l\'administrateur.');
    }
    const url = new URL(request.url);
    let liste = [...dbJournal];
    const action = url.searchParams.get('action');
    if (action) liste = liste.filter((j) => j.action.toLowerCase().includes(action.toLowerCase()));
    const idUtilisateur = url.searchParams.get('id_utilisateur');
    if (idUtilisateur) liste = liste.filter((j) => j.id_utilisateur === Number(idUtilisateur));
    const debut = url.searchParams.get('date_debut');
    if (debut) liste = liste.filter((j) => j.date_action >= `${debut}T00:00:00Z`);
    const fin = url.searchParams.get('date_fin');
    if (fin) liste = liste.filter((j) => j.date_action <= `${fin}T23:59:59Z`);
    liste.sort((a, b) => b.date_action.localeCompare(a.date_action)); // recent (§2.5)
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map((j) => ({ ...j, utilisateur: nom(utilisateurPar(j.id_utilisateur)) })), page.meta);
  }),

  /* ---------- Santé (§3.11) ---------- */
  http.get(`${BASE}/sante`, async () => {
    await attente(120);
    return reussir({
      api: 'ok', base_de_donnees: 'ok', stockage: 'ok',
      version_api: '1.2.0', horodatage: new Date().toISOString(),
    });
  }),
];

function libellePerimetre(p) {
  if (p.type_perimetre === 'DEPARTEMENT') {
    const d = db.departements.find((x) => x.id === p.id_cible);
    return d ? d.nom : `Département #${p.id_cible}`;
  }
  const f = db.filieres.find((x) => x.id === p.id_cible);
  return f ? f.nom : `Filière #${p.id_cible}`;
}
