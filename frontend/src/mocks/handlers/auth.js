// Handlers MSW — Authentification (contrat §3.1, 10 endpoints).
// DONNÉES DE DÉMONSTRATION : comptes de test, jetons simulés, codes
// de vérification renvoyés dans meta.demoCode (jamais en production).
import { http, HttpResponse } from 'msw';
import {
  BASE, attente, reussir, echec, utilisateurCourant,
} from '../utiles';
import {
  dbUtilisateurs, dbNotifications, sessions, refreshSessions,
  codesVerification, jetonsOubli, dbPerimetres, dbJournal,
} from '../donnees';
import {
  db, dbDocuments, dbVersions,
} from '../donnees';

const MOT_PASSE_DEMO = 'DocuWare2026!';
const MATRICULE_ETUDIANT = /^\d{2}[A-Z]\d{5}$/;
const MATRICULE_ENSEIGNANT = /^\d{6,9}$/;
const MOT_DE_PASSE_FORT = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

/* ---------- Sérialisation conforme ---------- */

export function profilCourant(u) {
  const promotion = db.promotions.find((p) => p.id === u.id_promotion) ?? null;
  const filiere = promotion ? db.filieres.find((f) => f.id === promotion.id_filiere) : null;
  const departement = filiere ? db.departements.find((d) => d.id === filiere.id_departement) : null;
  const perimetres = u.role === 'MODERATEUR'
    ? (dbPerimetresLocaux()).filter((p) => p.id_utilisateur === u.id).map((p) => ({
        id: p.id, type_perimetre: p.type_perimetre, id_cible: p.id_cible,
        libelle: libellePerimetre(p),
      }))
    : [];
  const notificationsNonLues = dbNotifications.filter((n) => n.id_destinataire === u.id && !n.lu).length;
  return {
    id: u.id, matricule: u.matricule, email: u.email, nom: u.nom, prenom: u.prenom,
    role: u.role, statut_compte: u.statut_compte, email_verifie: u.email_verifie,
    date_creation: u.date_creation,
    promotion: promotion ? {
      id: promotion.id, niveau: promotion.niveau, annee_academique: promotion.annee_academique,
      filiere: filiere ? {
        id: filiere.id, code: filiere.code, nom: filiere.nom, type_cursus: filiere.type_cursus,
        departement: departement ? { id: departement.id, code: departement.code, nom: departement.nom } : null,
      } : null,
    } : null,
    perimetres,
    compteurs: { notifications_non_lues: notificationsNonLues },
  };
}

function dbPerimetresLocaux() {
  return dbPerimetres;
}

function libellePerimetre(p) {
  if (p.type_perimetre === 'DEPARTEMENT') {
    const d = db.departements.find((x) => x.id === p.id_cible);
    return d ? d.nom : `Département #${p.id_cible}`;
  }
  const f = db.filieres.find((x) => x.id === p.id_cible);
  return f ? f.nom : `Filière #${p.id_cible}`;
}

function emettreJetons(u) {
  const access = `mock-access-${u.id}-${Date.now()}`;
  const refresh = `mock-refresh-${u.id}-${Date.now()}`;
  sessions.set(access, u.id);
  refreshSessions.set(refresh, u.id);
  return { access, refresh };
}

function journal(action, cibleType, cibleId, idUtilisateur, details) {
  dbJournal.unshift({
    id: 1600 + Math.floor(Math.random() * 400),
    action, cible_type: cibleType, cible_id: cibleId,
    id_utilisateur: idUtilisateur, date_action: new Date().toISOString(), details,
  });
}

/* ---------- Endpoints ---------- */

export const handlersAuth = [
  // POST /auth/inscription
  http.post(`${BASE}/auth/inscription`, async ({ request }) => {
    await attente(500);
    const corps = await request.json();
    const erreurs = {};
    if (!corps.email?.includes('@')) erreurs.email = ['Adresse email invalide.'];
    if (!MATRICULE_ETUDIANT.test(corps.matricule ?? '') && !MATRICULE_ENSEIGNANT.test(corps.matricule ?? '')) {
      return echec(400, 'VALIDATION_ERREUR', 'Matricule hors des formats connus.', {}, 'MATRICULE_NON_RECONNU');
    }
    if (!MOT_DE_PASSE_FORT.test(corps.mot_de_passe ?? '')) {
      erreurs.mot_de_passe = ['8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.'];
    }
    if (corps.mot_de_passe !== corps.confirmation) {
      erreurs.confirmation = ['Les mots de passe ne correspondent pas.'];
    }
    const roleDeduit = MATRICULE_ETUDIANT.test(corps.matricule) ? 'ETUDIANT' : 'ENSEIGNANT';
    if (roleDeduit === 'ETUDIANT' && !corps.id_promotion) {
      erreurs.id_promotion = ['La promotion est obligatoire pour un étudiant.'];
    }
    const dejaPris = dbUtilisateurs.some(
      (u) => u.email.toLowerCase() === corps.email?.toLowerCase() || u.matricule === corps.matricule
    );
    if (dejaPris) {
      return echec(409, 'CONFLIT', 'Cet email ou ce matricule est déjà utilisé. Utilisez la connexion ou la réinitialisation du mot de passe.', {}, 'EMAIL_OU_MATRICULE_PRIS');
    }
    if (Object.keys(erreurs).length) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', erreurs);
    }

    const nouveau = {
      id: 100 + Math.floor(Math.random() * 800),
      matricule: corps.matricule, email: corps.email,
      nom: corps.nom, prenom: corps.prenom, role: roleDeduit,
      statut_compte: 'EN_ATTENTE', email_verifie: false,
      date_creation: new Date().toISOString(),
      mot_de_passe_demo: corps.mot_de_passe,
      id_promotion: roleDeduit === 'ETUDIANT' ? Number(corps.id_promotion) : undefined,
      id_departement: roleDeduit === 'ENSEIGNANT' ? 1 : undefined,
    };
    dbUtilisateurs.push(nouveau);

    const code = String(Math.floor(100000 + Math.random() * 900000));
    codesVerification.set(corps.email.toLowerCase(), { code, date: Date.now() });

    journal('INSCRIPTION', 'UTILISATEUR', nouveau.id, nouveau.id, `role=${roleDeduit}`);

    return HttpResponse.json({
      succes: true,
      donnees: {
        message: 'Compte créé. Un code de vérification à 6 chiffres a été envoyé à votre adresse email (valable 15 minutes).',
        utilisateur: { id: nouveau.id, matricule: nouveau.matricule, email: nouveau.email, role: nouveau.role, statut_compte: 'EN_ATTENTE' },
      },
      meta: { demoCode: code },
    }, { status: 201 });
  }),

  // POST /auth/verification-email
  http.post(`${BASE}/auth/verification-email`, async ({ request }) => {
    await attente(500);
    const { email, code } = await request.json();
    const enregistre = codesVerification.get(String(email).toLowerCase());
    if (!enregistre) {
      return echec(400, 'VALIDATION_ERREUR', 'Code de vérification expiré. Demandez un nouveau code.', {}, 'CODE_EXPIRE');
    }
    if (String(code) !== enregistre.code) {
      return echec(400, 'VALIDATION_ERREUR', 'Code de vérification incorrect.', {}, 'CODE_INVALIDE');
    }
    codesVerification.delete(String(email).toLowerCase());
    const utilisateur = dbUtilisateurs.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
    if (utilisateur) {
      utilisateur.statut_compte = 'ACTIF';
      utilisateur.email_verifie = true;
      journal('VERIFICATION_EMAIL', 'UTILISATEUR', utilisateur.id, utilisateur.id, 'compte activé');
    }
    return reussir({ message: 'Adresse email vérifiée. Votre compte est actif, vous pouvez vous connecter.' });
  }),

  // POST /auth/renvoi-code
  http.post(`${BASE}/auth/renvoi-code`, async ({ request }) => {
    await attente(400);
    const { email } = await request.json();
    const cle = String(email).toLowerCase();
    const precede = codesVerification.get(cle);
    if (precede && Date.now() - precede.date < 15000) {
      return echec(429, 'QUOTA_ATTEINT', 'Un code vient déjà d\'être envoyé. Patientez une minute avant de redemander.');
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    codesVerification.set(cle, { code, date: Date.now() });
    return HttpResponse.json(
      { succes: true, donnees: { message: 'Un nouveau code de vérification a été envoyé.' }, meta: { demoCode: code } },
      { status: 200 }
    );
  }),

  // POST /auth/connexion
  http.post(`${BASE}/auth/connexion`, async ({ request }) => {
    await attente(450);
    const { identifiant, mot_de_passe } = await request.json();
    const utilisateur = dbUtilisateurs.find(
      (u) => u.email.toLowerCase() === String(identifiant).toLowerCase() || u.matricule === String(identifiant)
    );
    const motDePasseValide = utilisateur && (utilisateur.mot_de_passe_demo === mot_de_passe || mot_de_passe === MOT_PASSE_DEMO);
    if (!utilisateur || !motDePasseValide) {
      return echec(401, 'IDENTIFIANTS_INVALIDES', 'Identifiant ou mot de passe incorrect.');
    }
    if (utilisateur.statut_compte === 'EN_ATTENTE') {
      return echec(403, 'EMAIL_NON_VERIFIE', "Votre adresse email n'est pas encore vérifiée. Demandez un nouveau code.");
    }
    if (utilisateur.statut_compte === 'SUSPENDU') {
      return echec(403, 'COMPTE_SUSPENDU', 'Ce compte est suspendu.');
    }
    const jetons = emettreJetons(utilisateur);
    journal('CONNEXION', 'UTILISATEUR', utilisateur.id, utilisateur.id, `identifiant=${identifiant}`);
    return reussir({ ...jetons, profil: profilCourant(utilisateur) });
  }),

  // POST /auth/rafraichissement
  http.post(`${BASE}/auth/rafraichissement`, async ({ request }) => {
    await attente(250);
    const { refresh } = await request.json();
    const id = refreshSessions.get(refresh);
    if (!id) {
      return echec(401, 'AUTHENTIFICATION_REQUISE', 'Jeton de rafraîchissement invalide ou expiré.');
    }
    refreshSessions.delete(refresh); // rotation
    const utilisateur = dbUtilisateurs.find((u) => u.id === id);
    const jetons = emettreJetons(utilisateur);
    return reussir(jetons);
  }),

  // POST /auth/deconnexion
  http.post(`${BASE}/auth/deconnexion`, async ({ request }) => {
    await attente(200);
    const { refresh } = await request.json();
    refreshSessions.delete(refresh);
    return reussir({ message: 'Déconnexion effectuée.' });
  }),

  // GET /auth/moi
  http.get(`${BASE}/auth/moi`, async ({ request }) => {
    await attente(220);
    const u = utilisateurCourant(request);
    if (!u) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    return reussir(profilCourant(u));
  }),

  // POST /auth/mot-de-passe/oubli
  http.post(`${BASE}/auth/mot-de-passe/oubli`, async ({ request }) => {
    await attente(500);
    const { email } = await request.json();
    const utilisateur = dbUtilisateurs.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
    const meta = {};
    if (utilisateur) {
      const jeton = `demo-jeton-${utilisateur.id}-${Math.floor(Math.random() * 100000)}`;
      jetonsOubli.set(jeton, utilisateur.email);
      meta.demoJeton = jeton; // simulé : dans la réalité envoyé par email
    }
    return HttpResponse.json({
      succes: true,
      donnees: { message: "Si cette adresse correspond à un compte, un lien de réinitialisation (valable 1 heure) vient d'être envoyé." },
      meta: Object.keys(meta).length ? meta : undefined,
    }, { status: 200 });
  }),

  // POST /auth/mot-de-passe/reinitialisation
  http.post(`${BASE}/auth/mot-de-passe/reinitialisation`, async ({ request }) => {
    await attente(450);
    const { jeton, nouveau_mot_de_passe } = await request.json();
    const email = jetonsOubli.get(String(jeton));
    if (!email) {
      return echec(400, 'VALIDATION_ERREUR', 'Jeton de réinitialisation invalide ou expiré.');
    }
    if (!MOT_DE_PASSE_FORT.test(nouveau_mot_de_passe ?? '')) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', {
        nouveau_mot_de_passe: ['8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.'],
      });
    }
    const utilisateur = dbUtilisateurs.find((u) => u.email === email);
    if (utilisateur) {
      utilisateur.mot_de_passe_demo = nouveau_mot_de_passe;
      journal('MOT_DE_PASSE_REINIT', 'UTILISATEUR', utilisateur.id, utilisateur.id, 'sessions invalidées');
    }
    jetonsOubli.delete(String(jeton));
    return reussir({ message: 'Mot de passe réinitialisé. Vous pouvez vous connecter avec votre nouveau mot de passe.' });
  }),

  // PATCH /auth/mot-de-passe
  http.patch(`${BASE}/auth/mot-de-passe`, async ({ request }) => {
    await attente(400);
    const u = utilisateurCourant(request);
    if (!u) return echec(401, 'AUTHENTIFICATION_REQUISE', 'Authentification requise pour accéder à cette ressource.');
    const corps = await request.json();
    if (corps.ancien_mot_de_passe !== u.mot_de_passe_demo && corps.ancien_mot_de_passe !== MOT_PASSE_DEMO) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', { ancien_mot_de_passe: ['Mot de passe actuel incorrect.'] });
    }
    if (!MOT_DE_PASSE_FORT.test(corps.nouveau_mot_de_passe ?? '')) {
      return echec(400, 'VALIDATION_ERREUR', 'Requête invalide.', {
        nouveau_mot_de_passe: ['8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.'],
      });
    }
    u.mot_de_passe_demo = corps.nouveau_mot_de_passe;
    return reussir({ message: 'Mot de passe modifié avec succès.' });
  }),
];
