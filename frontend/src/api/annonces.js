// Service Annonces — contrat §3.8 (3 endpoints)
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceAnnonces = {
  lister: ({ page = 1, taillePage = 20, tri = 'recent' } = {}) =>
    client.get('/annonces', {
      params: construireParams({ page, taille_page: taillePage, tri }),
    }),
  publier: ({ titre, contenu, typeCible, idCible }) =>
    client.post('/annonces', {
      titre,
      contenu,
      type_cible: typeCible,
      id_cible: typeCible === 'PUBLIC' ? null : idCible,
    }),
  supprimer: (id) => client.delete(`/annonces/${id}`),
};
