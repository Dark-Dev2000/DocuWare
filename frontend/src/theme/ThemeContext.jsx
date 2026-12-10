// =============================================================
// Thème clair / sombre — DocuWare
// Deux palettes de 3 couleurs principales définies dans index.css :
//  clair « Lumière académique » : #00355F, #0B72B9, #F5F7FA
//  sombre « Minuit Douala » : #0B1622, #7CC0F0, #3E8FD0
// Le choix est persisté ; à la première visite, la préférence
// système de l'utilisateur est respectée.
// =============================================================
import { createContext, useContext, useEffect, useState, useCallback } from 'react';

const CLE_STOCKAGE = 'docuware.theme';
const ThemeContext = createContext(null);

function themeInitial() {
  const enregistre = localStorage.getItem(CLE_STOCKAGE);
  if (enregistre === 'sombre' || enregistre === 'clair') return enregistre;
  const prefereSombre = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  return prefereSombre ? 'sombre' : 'clair';
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(themeInitial);

  useEffect(() => {
    const racine = document.documentElement;
    racine.classList.toggle('dark', theme === 'sombre');
    racine.style.colorScheme = theme === 'sombre' ? 'dark' : 'light';
    localStorage.setItem(CLE_STOCKAGE, theme);
  }, [theme]);

  const changerTheme = useCallback((t) => setTheme(t === 'sombre' ? 'sombre' : 'clair'), []);
  const basculerTheme = useCallback(
    () => setTheme((t) => (t === 'sombre' ? 'clair' : 'sombre')),
    []
  );

  return (
    <ThemeContext.Provider value={{ theme, changerTheme, basculerTheme, estSombre: theme === 'sombre' }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme doit être utilisé dans ThemeProvider');
  return ctx;
}
