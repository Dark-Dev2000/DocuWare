// Service Authentification — contrat §3.1 (10 endpoints)
import client from './client';

export const serviceAuth = {
  inscription: (corps) => client.post('/auth/inscription', corps),
  verificationEmail: ({ email, code }) =>
    client.post('/auth/verification-email', { email, code }),
  renvoiCode: (email) => client.post('/auth/renvoi-code', { email }),
  connexion: ({ identifiant, motDePasse }) =>
    client.post('/auth/connexion', { identifiant, mot_de_passe: motDePasse }),
  rafraichissement: (refresh) => client.post('/auth/rafraichissement', { refresh }),
  deconnexion: (refresh) => client.post('/auth/deconnexion', { refresh }),
  moi: () => client.get('/auth/moi'),
  motDePasseOubli: (email) => client.post('/auth/mot-de-passe/oubli', { email }),
  reinitialisation: ({ jeton, nouveauMotDePasse }) =>
    client.post('/auth/mot-de-passe/reinitialisation', {
      jeton,
      nouveau_mot_de_passe: nouveauMotDePasse,
    }),
  changerMotDePasse: ({ ancienMotDePasse, nouveauMotDePasse }) =>
    client.patch('/auth/mot-de-passe', {
      ancien_mot_de_passe: ancienMotDePasse,
      nouveau_mot_de_passe: nouveauMotDePasse,
    }),
};
