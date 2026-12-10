// Serveur MSW pour les tests Vitest (mêmes handlers que le navigateur).
import { setupServer } from 'msw/node';
import { gestionnaires } from './index';

export const serveur = setupServer(...gestionnaires);
