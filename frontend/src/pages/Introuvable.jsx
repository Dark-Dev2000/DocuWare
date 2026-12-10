// 404 — page introuvable.
import { Link } from 'react-router-dom';
import { Compass, ArrowLeft } from 'lucide-react';
import Bouton from '../components/common/Bouton';
import { Symbole } from '../components/common/Logo';
import { useI18n } from '../i18n';

export default function Introuvable() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-bg px-6 text-center">
      <span className="animer-letal mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-surface-alt text-ink-muted">
        <Compass size={36} aria-hidden="true" />
      </span>
      <p className="text-sm font-bold uppercase tracking-widest text-ink-muted">404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{t('introuvable.titre')}</h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-soft">{t('introuvable.texte')}</p>
      <div className="mt-8">
        <Link to="/accueil"><Bouton icone={ArrowLeft}>{t('introuvable.retour')}</Bouton></Link>
      </div>
      <div className="mt-12 opacity-60">
        <Symbole taille={26} />
      </div>
    </div>
  );
}
