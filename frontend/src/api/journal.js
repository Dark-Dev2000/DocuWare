// Service Journal et opérations — contrat §3.10 (1) + §3.11 /sante
// (les endpoints /cron/* sont réservés au serveur : le front ne les appelle jamais)
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceJournal = {
  lister: ({ action, idUtilisateur, dateDebut, dateFin, page = 1, taillePage = 20, tri = 'recent' } = {}) =>
    client.get('/journal', {
      params: construireParams({
        action, id_utilisateur: idUtilisateur,
        date_debut: dateDebut, date_fin: dateFin,
        page, taille_page: taillePage, tri,
      }),
    }),
};

export const serviceSante = {
  verifier: () => client.get('/sante'),
};
