import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import './styles/index.css';
import Application from './App';

//Mocks MSW (données de démonstration conformes au contrat) :
//ACTIFS PAR DÉFAUT pour que l'application fonctionne immédiatement
//sans backend. Pour brancher la vraie API, mettre VITE_USE_MOCKS=false
//dans .env — aucun composant n'est modifié.
const utiliserMocks = import.meta.env.VITE_USE_MOCKS !== 'false';

async function preparer() {
  if (utiliserMocks) {
    const { agent } = await import('./mocks/agent');
    await agent.start({ onUnhandledRequest: 'bypass', quiet: true });
  } else {
    // PWA installable : service worker d'assets uniquement (aucune
    // consultation de documents hors ligne au MVP).
    import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }));
  }
  createRoot(document.getElementById('racine')).render(<Application />);
}

preparer();
