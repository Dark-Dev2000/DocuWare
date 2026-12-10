// État d'erreur — affiche le code et le message du contrat API,
// avec une action de reprise.
import { AlertTriangle } from 'lucide-react';
import Bouton from './Bouton';

export default function EtatErreur({ erreur, reessayer, className }) {
  return (
    <div
      className={`animer-monter flex flex-col items-center justify-center rounded-xl border border-line bg-surface px-6 py-12 text-center ${className ?? ''}`}
      role="alert"
    >
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-reject-bg text-reject">
        <AlertTriangle size={26} aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-ink">
        {erreur?.estReseau ? 'Connexion interrompue' : "Une erreur est survenue"}
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink-soft">
        {erreur?.message || 'Erreur inattendue.'}
      </p>
      {erreur?.code && (
        <code className="mt-3 rounded-md bg-surface-alt px-2 py-1 text-xs font-medium text-ink-muted">
          {erreur.code}
          {erreur.sousCode ? ` · ${erreur.sousCode}` : ''}
        </code>
      )}
      {reessayer && (
        <Bouton variante="contour" taille="sm" className="mt-5" onClick={reessayer}>
          Réessayer
        </Bouton>
      )}
    </div>
  );
}
