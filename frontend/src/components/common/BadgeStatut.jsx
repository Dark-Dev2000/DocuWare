// Badge de statut — sémantique couleur du design system :
// EN_ATTENTE ambre, VALIDE vert, REJETE rouge, ARCHIVE gris,
// SUSPENDU rouge foncé. Point pulsé pour les états en attente.
import { cx } from '../../utils/cx';

const MAP = {
  EN_ATTENTE: { classe: 'bg-wait-bg text-wait', pulse: true },
  VALIDE: { classe: 'bg-ok-bg text-ok' },
  REJETE: { classe: 'bg-reject-bg text-reject' },
  REJETEE: { classe: 'bg-reject-bg text-reject' },
  ARCHIVE: { classe: 'bg-archive-bg text-archive' },
  ACTIF: { classe: 'bg-ok-bg text-ok' },
  SUSPENDU: { classe: 'bg-suspended-bg text-suspended' },
  EN_COURS: { classe: 'bg-info-bg text-info', pulse: true },
  TERMINE: { classe: 'bg-ok-bg text-ok' },
  ECHEC: { classe: 'bg-reject-bg text-reject' },
  TRAITEE: { classe: 'bg-ok-bg text-ok' },
};

export default function BadgeStatut({ statut, libelle, className }) {
  const conf = MAP[statut] || { classe: 'bg-archive-bg text-archive' };
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
        conf.classe,
        className
      )}
    >
      {conf.pulse && (
        <span className="h-1.5 w-1.5 rounded-full bg-current animer-battement" aria-hidden="true" />
      )}
      {libelle ?? statut}
    </span>
  );
}
