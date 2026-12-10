// Pagination conforme au contrat : meta.pagination {page, pages, total}.
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from '../../utils/cx';

export default function Pagination({ page = 1, pages = 1, total, onChange }) {
  if (pages <= 1) return null;

  const numeros = [];
  const debut = Math.max(1, page - 1);
  const fin = Math.min(pages, page + 1);
  for (let i = debut; i <= fin; i += 1) numeros.push(i);

  return (
    <nav
      className="flex flex-col items-center justify-between gap-3 sm:flex-row"
      aria-label="Pagination"
    >
      <p className="text-sm text-ink-muted">
        {total != null ? `${total} résultat${total > 1 ? 's' : ''}` : ''}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label="Page précédente"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-ink-soft transition-colors hover:bg-surface-alt disabled:opacity-40"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        {debut > 1 && <span className="px-1 text-ink-muted">…</span>}
        {numeros.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-current={n === page ? 'page' : undefined}
            className={cx(
              'flex h-10 min-w-10 items-center justify-center rounded-lg border px-2 text-sm font-medium transition-colors',
              n === page
                ? 'border-primary bg-primary text-on-primary'
                : 'border-line bg-surface text-ink-soft hover:bg-surface-alt'
            )}
          >
            {n}
          </button>
        ))}
        {fin < pages && <span className="px-1 text-ink-muted">…</span>}
        <button
          type="button"
          aria-label="Page suivante"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-ink-soft transition-colors hover:bg-surface-alt disabled:opacity-40"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
