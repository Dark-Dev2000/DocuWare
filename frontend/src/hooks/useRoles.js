// Rôles déduits du compte authentifié (jamais d'un formulaire — D19).
import { useAuth } from '../context/AuthContext';

export function useRoles() {
  const { profil } = useAuth();
  const role = profil?.role ?? null;

  return {
    role,
    estEtudiant: role === 'ETUDIANT',
    estEnseignant: role === 'ENSEIGNANT',
    estModerateur: role === 'MODERATEUR',
    estAdmin: role === 'ADMINISTRATEUR',
    // modérateur et au-delà
    estModerateurOuPlus: role === 'MODERATEUR' || role === 'ADMINISTRATEUR',
    // publication d'annonces (contrat §3.8) : modérateur / enseignant / admin
    peutPublierAnnonce: role === 'MODERATEUR' || role === 'ENSEIGNANT' || role === 'ADMINISTRATEUR',
    // accès à l'espace d'administration (onglets filtrés par rôle)
    peutAccederAdmin: role === 'MODERATEUR' || role === 'ADMINISTRATEUR',
    perimetres: profil?.perimetres ?? [],
  };
}
