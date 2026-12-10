// Gardes de routes — le rôle vient toujours de /auth/moi (D19) ;
// la référence finale reste le serveur : un 403 mène à l'écran dédié.
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Symbole } from '../components/common/Logo';

export function EcranDemarrage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg">
      <span className="animer-battement">
        <Symbole taille={48} />
      </span>
      <p className="text-sm text-ink-muted">DocuWare · ENSPD</p>
    </div>
  );
}

/** Exige une session active ; détourne vers la connexion avec retour mémorisé. */
export function GarderAuth({ children }) {
  const { profil, initialisation } = useAuth();
  const location = useLocation();

  if (initialisation) return <EcranDemarrage />;
  if (!profil) return <Navigate to="/connexion" replace state={{ de: location.pathname }} />;
  if (profil.statutCompte === 'SUSPENDU') return <Navigate to="/compte-suspendu" replace />;
  return children;
}

/** Exige un rôle précis (MODERATEUR / ADMINISTRATEUR…). */
export function GarderRole({ roles, children }) {
  const { profil } = useAuth();
  if (!roles.includes(profil?.role)) return <Navigate to="/permission-refusee" replace />;
  return children;
}

/** Pages publiques : un utilisateur connecté est renvoyé à l'accueil. */
export function PubliqueSeulement({ children }) {
  const { profil, initialisation } = useAuth();
  if (initialisation) return <EcranDemarrage />;
  if (profil?.statutCompte === 'SUSPENDU') return <Navigate to="/compte-suspendu" replace />;
  if (profil) return <Navigate to="/accueil" replace />;
  return children;
}
