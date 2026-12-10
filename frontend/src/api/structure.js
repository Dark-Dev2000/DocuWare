// Service Référentiels académiques — contrat §3.3 (5 endpoints)
// /departements, /filieres, /promotions sont PUBLICS (A1 : inscription).
import client from './client';

export const serviceStructure = {
  departements: () => client.get('/departements'),
  filieres: (idDepartement) =>
    client.get('/filieres', { params: idDepartement ? { id_departement: idDepartement } : {} }),
  promotions: (idFiliere) =>
    client.get('/promotions', { params: idFiliere ? { id_filiere: idFiliere } : {} }),
  modules: (idFiliere) => client.get('/modules', { params: { id_filiere: idFiliere } }),
  referentiels: () => client.get('/referentiels'),
};
