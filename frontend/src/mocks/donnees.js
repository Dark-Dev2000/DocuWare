// =============================================================
// DONNÉES DE DÉMONSTRATION MSW — DocuWare ENSPD
// Reproduisent le comportement du contrat API v1.2.0 (58 endpoints)
// avec un jeu de données ENSPD crédible. Ces données sont
// explicitement des données de démonstration : le passage à l'API
// réelle se fait sans changer un seul composant (VITE_USE_MOCKS).
// Toutes les clés suivent le contrat : snake_case dans les réponses.
// =============================================================

const maintenant = () => new Date();
const ilYA = (heures) => new Date(Date.now() - heures * 3600 * 1000).toISOString();
const dans = (heures) => new Date(Date.now() + heures * 3600 * 1000).toISOString();

/* ---------------- Référentiels académiques ---------------- */

export const db = {
  departements: [
    { id: 1, code: 'GI', nom: 'Département Génie Informatique' },
    { id: 2, code: 'GE', nom: 'Département Génie Électrique' },
    { id: 3, code: 'GM', nom: 'Département Génie Mécanique' },
    { id: 4, code: 'GC', nom: 'Département Génie Civil' },
  ],

  filieres: [
    { id: 1, code: 'TC1', nom: 'Tronc Commun 1', type_cursus: 'TC1', id_departement: 1 },
    { id: 2, code: 'TC2', nom: 'Tronc Commun 2', type_cursus: 'TC2', id_departement: 1 },
    { id: 3, code: 'GI-ING', nom: 'Génie Informatique (cycle ingénieur)', type_cursus: 'INGENIEUR', id_departement: 1 },
    { id: 4, code: 'GE-ING', nom: 'Génie Électrique (cycle ingénieur)', type_cursus: 'INGENIEUR', id_departement: 2 },
    { id: 5, code: 'GM-ING', nom: 'Génie Mécanique (cycle ingénieur)', type_cursus: 'INGENIEUR', id_departement: 3 },
    { id: 6, code: 'GC-ING', nom: 'Génie Civil (cycle ingénieur)', type_cursus: 'INGENIEUR', id_departement: 4 },
  ],

  promotions: [
    { id: 1, niveau: 1, annee_academique: '2026-2027', id_filiere: 1 },
    { id: 2, niveau: 2, annee_academique: '2026-2027', id_filiere: 2 },
    { id: 7, niveau: 3, annee_academique: '2026-2027', id_filiere: 3 },
    { id: 8, niveau: 4, annee_academique: '2026-2027', id_filiere: 3 },
    { id: 9, niveau: 5, annee_academique: '2026-2027', id_filiere: 3 },
    { id: 10, niveau: 3, annee_academique: '2026-2027', id_filiere: 4 },
    { id: 11, niveau: 3, annee_academique: '2025-2026', id_filiere: 3 },
  ],

  modules: [
    { id: 14, code: 'RE2', nom: 'Réseaux informatiques', niveau: 3, id_filiere: 3 },
    { id: 15, code: 'ALGO3', nom: 'Algorithmique avancée', niveau: 3, id_filiere: 3 },
    { id: 16, code: 'BD3', nom: 'Bases de données', niveau: 3, id_filiere: 3 },
    { id: 17, code: 'SYS2', nom: "Systèmes d'exploitation", niveau: 3, id_filiere: 3 },
    { id: 18, code: 'GL3', nom: 'Génie logiciel', niveau: 3, id_filiere: 3 },
    { id: 19, code: 'MATH3', nom: 'Mathématiques appliquées', niveau: 3, id_filiere: 3 },
    { id: 21, code: 'AN2', nom: 'Analyse 2', niveau: 2, id_filiere: 2 },
    { id: 22, code: 'PHYS2', nom: 'Physique 2', niveau: 2, id_filiere: 2 },
  ],

  types_documents: [
    { id: 1, code: 'COURS', libelle: 'Cours', visibilite_defaut: 'PROMOTION' },
    { id: 2, code: 'FICHE_TD', libelle: 'Fiche de TD', visibilite_defaut: 'PROMOTION' },
    { id: 3, code: 'ANCIEN_SUJET', libelle: "Ancien sujet d'examen", visibilite_defaut: 'FILIERE' },
    { id: 4, code: 'CORRIGE', libelle: 'Corrigé', visibilite_defaut: 'PROMOTION' },
    { id: 5, code: 'RAPPORT_STAGE', libelle: 'Rapport de stage', visibilite_defaut: 'DEPARTEMENT' },
    { id: 6, code: 'MEMOIRE', libelle: 'Mémoire', visibilite_defaut: 'PUBLIC' },
    { id: 7, code: 'DOCUMENT_ADMINISTRATIF', libelle: 'Document administratif', visibilite_defaut: 'DEPARTEMENT' },
    { id: 8, code: 'AUTRE', libelle: 'Autre', visibilite_defaut: 'PROMOTION' },
  ],

  extensions: [
    { id: 1, code: 'pdf', mime_type: 'application/pdf' },
    { id: 2, code: 'docx', mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    { id: 3, code: 'doc', mime_type: 'application/msword' },
    { id: 4, code: 'pptx', mime_type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
    { id: 5, code: 'xlsx', mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
    { id: 6, code: 'txt', mime_type: 'text/plain' },
    { id: 7, code: 'png', mime_type: 'image/png' },
    { id: 8, code: 'jpg', mime_type: 'image/jpeg' },
    { id: 9, code: 'jpeg', mime_type: 'image/jpeg' },
  ],

  regles_type_extension: [
    { id_type_document: 1, id_extension: 1 }, { id_type_document: 1, id_extension: 2 },
    { id_type_document: 1, id_extension: 3 }, { id_type_document: 1, id_extension: 4 },
    { id_type_document: 2, id_extension: 1 }, { id_type_document: 2, id_extension: 2 },
    { id_type_document: 2, id_extension: 3 },
    { id_type_document: 3, id_extension: 1 }, { id_type_document: 3, id_extension: 7 },
    { id_type_document: 3, id_extension: 8 }, { id_type_document: 3, id_extension: 9 },
    { id_type_document: 4, id_extension: 1 }, { id_type_document: 4, id_extension: 7 },
    { id_type_document: 4, id_extension: 8 }, { id_type_document: 4, id_extension: 9 },
    { id_type_document: 5, id_extension: 1 }, { id_type_document: 5, id_extension: 2 },
    { id_type_document: 5, id_extension: 3 },
    { id_type_document: 6, id_extension: 1 }, { id_type_document: 6, id_extension: 2 },
    { id_type_document: 7, id_extension: 1 }, { id_type_document: 7, id_extension: 2 },
    { id_type_document: 8, id_extension: 1 }, { id_type_document: 8, id_extension: 2 },
    { id_type_document: 8, id_extension: 3 }, { id_type_document: 8, id_extension: 4 },
    { id_type_document: 8, id_extension: 5 }, { id_type_document: 8, id_extension: 6 },
  ],

  annees_academiques: ['2024-2025', '2025-2026', '2026-2027'],
};

/* ---------------- Utilisateurs ---------------- */

export const dbUtilisateurs = [
  { id: 1, matricule: '0955432', email: 'marie.ngono@univ-douala.cm', nom: 'NGONO', prenom: 'MARIE', role: 'ADMINISTRATEUR', statut_compte: 'ACTIF', email_verifie: true, date_creation: ilYA(900), mot_de_passe_demo: 'DocuWare2026!', id_departement: null },
  { id: 3, matricule: '0977231', email: 'simon.ndongo@univ-douala.cm', nom: 'NDONGO', prenom: 'SIMON', role: 'MODERATEUR', statut_compte: 'ACTIF', email_verifie: true, date_creation: ilYA(880), mot_de_passe_demo: 'DocuWare2026!', id_departement: 1 },
  { id: 5, matricule: '0987654', email: 'alain.tchoupo@univ-douala.cm', nom: 'TCHOUPO', prenom: 'ALAIN', role: 'ENSEIGNANT', statut_compte: 'ACTIF', email_verifie: true, date_creation: ilYA(700), mot_de_passe_demo: 'DocuWare2026!', id_departement: 1 },
  { id: 12, matricule: '24G00333', email: 'mebael.mekontso@univ-douala.cm', nom: 'MEKONTSO', prenom: 'MEBAEL', role: 'ETUDIANT', statut_compte: 'ACTIF', email_verifie: true, date_creation: ilYA(400), mot_de_passe_demo: 'DocuWare2026!', id_promotion: 7 },
  { id: 13, matricule: '23G01235', email: 'nadia.tchamba@univ-douala.cm', nom: 'TCHAMBA', prenom: 'NADIA', role: 'ETUDIANT', statut_compte: 'ACTIF', email_verifie: true, date_creation: ilYA(350), mot_de_passe_demo: 'DocuWare2026!', id_promotion: 7 },
  { id: 14, matricule: '22G00444', email: 'peter.fogue@univ-douala.cm', nom: 'FOGUE', prenom: 'PETER', role: 'ETUDIANT', statut_compte: 'SUSPENDU', email_verifie: true, date_creation: ilYA(300), mot_de_passe_demo: 'DocuWare2026!', id_promotion: 2 },
  { id: 15, matricule: '21G00890', email: 'joel.etta@univ-douala.cm', nom: 'ETTA', prenom: 'JOEL', role: 'ETUDIANT', statut_compte: 'EN_ATTENTE', email_verifie: false, date_creation: ilYA(24), mot_de_passe_demo: 'DocuWare2026!', id_promotion: 7 },
];

// Modules enseignés par l'enseignant id5 (table interne ENSEIGNANT_MODULE, P5)
export const dbModulesEnseignes = [
  { id_enseignant: 5, id_module: 14 }, { id_enseignant: 5, id_module: 15 }, { id_enseignant: 5, id_module: 16 },
];

/* ---------------- Documents et versions ---------------- */

const ver = (id, numero, docId, auteurId, statut, taille, commentaire, dateH) => ({
  id, numero_version: numero, id_document: docId, id_auteur: auteurId, statut,
  taille_octets: taille,
  hash_sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90' + String(id).padStart(24, '0') + String(docId).padStart(8, '0'),
  commentaire, date_depot: ilYA(dateH), date_expiration_rejet: null,
});

export const dbVersions = [
  ver(102, 1, 91, 12, 'REJETE', 512000, 'Dépôt initial', 40),
  ver(103, 1, 92, 5, 'VALIDE', 2457600, 'Cours chapitres 1 à 3', 200),
  ver(105, 1, 93, 5, 'VALIDE', 1230000, 'Session 2025', 150),
  ver(106, 1, 94, 12, 'VALIDE', 890000, 'Concours blanc corrigé', 90),
  ver(107, 1, 95, 12, 'EN_ATTENTE', 1024000, 'Scan de cours', 3),
  ver(108, 1, 96, 12, 'EN_ATTENTE', 445000, 'Fiche TD normalisation', 52),
  ver(109, 1, 97, 13, 'EN_ATTENTE', 760000, 'Sujet BD 2024', 30),
  ver(110, 1, 98, 13, 'VALIDE', 3300000, 'Rapport extraits', 120),
  ver(111, 1, 99, 5, 'VALIDE', 5100000, 'Mémoire complet', 300),
  ver(112, 1, 100, 1, 'VALIDE', 210000, 'Note de service', 80),
  ver(113, 1, 101, 1, 'ARCHIVE', 180000, 'Programme officiel', 400),
  ver(114, 1, 103, 13, 'VALIDE', 620000, 'Fiche TD processus', 20),
  ver(115, 2, 103, 13, 'EN_ATTENTE', 640000, 'Corrections après remarques', 6),
];

export const dbDocuments = [
  {
    id: 91, titre: 'TD corrigés — Bases de données (chapitre 2)',
    description: 'Exercices corrigés de normalisation et SQL.',
    statut: 'REJETE', visibilite: 'PROMOTION', origine: 'IMPORT', annee_academique: '2026-2027',
    id_type: 2, id_auteur: 12, id_promotion: 7, id_module: 16, id_departement: 1,
    id_version_courante: 102, date_expiration_rejet: dans(30), nombre_rejets_consecutifs: 1,
    date_creation: ilYA(40), date_mise_a_jour: ilYA(20),
    historique_statuts: [
      { statut: 'EN_ATTENTE', motif: null, date: ilYA(40), auteur: { id: 12, nom: 'MEKONTSO', prenom: 'MEBAEL' } },
      { statut: 'REJETE', motif: 'Pages manquantes : chapitre 2 incomplet.', date: ilYA(20), auteur: { id: 3, nom: 'NDONGO', prenom: 'SIMON' } },
    ],
  },
  {
    id: 92, titre: 'Cours — Réseaux informatiques (chapitres 1 à 3)',
    description: 'Polycopié du module RE2 avec schémas et exercices introductifs.',
    statut: 'VALIDE', visibilite: 'PROMOTION', origine: 'IMPORT', annee_academique: '2026-2027',
    id_type: 1, id_auteur: 5, id_promotion: 7, id_module: 14, id_departement: 1,
    id_version_courante: 103, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(200), date_mise_a_jour: ilYA(150),
    historique_statuts: [
      { statut: 'VALIDE', motif: null, date: ilYA(198), auteur: { id: 3, nom: 'NDONGO', prenom: 'SIMON' } },
    ],
  },
  {
    id: 93, titre: "Ancien sujet — Examen d'algorithmique (session 2025)",
    description: 'Épreuve complète de la session 2025 avec barème.',
    statut: 'VALIDE', visibilite: 'FILIERE', origine: 'IMPORT', annee_academique: '2025-2026',
    id_type: 3, id_auteur: 5, id_promotion: 8, id_module: 15, id_departement: 1,
    id_version_courante: 105, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(150), date_mise_a_jour: ilYA(150),
    historique_statuts: [{ statut: 'VALIDE', motif: null, date: ilYA(149), auteur: { id: 3, nom: 'NDONGO', prenom: 'SIMON' } }],
  },
  {
    id: 94, titre: 'Corrigé — Concours blanc de réseaux (2025)',
    description: 'Corrigé détaillé du concours blanc du module RE2.',
    statut: 'VALIDE', visibilite: 'PROMOTION', origine: 'IMPORT', annee_academique: '2026-2027',
    id_type: 4, id_auteur: 12, id_promotion: 7, id_module: 14, id_departement: 1,
    id_version_courante: 106, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(90), date_mise_a_jour: ilYA(88),
    historique_statuts: [{ statut: 'VALIDE', motif: null, date: ilYA(88), auteur: { id: 3, nom: 'NDONGO', prenom: 'SIMON' } }],
  },
  {
    id: 95, titre: 'Cours — Introduction aux réseaux (scan)',
    description: 'Document scanné depuis les notes de cours papier.',
    statut: 'EN_ATTENTE', visibilite: 'PROMOTION', origine: 'SCAN', annee_academique: '2026-2027',
    id_type: 1, id_auteur: 12, id_promotion: 7, id_module: 14, id_departement: 1,
    id_version_courante: 107, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(3), date_mise_a_jour: ilYA(3),
    historique_statuts: [{ statut: 'EN_ATTENTE', motif: null, date: ilYA(3), auteur: { id: 12, nom: 'MEKONTSO', prenom: 'MEBAEL' } }],
  },
  {
    id: 96, titre: 'Fiche TD — Normalisation et SQL',
    description: 'Série d\'exercices du module BD3.',
    statut: 'EN_ATTENTE', visibilite: 'PROMOTION', origine: 'IMPORT', annee_academique: '2026-2027',
    id_type: 2, id_auteur: 12, id_promotion: 7, id_module: 16, id_departement: 1,
    id_version_courante: 108, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(52), date_mise_a_jour: ilYA(52),
    historique_statuts: [{ statut: 'EN_ATTENTE', motif: null, date: ilYA(52), auteur: { id: 12, nom: 'MEKONTSO', prenom: 'MEBAEL' } }],
  },
  {
    id: 97, titre: 'Ancien sujet — Bases de données (2024)',
    description: 'Épreuve de BD de la session 2024.',
    statut: 'EN_ATTENTE', visibilite: 'PROMOTION', origine: 'IMPORT', annee_academique: '2024-2025',
    id_type: 3, id_auteur: 13, id_promotion: 7, id_module: 16, id_departement: 1,
    id_version_courante: 109, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(30), date_mise_a_jour: ilYA(30),
    historique_statuts: [{ statut: 'EN_ATTENTE', motif: null, date: ilYA(30), auteur: { id: 13, nom: 'TCHAMBA', prenom: 'NADIA' } }],
  },
  {
    id: 98, titre: 'Rapport de stage — Opérateur télécom (extraits)',
    description: 'Extraits anonymisés d\'un rapport de stage d\'application.',
    statut: 'VALIDE', visibilite: 'DEPARTEMENT', origine: 'IMPORT', annee_academique: '2026-2027',
    id_type: 5, id_auteur: 13, id_promotion: null, id_module: null, id_departement: 1,
    id_version_courante: 110, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(120), date_mise_a_jour: ilYA(120),
    historique_statuts: [{ statut: 'VALIDE', motif: null, date: ilYA(118), auteur: { id: 3, nom: 'NDONGO', prenom: 'SIMON' } }],
  },
  {
    id: 99, titre: 'Mémoire — Signature électronique des documents académiques',
    description: 'Mémoire de fin de cycle sur la signature électronique.',
    statut: 'VALIDE', visibilite: 'PUBLIC', origine: 'IMPORT', annee_academique: '2025-2026',
    id_type: 6, id_auteur: 5, id_promotion: null, id_module: null, id_departement: 1,
    id_version_courante: 111, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(300), date_mise_a_jour: ilYA(300),
    historique_statuts: [{ statut: 'VALIDE', motif: null, date: ilYA(298), auteur: { id: 3, nom: 'NDONGO', prenom: 'SIMON' } }],
  },
  {
    id: 100, titre: 'Note de service — Calendrier des examens du semestre 1',
    description: 'Calendrier officiel des examens publié par la direction.',
    statut: 'VALIDE', visibilite: 'DEPARTEMENT', origine: 'IMPORT', annee_academique: '2026-2027',
    id_type: 7, id_auteur: 1, id_promotion: null, id_module: null, id_departement: 1,
    id_version_courante: 112, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(80), date_mise_a_jour: ilYA(80),
    historique_statuts: [{ statut: 'VALIDE', motif: null, date: ilYA(80), auteur: { id: 1, nom: 'NGONO', prenom: 'MARIE' } }],
  },
  {
    id: 101, titre: 'Programme officiel du tronc commun 2',
    description: 'Maquette pédagogique du tronc commun (archivée).',
    statut: 'ARCHIVE', visibilite: 'PUBLIC', origine: 'IMPORT', annee_academique: '2025-2026',
    id_type: 8, id_auteur: 1, id_promotion: null, id_module: null, id_departement: 1,
    id_version_courante: 113, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(400), date_mise_a_jour: ilYA(400),
    historique_statuts: [{ statut: 'ARCHIVE', motif: null, date: ilYA(350), auteur: { id: 1, nom: 'NGONO', prenom: 'MARIE' } }],
  },
  {
    id: 103, titre: 'Fiche TD — Processus et threads',
    description: 'Exercices du module SYS2.',
    statut: 'VALIDE', visibilite: 'PROMOTION', origine: 'IMPORT', annee_academique: '2026-2027',
    id_type: 2, id_auteur: 13, id_promotion: 7, id_module: 17, id_departement: 1,
    id_version_courante: 114, date_expiration_rejet: null, nombre_rejets_consecutifs: 0,
    date_creation: ilYA(20), date_mise_a_jour: ilYA(6),
    historique_statuts: [
      { statut: 'VALIDE', motif: null, date: ilYA(18), auteur: { id: 3, nom: 'NDONGO', prenom: 'SIMON' } },
      { statut: 'EN_ATTENTE', motif: null, date: ilYA(6), auteur: { id: 13, nom: 'TCHAMBA', prenom: 'NADIA' } },
    ],
  },
];

export const dbScanJobs = [
  {
    id: 41, id_document: 95, id_utilisateur: 12, statut: 'TERMINE',
    pages_total: 12, date_creation: ilYA(3), date_fin: ilYA(2.6),
    texte_extrait: "CHAPITRE 1 — INTRODUCTION AUX RESEAUX\n1.1 Notions de base : LAN, WAN, commutation\n1.2 Topologies et supports de transmission\n1.3 Le modèle en couches et encapsulation\n2.1 Le modèle TCP/IP : architecture en 4 couches\n2.2 Adressage IPv4 et masques de sous-réseau\n",
    suggestions: {
      titre_suggere: 'Cours — Introduction aux réseaux (chapitre 1)',
      type_suggere: { id: 1, code: 'COURS', libelle: 'Cours' },
    },
  },
];

/* ---------------- Notifications ---------------- */

export const dbNotifications = [
  { id: 214, type: 'DEPOT_REJETE', contenu: "Votre document « TD corrigés — Bases de données (chapitre 2) » a été rejeté : Pages manquantes : chapitre 2 incomplet. Vous pouvez corriger ou contester jusqu'à la fin de la fenêtre de 48 heures (heure de Douala).", date_envoi: ilYA(20), lu: false, lien: '/documents/91', id_destinataire: 12 },
  { id: 215, type: 'DEPOT_VALIDE', contenu: 'Votre document « Corrigé — Concours blanc de réseaux (2025) » a été validé et publié.', date_envoi: ilYA(88), lu: true, lien: '/documents/94', id_destinataire: 12 },
  { id: 216, type: 'NOUVEAU_DOCUMENT', contenu: 'Nouveau document publié : « Cours — Réseaux informatiques (chapitres 1 à 3) » par TCHOUPO ALAIN.', date_envoi: ilYA(150), lu: false, lien: '/documents/92', id_destinataire: 12 },
  { id: 217, type: 'ANNONCE', contenu: "Nouvelle annonce : « Examen d'algorithmique — salle et horaires ».", date_envoi: ilYA(70), lu: false, lien: '/annonces', id_destinataire: 12 },
  { id: 218, type: 'AVERTISSEMENT', contenu: 'Avertissement : répétition de commentaires hors sujet malgré un premier rappel.', date_envoi: ilYA(120), lu: true, lien: '/profil', id_destinataire: 12 },
  { id: 220, type: 'DEPOT_VALIDE', contenu: 'Votre document « Rapport de stage — Opérateur télécom (extraits) » a été validé et publié.', date_envoi: ilYA(118), lu: true, lien: '/documents/98', id_destinataire: 13 },
  { id: 221, type: 'NOUVEAU_DOCUMENT', contenu: 'Nouveau document publié : « Cours — Réseaux informatiques (chapitres 1 à 3) » par TCHOUPO ALAIN.', date_envoi: ilYA(149), lu: false, lien: '/documents/92', id_destinataire: 13 },
  { id: 222, type: 'RELANCE_MODERATEUR', contenu: '3 dépôts de votre périmètre sont en attente depuis plus de 48 heures sans examen.', date_envoi: ilYA(10), lu: false, lien: '/validation', id_destinataire: 3 },
  { id: 223, type: 'NOUVEAU_DOCUMENT', contenu: 'Nouveau document publié dans le module BD3 : « Fiche TD — Processus et threads ».', date_envoi: ilYA(18), lu: true, lien: '/documents/103', id_destinataire: 5 },
];

/* ---------------- Annonces ---------------- */

export const dbAnnonces = [
  {
    id: 9, titre: "Examen d'algorithmique — salle et horaires",
    contenu: "L'examen aura lieu le 15/12/2026 de 08h à 10h en salle A2. Calculatrices non programmables autorisées.",
    date_publication: ilYA(70), id_auteur: 5, type_cible: 'PROMOTION', id_cible: 7,
  },
  {
    id: 10, titre: "Semaine de l'innovation de l'ENSPD",
    contenu: "Du 18 au 22 décembre : ateliers, hackathon et stands des clubs. Participation libre pour toutes les filières.",
    date_publication: ilYA(30), id_auteur: 1, type_cible: 'PUBLIC', id_cible: null,
  },
  {
    id: 11, titre: 'Rappel — qualité des dépôts scannés',
    contenu: 'Les dépôts scannés doivent être lisibles, bien cadrés et complets. Les scans flous seront rejetés avec motif.',
    date_publication: ilYA(12), id_auteur: 3, type_cible: 'DEPARTEMENT', id_cible: 1,
  },
];

/* ---------------- Commentaires ---------------- */

export const dbCommentaires = [
  { id: 1, id_document: 92, id_auteur: 13, contenu: 'Merci beaucoup, les schémas du chapitre 2 sont très clairs.', date_depot: ilYA(140), statut_moderation: 'VALIDE' },
  { id: 2, id_document: 92, id_auteur: 12, contenu: 'Le chapitre 4 sur le routage sera-t-il mis en ligne avant les partiels ?', date_depot: ilYA(120), statut_moderation: 'VALIDE' },
  { id: 3, id_document: 94, id_auteur: 13, contenu: 'Très utile pour réviser, merci pour le partage.', date_depot: ilYA(60), statut_moderation: 'VALIDE' },
  { id: 4, id_document: 92, id_auteur: 13, contenu: 'Achetez des polycopiés imprimés au tarif étudiant (hors sujet pour le doc).', date_depot: ilYA(4), statut_moderation: 'EN_ATTENTE' },
];

/* ---------------- Avertissements ---------------- */

export const dbAvertissements = [
  { id: 5, id_utilisateur: 12, id_emetteur: 3, motif: 'Répétition de commentaires hors sujet malgré un premier rappel.', date_avertissement: ilYA(120) },
];

/* ---------------- Requêtes des modérateurs ---------------- */

export const dbRequetes = [
  {
    id: 19, type: 'SUPPRESSION_DOCUMENT', motif: 'Document obsolète en double, demande de purge validée par l\'équipe.',
    statut: 'TRAITEE', decision_admin: 'VALIDE', date_creation: ilYA(200),
    id_moderateur: 3, id_document: null, id_utilisateur_cible: null,
  },
  {
    id: 20, type: 'SUPPRESSION_COMPTE', motif: 'Compte étudiant demandant la suppression de ses données personnelles (départ de l\'école).',
    statut: 'EN_ATTENTE', decision_admin: null, date_creation: ilYA(9),
    id_moderateur: 3, id_document: null, id_utilisateur_cible: 14,
  },
];

/* ---------------- Périmètres de modération ---------------- */

export const dbPerimetres = [
  { id: 1, id_utilisateur: 3, type_perimetre: 'FILIERE', id_cible: 3, date_designation: ilYA(500) },
  { id: 2, id_utilisateur: 3, type_perimetre: 'TRONC_COMMUN', id_cible: 2, date_designation: ilYA(500) },
];

/* ---------------- Journal d'activité ---------------- */

export const dbJournal = [
  { id: 1523, action: 'VERSION_DECISION', cible_type: 'VERSION_DOCUMENT', cible_id: 102, id_utilisateur: 3, date_action: ilYA(20), details: 'décision=REJETE ; document=91' },
  { id: 1520, action: 'DOCUMENT_DEPOT', cible_type: 'DOCUMENT', cible_id: 103, id_utilisateur: 13, date_action: ilYA(20), details: 'version=1 ; visibilite=PROMOTION' },
  { id: 1518, action: 'VERSION_DECISION', cible_type: 'VERSION_DOCUMENT', cible_id: 115, cible_id_note: null, id_utilisateur: 3, date_action: ilYA(18), details: 'décision=VALIDE ; document=103' },
  { id: 1515, action: 'FICHIER_TELECHARGEMENT', cible_type: 'VERSION_DOCUMENT', cible_id: 103, id_utilisateur: 12, date_action: ilYA(15), details: 'téléchargement via URL signée' },
  { id: 1510, action: 'SCAN_DEPOT', cible_type: 'DOCUMENT', cible_id: 95, id_utilisateur: 12, date_action: ilYA(3), details: 'origine=SCAN ; pages=12' },
  { id: 1505, action: 'ANNONCE_PUBLICATION', cible_type: 'ANNONCE', cible_id: 11, id_utilisateur: 3, date_action: ilYA(12), details: 'cible=DEPARTEMENT:1' },
  { id: 1500, action: 'AVERTISSEMENT', cible_type: 'UTILISATEUR', cible_id: 12, id_utilisateur: 3, date_action: ilYA(120), details: 'motif=commentaires hors sujet' },
  { id: 1495, action: 'CONNEXION', cible_type: 'UTILISATEUR', cible_id: 12, id_utilisateur: 12, date_action: ilYA(1), details: 'via matricule' },
  { id: 1490, action: 'UTILISATEUR_MODIF', cible_type: 'UTILISATEUR', cible_id: 14, id_utilisateur: 1, date_action: ilYA(11), details: 'statut=SUSPENDU ; 3e avertissement' },
  { id: 1485, action: 'DOCUMENT_ARCHIVAGE', cible_type: 'DOCUMENT', cible_id: 101, id_utilisateur: 1, date_action: ilYA(350), details: 'motif=maquette 2025-2026' },
  { id: 1480, action: 'DOCUMENT_SUPPRESSION', cible_type: 'DOCUMENT', cible_id: 88, id_utilisateur: 1, date_action: ilYA(200), details: 'suite requête modérateur #19' },
  { id: 1475, action: 'COMMENTAIRE_DECISION', cible_type: 'COMMENTAIRE', cible_id: 2, id_utilisateur: 3, date_action: ilYA(119), details: 'décision=VALIDE' },
];

/* ---------------- Sessions et codes (runtime) ---------------- */

export const sessions = new Map(); // access token → userId
export const refreshSessions = new Map(); // refresh token → userId
export const codesVerification = new Map(); // email → { code, date }
export const jetonsOubli = new Map(); // jeton → email

export function etat() {
  return { maintenant: maintenant(), db, dbUtilisateurs, dbDocuments, dbVersions, dbNotifications, dbAnnonces, dbCommentaires, dbAvertissements, dbRequetes, dbPerimetres, dbJournal, dbScanJobs, sessions, refreshSessions, codesVerification };
}
