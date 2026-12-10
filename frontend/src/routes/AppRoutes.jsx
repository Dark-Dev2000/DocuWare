// Arborescence des routes — paquet explorateur : découverte et lecture
// (accueil connecté, explorateur académique, recherche multicritère,
// fiche document, annonces) au-dessus du socle et du parcours compte.
import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import { GarderAuth, PubliqueSeulement, EcranDemarrage } from './gardes';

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
const Annonces = lazy(() => import('../pages/Annonces'));
const Notifications = lazy(() => import('../pages/Notifications'));
const Parametres = lazy(() => import('../pages/Parametres'));
const PermissionRefusee = lazy(() => import('../pages/PermissionRefusee'));
const Introuvable = lazy(() => import('../pages/Introuvable'));

const Coque = lazy(() => import('../components/layout/Coque'));

export default function RoutesApplication() {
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
        <Route element={<GarderAuth><Coque /></GarderAuth>}>
          <Route path="/accueil" element={<Accueil />} />
          <Route path="/explorateur" element={<Explorateur />} />
          <Route path="/recherche" element={<Recherche />} />
          <Route path="/documents/:id" element={<Document />} />
          <Route path="/annonces" element={<Annonces />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/parametres" element={<Parametres />} />
        </Route>

        {/* ---------- Système ---------- */}
        <Route path="/permission-refusee" element={<PermissionRefusee />} />
        <Route path="*" element={<Introuvable />} />
      </Routes>
    </Suspense>
  );
}
