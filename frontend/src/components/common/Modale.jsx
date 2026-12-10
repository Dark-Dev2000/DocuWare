// Fenêtre modale accessible : portail, fermeture Échap / clic hors,
// animation d'entrée (scale + fade 200 ms), focus initial.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cx } from '../../utils/cx';

const TAILLES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  plein: 'max-w-5xl',
};

export default function Modale({ ouvert, fermer, titre, taille = 'md', children, sansMarge = false }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!ouvert) return undefined;
    const avant = document.activeElement;
    ref.current?.focus();
    const surTouche = (e) => {
      if (e.key === 'Escape') fermer?.();
    };
    document.addEventListener('keydown', surTouche);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', surTouche);
      document.body.style.overflow = '';
      avant?.focus?.();
    };
  }, [ouvert, fermer]);

  if (!ouvert) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="animer-apparaitre absolute inset-0 bg-[rgb(10_18_28/0.55)]"
        onClick={fermer}
        aria-hidden="true"
      />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        className={cx(
          'animer-letal relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-pop sm:rounded-2xl',
          TAILLES[taille]
        )}
      >
        {titre && (
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-ink">{titre}</h2>
            <button
              type="button"
              onClick={fermer}
              aria-label="Fermer"
              className="rounded-lg p-2 text-ink-muted transition-colors hover:bg-surface-alt hover:text-ink"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className={cx('overflow-y-auto', sansMarge ? '' : 'p-5')}>{children}</div>
      </div>
    </div>,
    document.body
  );
}
