// Service Validation — contrat §3.5 (2 endpoints)
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceValidation = {
  bannette: ({ statut = 'EN_ATTENTE', page = 1, taillePage = 20, tri = 'ancien' } = {}) =>
    client.get('/validation/bannette', {
      params: construireParams({ statut, page, taille_page: taillePage, tri }),
    }),
  decision: (idVersion, { decision, motif }) =>
    client.post(`/versions/${idVersion}/decision`, { decision, motif: motif || undefined }),
};
