// En-tête de page réutilisable : titre, sous-titre et actions.
export default function EntetePage({ titre, sousTitre, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{titre}</h1>
        {sousTitre && <p className="mt-1 text-sm text-ink-muted">{sousTitre}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
