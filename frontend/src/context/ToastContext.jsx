// =============================================================
// Notifications toast — retours d'expérience non bloquants.
// Types : succes / erreur / info. Auto-retrait après 4,5 s.
// =============================================================
import { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import { cx } from '../utils/cx';

const ToastContext = createContext(null);
let compteur = 0;

const STYLES = {
  succes: { icone: CheckCircle2, classe: 'border-ok/40 bg-ok-bg text-ok' },
  erreur: { icone: XCircle, classe: 'border-reject/40 bg-reject-bg text-reject' },
  info: { icone: Info, classe: 'border-info/40 bg-info-bg text-info' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const minuteurs = useRef(new Map());

  const retirer = useCallback((id) => {
    setToasts((liste) => liste.filter((t) => t.id !== id));
    const m = minuteurs.current.get(id);
    if (m) { clearTimeout(m); minuteurs.current.delete(id); }
  }, []);

  const notifier = useCallback(
    ({ type = 'info', titre, message }) => {
      const id = ++compteur;
      setToasts((liste) => [...liste.slice(-3), { id, type, titre, message }]);
      minuteurs.current.set(id, setTimeout(() => retirer(id), 4500));
      return id;
    },
    [retirer]
  );

  const valeur = useMemo(() => ({ notifier }), [notifier]);

  return (
    <ToastContext.Provider value={valeur}>
      {children}
      <div
        aria-live="polite"
        className="fixed inset-x-4 bottom-24 z-[70] flex flex-col gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:w-96"
      >
        {toasts.map((t) => {
          const style = STYLES[t.type] || STYLES.info;
          const Icone = style.icone;
          return (
            <div
              key={t.id}
              role="status"
              className={cx(
                'animer-monter pointer-events-auto flex items-start gap-3 rounded-xl border bg-surface px-4 py-3 shadow-pop',
                style.classe
              )}
            >
              <Icone size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                {t.titre && <p className="text-sm font-semibold">{t.titre}</p>}
                {t.message && <p className="text-sm text-ink-soft break-words">{t.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => retirer(t.id)}
                aria-label="Fermer"
                className="rounded-md p-1 text-ink-muted transition-colors hover:text-ink"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé dans ToastProvider');
  return ctx;
}
