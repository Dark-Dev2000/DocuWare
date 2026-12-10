// Écran « compte suspendu » — motif générique + contact admin (C4).
// La session a déjà été vidée par le client API (jetons blacklistés).
import { Link } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import CoqueAuth from '../components/layout/CoqueAuth';
import Bouton from '../components/common/Bouton';
import { Symbole } from '../components/common/Logo';
import { useI18n } from '../i18n';

export default function CompteSuspendu() {
  const { t } = useI18n();
  return (
    <CoqueAuth titre={t('suspendu.titre')} sousTitre={t('suspendu.sousTitre')}>
      <div className="animer-letal">
        <div className="rounded-xl border border-suspended/30 bg-suspended-bg px-5 py-6 text-center">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface text-suspended">
            <ShieldAlert size={30} aria-hidden="true" />
          </span>
          <p className="text-[15px] font-semibold text-suspended">{t('suspendu.message')}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t('suspendu.contact')}</p>
          <p className="mt-1 text-sm font-medium text-ink">ged@enspd-ud.cm</p>
        </div>

        <div className="mt-6 flex items-center justify-center gap-3">
          <Symbole taille={28} />
          <p className="text-sm text-ink-muted">{t('suspendu.signature')}</p>
        </div>

        <Link to="/connexion" className="mt-8 block">
          <Bouton variante="contour" taille="lg" className="w-full justify-center" icone={LogOut}>
            {t('actions.retourConnexion')}
          </Bouton>
        </Link>
      </div>
    </CoqueAuth>
  );
}
