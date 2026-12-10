// États de chargement : spinner compact et squelettes de mise en page.
import { Loader2 } from 'lucide-react';
import { cx } from '../../utils/cx';

export function Spinner({ taille = 24, className }) {
  return (
    <div className={cx('flex items-center justify-center py-12', className)} role="status" aria-label="Chargement">
      <Loader2 size={taille} className="animate-spin text-accent" aria-hidden="true" />
    </div>
  );
}

export function Squelette({ className }) {
  return <div className={cx('squelette', className)} aria-hidden="true" />;
}

/** Squelette d'une grille de cartes documents. */
export function SqueletteCartes({ nombre = 6 }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {Array.from({ length: nombre }).map((_, i) => (
        <div key={i} className="rounded-xl border border-line bg-surface p-4 shadow-card">
          <div className="mb-3 flex gap-2">
            <Squelette className="h-6 w-24 rounded-full" />
            <Squelette className="h-6 w-20 rounded-full" />
          </div>
          <Squelette className="h-4 w-full" />
          <Squelette className="mt-2 h-4 w-2/3" />
          <Squelette className="mt-4 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

/** Squelette de lignes de liste. */
export function SqueletteLignes({ nombre = 5 }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: nombre }).map((_, i) => (
        <div key={i} className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center gap-3">
            <Squelette className="h-9 w-9 rounded-lg" />
            <div className="flex-1">
              <Squelette className="h-4 w-2/3" />
              <Squelette className="mt-2 h-3 w-1/3" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
