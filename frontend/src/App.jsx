import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import RoutesApplication from './routes/AppRoutes';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeProvider } from './theme/ThemeContext';
import { I18nProvider } from './i18n';

const clientRequetes = new QueryClient({
  defaultOptions: {
    queries: {
      // Les erreurs du contrat sont signifiantes : on ne réessaie
      // qu'en cas d'incident réseau ou serveur.
      retry: (essai, erreur) => essai < 2 && (erreur?.estReseau || erreur?.status >= 500),
      staleTime: 20000,
      refetchOnWindowFocus: false,
    },
  },
});

export default function Application() {
  return (
    <QueryClientProvider client={clientRequetes}>
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <BrowserRouter>
              <AuthProvider>
                <RoutesApplication />
              </AuthProvider>
            </BrowserRouter>
          </ToastProvider>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
