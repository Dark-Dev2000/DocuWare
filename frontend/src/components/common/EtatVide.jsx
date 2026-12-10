// État vide — toujours utile : icône, message clair et action suivante.
export default function EtatVide({ icone: Icone, titre, description, action }) {
  return (
    <div className="animer-monter flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      {Icone && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-surface-alt text-ink-muted">
          <Icone size={26} aria-hidden="true" />
        </div>
      )}
      <h3 className="text-base font-semibold text-ink">{titre}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-muted">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
