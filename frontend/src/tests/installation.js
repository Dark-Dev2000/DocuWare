// Installation des tests : MSW (contrat), jest-dom, polyfills jsdom.
import '@testing-library/jest-dom/vitest';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { serveur } from '../mocks/serveur';

// matchMedia minimal (jsdom ne le fournit pas)
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (requete) => ({
    matches: false,
    media: requete,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

// Les parcours sont vérifiés en français (langue de référence du contrat) ;
// en jsdom, navigator.language vaut 'en-US' : on épingle la langue choisie.
localStorage.setItem('docuware.langue', 'fr');

beforeAll(() => serveur.listen({ onUnhandledRequest: 'warn' }));
afterEach(() => serveur.resetHandlers());
afterAll(() => serveur.close());
