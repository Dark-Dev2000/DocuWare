// Service Modération — contrat §3.9 (9 endpoints)
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceModeration = {
  avertir: ({ idUtilisateur, motif }) =>
    client.post('/moderation/avertissements', {
      id_utilisateur: idUtilisateur,
      motif,
    }),
  commentaires: ({ page = 1, taillePage = 20, tri = 'ancien' } = {}) =>
    client.get('/moderation/commentaires', {
      params: construireParams({ page, taille_page: taillePage, tri }),
    }),
  decisionCommentaire: (idCommentaire, { decision, motif }) =>
    client.post(`/commentaires/${idCommentaire}/decision`, {
      decision,
      motif: motif || undefined,
    }),
  requetes: ({ statut, page = 1, taillePage = 20 } = {}) =>
    client.get('/moderation/requetes', {
      params: construireParams({ statut, page, taille_page: taillePage }),
    }),
  creerRequete: ({ type, motif, idDocument, idUtilisateurCible }) =>
    client.post('/moderation/requetes', {
      type,
      motif,
      id_document: idDocument ?? undefined,
      id_utilisateur_cible: idUtilisateurCible ?? undefined,
    }),
  deciderRequete: (id, { decision, commentaire }) =>
    client.patch(`/moderation/requetes/${id}`, {
      decision,
      commentaire: commentaire || undefined,
    }),
  perimetres: ({ page = 1, taillePage = 50 } = {}) =>
    client.get('/moderation/perimetres', {
      params: construireParams({ page, taille_page: taillePage }),
    }),
  designerPerimetre: ({ idUtilisateur, typePerimetre, idCible }) =>
    client.post('/moderation/perimetres', {
      id_utilisateur: idUtilisateur,
      type_perimetre: typePerimetre,
      id_cible: idCible,
    }),
  retirerPerimetre: (id) => client.delete(`/moderation/perimetres/${id}`),
};
