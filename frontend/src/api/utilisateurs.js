// Service Utilisateurs (administration) — contrat §3.2 (5 endpoints)
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceUtilisateurs = {
  lister: ({ role, statutCompte, q, page = 1, taillePage = 20, tri = 'recent' } = {}) =>
    client.get('/utilisateurs', {
      params: construireParams({
        role, statut_compte: statutCompte, q, page, taille_page: taillePage, tri,
      }),
    }),
  detail: (id) => client.get(`/utilisateurs/${id}`),
  modifier: (id, corps) => client.patch(`/utilisateurs/${id}`, corps),
  supprimer: (id) => client.delete(`/utilisateurs/${id}`),
  avertissements: (id, { page = 1, taillePage = 50 } = {}) =>
    client.get(`/utilisateurs/${id}/avertissements`, {
      params: construireParams({ page, taille_page: taillePage }),
    }),
};
