// =============================================================
// Session utilisateur — AuthContext
//  - au démarrage : restauration du refresh persisté, rotation,
//    puis GET /auth/moi pour hydrater le profil (rôles déduits
//    du compte, jamais d'un formulaire — D19) ;
//  - connexion : POST /auth/connexion puis /auth/moi ;
//  - déconnexion : POST /auth/deconnexion (blacklist du refresh)
//    puis nettoyage complet de la session (C4) ;
//  - suspension : le client API déclenche l'écran dédié.
// =============================================================
import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { serviceAuth } from '../api/auth';
import {
  jetons, definirJetons, viderJetons, restaurerJetonRefresh,
  definirGestionnaireDeconnexion, definirGestionnaireSuspension,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [profil, setProfil] = useState(null);
  const [initialisation, setInitialisation] = useState(true);
  const navigate = useNavigate();

  const viderSession = useCallback(() => {
    viderJetons();
    setProfil(null);
  }, []);

  useEffect(() => {
    definirGestionnaireDeconnexion(() => {
      viderSession();
      navigate('/connexion', { replace: true });
    });
    definirGestionnaireSuspension(() => {
      viderSession();
      navigate('/compte-suspendu', { replace: true });
    });
  }, [navigate, viderSession]);

  // Démarrage : session existante ?
  useEffect(() => {
    (async () => {
      const refresh = restaurerJetonRefresh();
      if (refresh) {
        try {
          const r = await serviceAuth.rafraichissement(refresh);
          definirJetons({ access: r.donnees.access, refresh: r.donnees.refresh });
          const m = await serviceAuth.moi();
          setProfil(m.donnees);
        } catch {
          viderJetons();
        }
      }
      setInitialisation(false);
    })();
  }, []);

  const connexion = useCallback(async ({ identifiant, motDePasse }) => {
    const rep = await serviceAuth.connexion({ identifiant, motDePasse });
    definirJetons({ access: rep.donnees.access, refresh: rep.donnees.refresh });
    const m = await serviceAuth.moi();
    setProfil(m.donnees);
    return m.donnees;
  }, []);

  const deconnexion = useCallback(async () => {
    try {
      if (jetons.refresh) await serviceAuth.deconnexion(jetons.refresh);
    } catch {
      // La session est nettoyée quoi qu'il arrive
    }
    viderSession();
    navigate('/connexion', { replace: true });
  }, [navigate, viderSession]);

  const rafraichirProfil = useCallback(async () => {
    try {
      const m = await serviceAuth.moi();
      setProfil(m.donnees);
      return m.donnees;
    } catch {
      return null;
    }
  }, []);

  const valeur = useMemo(() => ({ profil, initialisation, connexion, deconnexion, rafraichirProfil }), [
    profil, initialisation, connexion, deconnexion, rafraichirProfil,
  ]);

  return <AuthContext.Provider value={valeur}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
