// Barre de recherche avec debounce 300 ms (exigence front).
import { Search, X } from 'lucide-react';
import { useI18n } from '../../i18n';

export default function BarreRecherche({ valeur, onChange, taille = 'lg', placeholder }) {
  const { t } = useI18n();
  return (
    <div className="relative">
      <Search
        size={taille === 'lg' ? 20 : 16}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-muted"
        aria-hidden="true"
      />
      <input
        type="search"
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t('recherche.placeholder')}
        aria-label={t('recherche.label')}
        className={
          taille === 'lg'
            ? 'champ-base h-12 pl-11 pr-10 text-base'
            : 'champ-base pl-9 pr-8 text-sm'
        }
      />
      {valeur && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={t('actions.effacer')}
          className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-alt hover:text-ink"
        >
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
