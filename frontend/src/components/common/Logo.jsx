// Logo DocuWare — monogramme plat (aucun dégradé) : feuille de
// document sur fond bleu ENSPD. Décliné en taille icône + mot-symbole.
export function Symbole({ taille = 32 }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="var(--c-primary)" />
      <rect x="14" y="9" width="20" height="30" rx="3" fill="var(--c-surface)" />
      <rect x="18" y="17" width="12" height="2.5" rx="1.25" fill="var(--c-primary)" />
      <rect x="18" y="23" width="12" height="2.5" rx="1.25" fill="var(--c-primary)" opacity="0.65" />
      <rect x="18" y="29" width="8" height="2.5" rx="1.25" fill="var(--c-primary)" opacity="0.4" />
    </svg>
  );
}

export default function Logo({ taille = 32, avecTexte = true, className }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ''}`}>
      <Symbole taille={taille} />
      {avecTexte && (
        <span className="flex flex-col leading-none">
          <span className="text-[17px] font-bold tracking-tight text-ink">DocuWare</span>
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            GED · ENSPD
          </span>
        </span>
      )}
    </span>
  );
}
