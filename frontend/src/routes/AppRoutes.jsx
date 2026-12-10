// Arborescence des routes — code splitting par route (React.lazy),
// gardes par rôle, écrans système dédiés.
import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { GarderAuth, GarderRole, PubliqueSeulement, EcranDemarrage } from './gardes';
import { useAuth } from '../context/AuthContext';

const AccueilPublique = lazy(() => import('../pages/AccueilPublique'));
const Connexion = lazy(() => import('../pages/Connexion'));
const Inscription = lazy(() => import('../pages/Inscription'));
const Verification = lazy(() => import('../pages/Verification'));
const MotDePasseOublie = lazy(() => import('../pages/MotDePasseOublie'));
const MotDePasseReinitialisation = lazy(() => import('../pages/MotDePasseReinitialisation'));
const CompteSuspendu = lazy(() => import('../pages/CompteSuspendu'));
const Accueil = lazy(() => import('../pages/Accueil'));
const Explorateur = lazy(() => import('../pages/Explorateur'));
const Recherche = lazy(() => import('../pages/Recherche'));
const Document = lazy(() => import('../pages/Document'));
const Depot = lazy(() => import('../pages/Depot'));
const Scan = lazy(() => import('../pages/Scan'));
const MesDepots = lazy(() => import('../pages/MesDepots'));
const Notifications = lazy(() => import('../pages/Notifications'));
const Annonces = lazy(() => import('../pages/Annonces'));
const Bannette = lazy(() => import('../pages/Bannette'));
const Administration = lazy(() => import('../pages/Administration'));
const Profil = lazy(() => import('../pages/Profil'));
const Parametres = lazy(() => import('../pages/Parametres'));
const PermissionRefusee = lazy(() => import('../pages/PermissionRefusee'));
const Introuvable = lazy(() => import('../pages/Introuvable'));

function Suspendre() {
  return (
    <Suspense fallback={<EcranDemarrage />}>
      <Routes>
        {/* ---------- Public ---------- */}
        <Route path="/" element={<AccueilPublique />} />
        <Route path="/connexion" element={<PubliqueSeulement><Connexion /></PubliqueSeulement>} />
        <Route path="/inscription" element={<PubliqueSeulement><Inscription /></PubliqueSeulement>} />
        <Route path="/verification" element={<PubliqueSeulement><Verification /></PubliqueSeulement>} />
        <Route path="/mot-de-passe/oublie" element={<PubliqueSeulement><MotDePasseOublie /></PubliqueSeulement>} />
        <Route path="/mot-de-passe/reinitialisation" element={<PubliqueSeulement><MotDePasseReinitialisation /></PubliqueSeulement>} />
        <Route path="/compte-suspendu" element={<CompteSuspendu />} />

        {/* ---------- Connectés (tous rôles) ---------- */}
        <Route element={<GarderAuth><CoqueLente /></GarderAuth>}>
          <Route path="/accueil" element={<Accueil />} />
          <Route path="/explorateur" element={<Explorateur />} />
          <Route path="/recherche" element={<Recherche />} />
          <Route path="/documents/:id" element={<Document />} />
          <Route path="/depot" element={<Depot />} />
          <Route path="/scan" element={<Scan />} />
          <Route path="/mes-depots" element={<MesDepots />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/annonces" element={<Annonces />} />
          <Route path="/profil" element={<Profil />} />
          <Route path="/parametres" element={<Parametres />} />

          {/* ---------- Modérateur et admin ---------- */}
          <Route path="/validation" element={
            <GarderRole roles={['MODERATEUR', 'ADMINISTRATEUR']}><Bannette /></GarderRole>
          } />
          <Route path="/admin" element={
            <GarderRole roles={['MODERATEUR', 'ADMINISTRATEUR']}><Administration /></GarderRole>
          } />
        </Route>

        {/* ---------- Système ---------- */}
        <Route path="/permission-refusee" element={<PermissionRefusee />} />
        <Route path="/403" element={<Navigate to="/permission-refusee" replace />} />
        <Route path="*" element={<Introuvable />} />
      </Routes>
    </Suspense>
  );
}

// Import différé de la coque (layout authentifié)
const Coque = lazy(() => import('../components/layout/Coque'));
function CoqueLente() {
  return <Coque />;
}

/** Point d'entrée des routes ; attend la fin de l'initialisation de session. */
export default function RoutesApplication() {
  const { initialisation } = useAuth();
  if (initialisation) return <EcranDemarrage />;
  return <Suspendre />;
}
