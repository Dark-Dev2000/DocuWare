// Handlers MSW — Validation (§3.5) et Scan/OCR (§3.6).
// Décision VALIDE : publication + notification au périmètre cible.
// Décision REJETE : fenêtre 48 h (date_expiration_rejet) + notification
// avec motif. Scan : job OCR simulé (EN_COURS → TERMINE après ~4 s).
import { http, HttpResponse } from 'msw';
import { BASE, attente, reussir, echec, paginer, utilisateurCourant } from '../utiles';
import {
  db, dbDocuments, dbVersions, dbNotifications, dbJournal, dbScanJobs, dbUtilisateurs, dbPerimetres,
} from '../donnees';
import { documentResume } from './documents';

function journaliser(action, cibleType, cibleId, idUtilisateur, details) {
  dbJournal.unshift({
    id: 1600 + Math.floor(Math.random() * 400),
    action, cible_type: cibleType, cible_id: cibleId,
    id_utilisateur: idUtilisateur, date_action: new Date().toISOString(), details,
  });
}

function itemBannette(v) {
  const document = dbDocuments.find((d) => d.id === v.id_document);
  const auteur = dbUtilisateurs.find((u) => u.id === v.id_auteur);
  return {
    id_version: v.id, date_depot: v.date_depot,
    document: document ? {
      ...documentResume(document),
    } : null,
    version: {
      id: v.id, numero_version: v.numero_version, taille_octets: v.taille_octets,
      hash_sha256: v.hash_sha256, statut: v.statut, date_depot: v.date_depot,
      commentaire: v.commentaire,
      auteur: auteur ? { id: auteur.id, nom: auteur.nom, prenom: auteur.prenom } : null,
    },
    auteur: auteur ? { id: auteur.id, nom: auteur.nom, prenom: auteur.prenom } : null,
  };
}

function versionDansPerimetre(v, utilisateur) {
  if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) return false;
  if (utilisateur.role === 'ADMINISTRATEUR') return true;
  // modérateur : périmètres FILIERE / DEPARTEMENT / TRONC_COMMUN (A7)
  const document = dbDocuments.find((d) => d.id === v.id_document);
  if (!document) return false;
  const promo = db.promotions.find((p) => p.id === document.id_promotion);
  const filiere = promo ? db.filieres.find((f) => f.id === promo.id_filiere) : null;
  for (const perimetre of dbPerimetresDe(utilisateur.id)) {
    if (perimetre.type_perimetre === 'FILIERE' && filiere?.id === perimetre.id_cible) return true;
    if (perimetre.type_perimetre === 'DEPARTEMENT'
      && (document.id_departement ?? filiere?.id_departement) === perimetre.id_cible) return true;
    if (perimetre.type_perimetre === 'TRONC_COMMUN' && filiere?.id === perimetre.id_cible
      && ['TC1', 'TC2'].includes(filiere?.type_cursus)) return true;
  }
  return false;
}

function dbPerimetresDe(idUtilisateur) {
  return dbPerimetres.filter((p) => p.id_utilisateur === idUtilisateur);
}

export const handlersValidation = [
  // GET /validation/bannette
  http.get(`${BASE}/validation/bannette`, async ({ request }) => {
    await attente(280);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'La bannette de validation est réservée aux modérateurs.');
    }
    const url = new URL(request.url);
    const statut = url.searchParams.get('statut') ?? 'EN_ATTENTE';
    const tri = url.searchParams.get('tri') ?? 'ancien';
    let liste = dbVersions.filter((v) => v.statut === statut && versionDansPerimetre(v, utilisateur));
    liste = tri === 'recent'
      ? [...liste].sort((a, b) => b.date_depot.localeCompare(a.date_depot))
      : [...liste].sort((a, b) => a.date_depot.localeCompare(b.date_depot));
    const page = paginer(liste, request.url, 20);
    return reussir(page.liste.map(itemBannette), page.meta);
  }),

  // POST /versions/{id}/decision
  http.post(`${BASE}/versions/:id/decision`, async ({ request, params }) => {
    await attente(480);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    if (!['MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role)) {
      return echec(403, 'PERMISSION_REFUSEE', 'Décision réservée aux modérateurs du périmètre.');
    }
    const version = dbVersions.find((v) => v.id === Number(params.id));
    if (!version) return echec(404, 'INTROUVABLE', 'Version introuvable.');
    if (!versionDansPerimetre(version, utilisateur)) {
      return echec(403, 'PERMISSION_REFUSEE', 'Ce document est hors de votre périmètre de modération.');
    }
    if (version.statut !== 'EN_ATTENTE') {
      return echec(409, 'CONFLIT', "Cette version a déjà fait l'objet d'une décision.", {}, 'VERSION_DEJA_TRAITEE');
    }
    const corps = await request.json();
    if (!['VALIDE', 'REJETE'].includes(corps.decision)) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { decision: ['VALIDE ou REJETE attendu.'] });
    }
    const document = dbDocuments.find((d) => d.id === version.id_document);
    const dateMaintenant = new Date().toISOString();

    if (corps.decision === 'VALIDE') {
      version.statut = 'VALIDE';
      document.statut = 'VALIDE';
      document.id_version_courante = version.id;
      document.nombre_rejets_consecutifs = 0;
      document.date_expiration_rejet = null;
      document.date_mise_a_jour = dateMaintenant;
      journaliser('VERSION_DECISION', 'VERSION_DOCUMENT', version.id, utilisateur.id, `décision=VALIDE ; document=${document.id}`);
      // notification à l'auteur + au périmètre cible (NOUVEAU_DOCUMENT)
      dbNotifications.unshift({
        id: 300 + Math.floor(Math.random() * 6000), type: 'DEPOT_VALIDE',
        contenu: `Votre document « ${document.titre} » a été validé et publié.`,
        date_envoi: dateMaintenant, lu: false, lien: `/documents/${document.id}`, id_destinataire: document.id_auteur,
      });
      if (version.numero_version > 1) {
        dbNotifications.unshift({
          id: 300 + Math.floor(Math.random() * 6000), type: 'NOUVEAU_DOCUMENT',
          contenu: `Nouvelle version publiée : « ${document.titre} » (version ${version.numero_version}).`,
          date_envoi: dateMaintenant, lu: false, lien: `/documents/${document.id}`, id_destinataire: null,
        });
      }
    } else {
      version.statut = 'REJETE';
      document.statut = 'REJETE';
      document.date_expiration_rejet = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
      document.nombre_rejets_consecutifs = (document.nombre_rejets_consecutifs ?? 0) + 1;
      document.date_mise_a_jour = dateMaintenant;
      document.historique_statuts.push({
        statut: 'REJETE', motif: corps.motif ?? null, date: dateMaintenant,
        auteur: { id: utilisateur.id, nom: utilisateur.nom, prenom: utilisateur.prenom },
      });
      journaliser('VERSION_DECISION', 'VERSION_DOCUMENT', version.id, utilisateur.id, `décision=REJETE ; document=${document.id}`);
      const limite = new Intl.DateTimeFormat('fr-FR', {
        timeZone: 'Africa/Douala', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
      }).format(new Date(document.date_expiration_rejet));
      dbNotifications.unshift({
        id: 300 + Math.floor(Math.random() * 6000), type: 'DEPOT_REJETE',
        contenu: `Votre document « ${document.titre} » a été rejeté : ${corps.motif ?? 'motif non précisé.'} Vous pouvez corriger ou contester jusqu'au ${limite} (heure de Douala).`,
        date_envoi: dateMaintenant, lu: false, lien: `/documents/${document.id}`, id_destinataire: document.id_auteur,
      });
    }
    version.date_expiration_rejet = corps.decision === 'REJETE' ? document.date_expiration_rejet : null;

    return reussir({
      validation: {
        id: 60 + Math.floor(Math.random() * 2000), decision: corps.decision,
        motif: corps.motif ?? null, date_decision: dateMaintenant,
        id_version: version.id,
        moderateur: { id: utilisateur.id, nom: utilisateur.nom, prenom: utilisateur.prenom },
      },
      document: {
        id: document.id, statut: document.statut,
        date_expiration_rejet: document.date_expiration_rejet,
        nombre_rejets_consecutifs: document.nombre_rejets_consecutifs,
      },
    });
  }),

  /* ---------- Scan et OCR (§3.6) ---------- */

  // POST /scan
  http.post(`${BASE}/scan`, async ({ request }) => {
    await attente(800);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const fd = await request.formData();
    const images = fd.getAll('images').filter((f) => f instanceof File);
    if (images.length < 1 || images.length > 20) {
      return echec(400, 'VALIDATION_ERREUR', 'Le nombre de pages doit être compris entre 1 et 20 (une photo par page).');
    }
    const total = images.reduce((somme, f) => somme + f.size, 0);
    if (total > 18 * 1024 * 1024) {
      return echec(413, 'FICHIER_TROP_GRAND', 'Le poids total du scan dépasse 18 Mo.');
    }
    const extRefusee = images.some((f) => !['image/jpeg', 'image/png'].includes(f.type));
    if (extRefusee) {
      return echec(415, 'EXTENSION_REFUSEE', 'Les images doivent être au format jpg ou png.');
    }

    const idDoc = 400 + Math.floor(Math.random() * 2000);
    const idVersion = 500 + Math.floor(Math.random() * 2000);
    const idJob = 70 + Math.floor(Math.random() * 2000);
    const dateMaintenant = new Date().toISOString();
    const enseignantPlus = ['ENSEIGNANT', 'MODERATEUR', 'ADMINISTRATEUR'].includes(utilisateur.role);

    const version = {
      id: idVersion, numero_version: 1, id_document: idDoc, id_auteur: utilisateur.id,
      statut: enseignantPlus ? 'VALIDE' : 'EN_ATTENTE', taille_octets: total,
      hash_sha256: 'scan' + '0'.repeat(24) + String(idDoc).padStart(16, '0') + String(idVersion).padStart(16, '0'),
      commentaire: 'Assemblage PDF des photos du scan', date_depot: dateMaintenant, date_expiration_rejet: null,
    };
    const titreInitial = fd.get('titre') ?? 'Document scanné';
    const document = {
      id: idDoc, titre: String(titreInitial),
      description: 'Document scanné depuis le téléphone (PDF assemblé côté serveur).',
      statut: version.statut, visibilite: String(fd.get('visibilite') ?? 'PROMOTION'),
      origine: 'SCAN', annee_academique: String(fd.get('annee_academique') ?? '2026-2027'),
      id_type: fd.get('id_type') ? Number(fd.get('id_type')) : 1,
      id_auteur: utilisateur.id,
      id_promotion: fd.get('id_promotion') ? Number(fd.get('id_promotion')) : null,
      id_module: fd.get('id_module') ? Number(fd.get('id_module')) : null,
      id_departement: utilisateur.id_departement ?? 1,
      id_version_courante: idVersion, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
      date_creation: dateMaintenant, date_mise_a_jour: dateMaintenant,
      historique_statuts: [{ statut: version.statut, motif: null, date: dateMaintenant, auteur: { id: utilisateur.id, nom: utilisateur.nom, prenom: utilisateur.prenom } }],
    };
    dbVersions.push(version);
    dbDocuments.unshift(document);
    const job = {
      id: idJob, id_document: idDoc, id_utilisateur: utilisateur.id,
      statut: 'EN_COURS', pages_total: images.length,
      texte_extrait: null, suggestions: null,
      date_creation: dateMaintenant, date_fin: null,
    };
    dbScanJobs.push(job);
    journaliser('SCAN_DEPOT', 'DOCUMENT', idDoc, utilisateur.id, `origine=SCAN ; pages=${images.length}`);

    return HttpResponse.json({
      succes: true,
      donnees: {
        document: documentResume(document),
        scan_job: { id: job.id, statut: job.statut },
      },
    }, { status: 201 });
  }),

  // GET /scan/{id} — mise à jour à la demande (B4)
  http.get(`${BASE}/scan/:id`, async ({ request, params }) => {
    await attente(280);
    const utilisateur = utilisateurCourant(request);
    if (!utilisateur) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const job = dbScanJobs.find((j) => j.id === Number(params.id));
    if (!job || job.id_utilisateur !== utilisateur.id) {
      return echec(404, 'INTROUVABLE', 'Job de scan introuvable.');
    }
    if (job.statut === 'EN_COURS' && Date.now() - new Date(job.date_creation).getTime() > 4000) {
      // simulation du microservice OCR : interrogation à la demande
      job.statut = 'TERMINE';
      job.date_fin = new Date().toISOString();
      job.texte_extrait = "CHAPITRE 1 — INTRODUCTION AUX RESEAUX\n1.1 Notions de base : LAN, WAN, commutation\n1.2 Topologies et supports de transmission\n1.3 Le modèle en couches et l'encapsulation\n2.1 Le modèle TCP/IP : architecture en 4 couches\n2.2 Adressage IPv4 et masques de sous-réseau\n";
      job.suggestions = {
        titre_suggere: 'Cours — Introduction aux réseaux (chapitre 1)',
        type_suggere: { id: 1, code: 'COURS', libelle: 'Cours' },
      };
    }
    return reussir({
      id: job.id, statut: job.statut,
      date_creation: job.date_creation, date_fin: job.date_fin,
      pages_total: job.pages_total, texte_extrait: job.texte_extrait,
      suggestions: job.suggestions, id_document: job.id_document,
    });
  }),
];
