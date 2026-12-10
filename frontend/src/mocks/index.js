// Assemblage des handlers MSW — reproduction fidèle du contrat API
// v1.2.0. Utilisé par l'agent navigateur (démonstration) et le
// serveur de tests Vitest.
import { handlersAuth } from './handlers/auth';
import { handlersStructure } from './handlers/structure';
import { handlersDocuments } from './handlers/documents';
import { handlersValidation } from './handlers/validation';
import { handlersDivers } from './handlers/divers';

export const gestionnaires = [
  ...handlersAuth,
  ...handlersStructure,
  ...handlersDocuments,
  ...handlersValidation,
  ...handlersDivers,
];
