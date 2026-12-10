// Utilitaires de rendu pour les tests : fournisseurs complets
// (requêtes, thème, i18n, toasts, routeur mémoire, session).
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../theme/ThemeContext';
import { I18nProvider } from '../i18n';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { serviceAuth } from '../api/auth';
import { definirJetons, jetons } from '../api/client';

export function creerClientRequetes() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } },
  });
}

export function renderAvecFournisseurs(ui, { route = '/' } = {}) {
  return render(
    <QueryClientProvider client={creerClientRequetes()}>
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <MemoryRouter initialEntries={[route]}>
              <AuthProvider>{ui}</AuthProvider>
            </MemoryRouter>
          </ToastProvider>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

/** Se connecte réellement via le contrat (session MSW) et pose les jetons.
 *  Le refresh est persisté pour que AuthProvider recharge le profil au boot. */
export async function seConnecter(identifiant = '24G00333', motDePasse = 'DocuWare2026!') {
  const rep = await serviceAuth.connexion({ identifiant, motDePasse });
  definirJetons({ access: rep.donnees.access, refresh: rep.donnees.refresh, persister: true });
  return rep.donnees.profil;
}

export function jetonsCourants() {
  return jetons;
}
