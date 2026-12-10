// Visionneuse PDF — charge une URL signée reçue du contrat (B3) :
// jamais d'en-tête Authorization dans un lien ; l'URL expire après
// 5 minutes et n'est jamais réaffichée après expiration.
import { useState } from 'react';
import { ExternalLink, Maximize2, FileText } from 'lucide-react';
import Modale from './Modale';
import Bouton from './Bouton';
import { useI18n } from '../../i18n';

export default function Visionneuse({ url, titre, hauteur = 'h-[520px]' }) {
  const { t } = useI18n();
  const [pleinEcran, setPleinEcran] = useState(false);

  if (!url) return null;

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface-alt">
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 text-sm text-ink-soft">
          <FileText size={16} className="shrink-0 text-accent" aria-hidden="true" />
          <span className="truncate font-medium">{titre}</span>
        </div>
        <button
          type="button"
          onClick={() => setPleinEcran(true)}
          aria-label={t('document.pleinEcran')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-surface-alt hover:text-ink"
        >
          <Maximize2 size={16} aria-hidden="true" />
        </button>
      </div>
      <iframe
        src={url}
        title={titre || 'Aperçu du document'}
        className={`w-full ${hauteur} bg-white`}
      />
      <div className="flex items-center justify-between gap-2 border-t border-line bg-surface px-4 py-2.5">
        <p className="text-xs text-ink-muted">{t('document.apercuUrlExpire')}</p>
        <Bouton
          variante="contour"
          taille="sm"
          icone={ExternalLink}
          onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
        >
          {t('document.ouvrirOnglet')}
        </Bouton>
      </div>

      {pleinEcran && (
        <Modale ouvert fermer={() => setPleinEcran(false)} titre={titre} taille="plein" sansMarge>
          <div className="p-4">
            <iframe
              src={url}
              title={titre || 'Aperçu du document'}
              className="h-[70vh] w-full rounded-lg bg-white"
            />
          </div>
        </Modale>
      )}
    </div>
  );
}
