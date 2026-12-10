// Agent MSW navigateur — DONNÉES DE DÉMONSTRATION (VITE_USE_MOCKS).
import { setupWorker } from 'msw/browser';
import { gestionnaires } from './index';

export const agent = setupWorker(...gestionnaires);
