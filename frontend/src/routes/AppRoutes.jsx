// Arborescence des routes — socle (paquet core) : accueil publique animée,
// notifications in-app, paramètres (thème + langue) et écrans système.
// Les paquets suivants (auth, explorateur, depot-scan, moderation, admin)
// complètent cette arborescence dans leurs propres branches.
import { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import { GarderAuth, EcranDemarrage } from './gardes';

const AccueilPublique = lazy(() => import('../pages/AccueilPublique'));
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

        {/* ---------- Connectés (tous rôles) — socle ---------- */}
        <Route element={<GarderAuth><Coque /></GarderAuth>}>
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
