// Coque applicative authentifiée : barre latérale desktop,
// barre haute persistante, navigation basse mobile.
import { Outlet } from 'react-router-dom';
import BarreLaterale from './BarreLaterale';
import BarreHaut from './BarreHaut';
import BarreBasse from './BarreBasse';

export default function Coque() {
  return (
    <div className="min-h-dvh">
      <BarreLaterale />
      <div className="flex min-h-dvh flex-col lg:pl-64">
        <BarreHaut />
        <main id="contenu" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 md:px-6 lg:px-8 lg:pb-12">
          <Outlet />
        </main>
      </div>
      <BarreBasse />
    </div>
  );
}
