// Service Documents et versions — contrat §3.4 (13 endpoints)
// Les uploads sont en multipart/form-data avec les clés exactes du contrat.
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceDocuments = {
  lister: (filtres = {}) => client.get('/documents', { params: construireParams(filtres) }),
  deposer: (formData, surProgression) =>
    client.post('/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evenement) => {
        if (evenement.total && surProgression) {
          surProgression(Math.round((evenement.loaded / evenement.total) * 100));
        }
      },
    }),
  detail: (id) => client.get(`/documents/${id}`),
  modifier: (id, corps) => client.patch(`/documents/${id}`, corps),
  supprimer: (id) => client.delete(`/documents/${id}`),
  versions: (id, { tri = 'ancien' } = {}) =>
    client.get(`/documents/${id}/versions`, { params: { tri } }),
  ajouterVersion: (id, formData) =>
    client.post(`/documents/${id}/versions`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  detailVersion: (idVersion) => client.get(`/versions/${idVersion}`),
  telechargement: (idVersion) => client.get(`/versions/${idVersion}/telechargement`),
  apercu: (idVersion) => client.get(`/versions/${idVersion}/apercu`),
  commentaires: (id, { page = 1, taillePage = 20 } = {}) =>
    client.get(`/documents/${id}/commentaires`, {
      params: { page, taille_page: taillePage },
    }),
  ajouterCommentaire: (id, contenu) =>
    client.post(`/documents/${id}/commentaires`, { contenu }),
  archiver: (id) => client.post(`/documents/${id}/archivage`),
};
