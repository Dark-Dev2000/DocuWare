// Tests des services API contre les handlers MSW du contrat :
// enveloppe { succes, donnees, meta }, codes d'erreur, conversion
// transparente snake_case → camelCase (§2.10).
import { describe, it, expect } from 'vitest';
import { serviceAuth } from '../api/auth';
import { serviceDocuments } from '../api/documents';
import { serviceStructure } from '../api/structure';
import { serviceValidation } from '../api/validation';
import { serviceNotifications } from '../api/notifications';
import { definirJetons, ApiError } from '../api/client';
import { seConnecter } from './utiles';

describe('serviceAuth (contrat §3.1)', () => {
  it('connecte un étudiant et renvoie un profil camelCase', async () => {
    const rep = await serviceAuth.connexion({ identifiant: '24G00333', motDePasse: 'DocuWare2026!' });
    definirJetons({ access: rep.donnees.access, refresh: rep.donnees.refresh, persister: false });
    expect(rep.donnees.profil.role).toBe('ETUDIANT');
    expect(rep.donnees.profil.promotion.anneeAcademique).toBe('2026-2027'); // annee_academique converti
    const moi = await serviceAuth.moi();
    expect(moi.donnees.statutCompte).toBe('ACTIF'); // statut_compte converti (§2.10)
    expect(moi.donnees.compteurs.notificationsNonLues).toBeGreaterThanOrEqual(0);
  });

  it('refuse des identifiants invalides avec le message neutre (C2)', async () => {
    await expect(
      serviceAuth.connexion({ identifiant: '24G00333', motDePasse: 'MAUVAIS!' })
    ).rejects.toMatchObject({ code: 'IDENTIFIANTS_INVALIDES' });
  });

  it('renvoie EMAIL_NON_VERIFIE pour un compte en attente', async () => {
    await expect(
      serviceAuth.connexion({ identifiant: '21G00890', motDePasse: 'DocuWare2026!' })
    ).rejects.toMatchObject({ code: 'EMAIL_NON_VERIFIE' });
  });

  it('renvoie COMPTE_SUSPENDU pour un compte suspendu', async () => {
    await expect(
      serviceAuth.connexion({ identifiant: '22G00444', motDePasse: 'DocuWare2026!' })
    ).rejects.toMatchObject({ code: 'COMPTE_SUSPENDU' });
  });

  it('valide l\'inscription et expose meta.demoCode (données de démonstration)', async () => {
    const rep = await serviceAuth.inscription({
      email: 'test.etudiant@univ-douala.cm',
      matricule: '25G00999',
      id_promotion: 7,
      nom: 'TEST', prenom: 'ETUDIANT',
      mot_de_passe: 'MotDePasseFort1!', confirmation: 'MotDePasseFort1!',
    });
    expect(rep.donnees.utilisateur.role).toBe('ETUDIANT');
    expect(rep.meta?.demoCode).toMatch(/^\d{6}$/);
  });
});

describe('serviceStructure (contrat §3.3)', () => {
  it('expose les référentiels publics sans authentification (A1)', async () => {
    const rep = await serviceStructure.departements();
    expect(rep.donnees.length).toBeGreaterThan(0);
    expect(rep.donnees[0]).toHaveProperty('nombreDocuments');
  });
});

describe('serviceDocuments (contrat §3.4)', () => {
  it('liste les documents accessibles avec pagination conforme', async () => {
    await seConnecter();
    const rep = await serviceDocuments.lister({ page: 1, taillePage: 5 });
    expect(rep.meta.pagination).toMatchObject({ page: 1, taillePage: 5 });
    expect(rep.donnees.length).toBeGreaterThan(0);
    expect(rep.donnees[0].versionCourante.tailleOctets).toBeGreaterThan(0);
  });

  it('donne le détail d\'un document avec historique de statuts', async () => {
    await seConnecter();
    const rep = await serviceDocuments.detail(92);
    expect(rep.donnees.titre).toContain('Réseaux');
    expect(Array.isArray(rep.donnees.historiqueStatuts)).toBe(true);
  });

  it('filtre mes dépôts par statut (A3)', async () => {
    await seConnecter('24G00333');
    const rep = await serviceDocuments.lister({ auteur: 'moi', statut: 'REJETE' });
    expect(rep.donnees.length).toBeGreaterThan(0);
    expect(rep.donnees.every((d) => d.statut === 'REJETE')).toBe(true);
  });

  it('renvoie une URL signée de 5 minutes (B3)', async () => {
    await seConnecter();
    const rep = await serviceDocuments.apercu(103);
    expect(rep.donnees.url).toContain('/mock-fichiers/');
    expect(new Date(rep.donnees.expireLe).getTime()).toBeGreaterThan(Date.now());
  });
});

describe('serviceValidation (contrat §3.5)', () => {
  it('refuse la bannette à un étudiant (PERMISSION_REFUSEE)', async () => {
    await seConnecter('24G00333');
    await expect(serviceValidation.bannette({})).rejects.toMatchObject({
      code: 'PERMISSION_REFUSEE', status: 403,
    });
  });

  it('liste la file EN_ATTENTE pour un modérateur, ancien d\'abord', async () => {
    await seConnecter('0977231');
    const rep = await serviceValidation.bannette({ statut: 'EN_ATTENTE' });
    expect(rep.donnees.length).toBeGreaterThan(0);
    const dates = rep.donnees.map((item) => item.dateDepot);
    expect([...dates].sort()).toEqual(dates);
    expect(rep.donnees[0].version.numeroVersion).toBeGreaterThan(0);
  });
});

describe('serviceNotifications (contrat §3.7)', () => {
  it('filtre les non-lues et expose le total dans meta (badge)', async () => {
    await seConnecter('24G00333');
    const rep = await serviceNotifications.lister({ lu: false, page: 1, taillePage: 1 });
    expect(rep.meta.pagination.total).toBeGreaterThan(0);
  });

  it('marque une notification comme lue', async () => {
    await seConnecter('24G00333');
    const liste = await serviceNotifications.lister({ lu: false });
    const cible = liste.donnees[0];
    await serviceNotifications.marquerLue(cible.id);
    const apres = await serviceNotifications.lister({ lu: false });
    expect(apres.donnees.find((n) => n.id === cible.id)).toBeUndefined();
  });
});
