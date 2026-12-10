// Service Notifications — contrat §3.7 (3 endpoints)
import client from './client';
import { construireParams } from '../utils/formats';

export const serviceNotifications = {
  lister: ({ lu, page = 1, taillePage = 20 } = {}) =>
    client.get('/notifications', {
      params: construireParams({ lu, page, taille_page: taillePage }),
    }),
  marquerLue: (id) => client.post(`/notifications/${id}/lecture`),
  toutMarquerLu: () => client.post('/notifications/lecture-totale'),
};
