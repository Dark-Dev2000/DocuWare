// Carte document — unité visuelle de l'explorateur et de la recherche.
import { useNavigate } from 'react-router-dom';
import { FileText, ScanLine, MessageSquare, HardDrive } from 'lucide-react';
import Carte from '../common/Carte';
import BadgeStatut from '../common/BadgeStatut';
import { useI18n } from '../../i18n';
import { formaterTaille, formaterRelatif, nomComplet } from '../../utils/formats';

export default function CarteDocument({ document }) {
  const { t, langue } = useI18n();
  const navigate = useNavigate();
  const d = document;

  return (
    <Carte
      interactive
      onClick={() => navigate(`/documents/${d.id}`)}
      className="animer-monter flex h-full flex-col p-4"
      role="link"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && navigate(`/documents/${d.id}`)}
      aria-label={d.titre}
    >
      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
          {d.origine === 'SCAN' && <ScanLine size={12} aria-hidden="true" />}
          <FileText size={12} aria-hidden="true" />
          {d.type?.libelle}
        </span>
        <BadgeStatut statut={d.statut} libelle={t('statuts.' + d.statut)} />
      </div>

      <h3 className="line-clamp-2 flex-1 text-[15px] font-semibold leading-snug text-ink">
        {d.titre}
      </h3>

      <p className="mt-2 text-sm text-ink-soft">
        {d.auteur ? nomComplet(d.auteur) : t('document.auteurAnonyme')}
        {d.module?.nom && <span className="text-ink-muted"> · {d.module.nom}</span>}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3 text-xs text-ink-muted">
        <span className="inline-flex items-center gap-1">
          <HardDrive size={12} aria-hidden="true" />
          {formaterTaille(d.versionCourante?.tailleOctets)}
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageSquare size={12} aria-hidden="true" />
          {d.nombreCommentaires ?? 0}
        </span>
        <span className="ml-auto">{formaterRelatif(d.dateMiseAJour || d.dateCreation, langue)}</span>
      </div>
    </Carte>
  );
}
