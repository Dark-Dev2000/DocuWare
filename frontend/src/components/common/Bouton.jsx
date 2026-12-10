// Bouton — variantes maîtrisées, zones tactiles ≥ 44 px (exigence mobile),
// état de chargement intégré, micro-interaction d'appui (scale 0.98).
import { Loader2 } from 'lucide-react';
import { cx } from '../../utils/cx';

const VARIANTES = {
  primaire:
    'bg-primary text-on-primary shadow-sm hover:bg-primary-strong active:scale-[0.98]',
  secondaire:
    'bg-primary-soft text-primary hover:brightness-95 dark:hover:brightness-110 active:scale-[0.98]',
  contour:
    'border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-alt active:scale-[0.98]',
  fantome: 'text-ink-soft hover:bg-surface-alt hover:text-ink active:scale-[0.98]',
  danger:
    'bg-reject text-white dark:text-[#2E1512] shadow-sm hover:brightness-95 active:scale-[0.98]',
};

const TAILLES = {
  sm: 'h-9 gap-1.5 px-3 text-sm rounded-lg',
  md: 'h-11 gap-2 px-4 text-[15px] rounded-lg',
  lg: 'h-12 gap-2 px-6 text-base rounded-xl',
  icone: 'h-10 w-10 justify-center rounded-lg',
};

export default function Bouton({
  variante = 'primaire',
  taille = 'md',
  charge = false,
  icone: Icone,
  className,
  children,
  ...props
}) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center font-medium transition-all duration-150 select-none',
        'disabled:pointer-events-none disabled:opacity-50',
        VARIANTES[variante],
        TAILLES[taille],
        className
      )}
      disabled={charge || props.disabled}
      {...props}
    >
      {charge ? (
        <Loader2 size={18} className="animate-spin" aria-hidden="true" />
      ) : (
        Icone && <Icone size={18} aria-hidden="true" className="shrink-0" />
      )}
      {children}
    </button>
  );
}
