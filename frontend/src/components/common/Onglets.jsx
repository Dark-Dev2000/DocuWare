// Onglets segmentés — style sobre, indicateur clair, compteurs.
import { cx } from '../../utils/cx';

export default function Onglets({ onglets, actif, onChange, className }) {
  return (
    <div
      className={cx(
        'flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface-alt p-1',
        className
      )}
      role="tablist"
    >
      {onglets.map((o) => {
        const selectionne = o.id === actif;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={selectionne}
            onClick={() => onChange(o.id)}
            className={cx(
              'flex h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-medium transition-all duration-150',
              selectionne
                ? 'bg-surface text-ink shadow-sm'
                : 'text-ink-muted hover:text-ink'
            )}
          >
            {o.libelle}
            {o.compteur != null && (
              <span
                className={cx(
                  'rounded-full px-2 py-0.5 text-xs font-semibold',
                  selectionne ? 'bg-primary-soft text-primary' : 'bg-surface text-ink-muted'
                )}
              >
                {o.compteur}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
