// Centre de notifications — liste paginée, filtres lu/non lu,
// types iconifiés, marquage unitaire et lecture totale (contrat §3.7).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, CheckCircle2, XCircle, Megaphone, ShieldAlert, FilePlus2,
  RefreshCw, CheckCheck, FileWarning,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import Bouton from '../components/common/Bouton';
import EtatVide from '../components/common/EtatVide';
import EtatErreur from '../components/common/EtatErreur';
import { SqueletteLignes } from '../components/common/Chargement';
import Pagination from '../components/common/Pagination';
import { useNotifications, useMarquerLue, useToutMarquerLu } from '../hooks/useNotifications';
import { useI18n } from '../i18n';
import { formaterDateTime } from '../utils/formats';
import { cx } from '../utils/cx';

const ICONES_TYPE = {
  DEPOT_VALIDE: { icone: CheckCircle2, classe: 'text-ok bg-ok-bg' },
  DEPOT_REJETE: { icone: XCircle, classe: 'text-reject bg-reject-bg' },
  RELANCE_MODERATEUR: { icone: RefreshCw, classe: 'text-wait bg-wait-bg' },
  NOUVEAU_DOCUMENT: { icone: FilePlus2, classe: 'text-info bg-info-bg' },
  AVERTISSEMENT: { icone: ShieldAlert, classe: 'text-suspended bg-suspended-bg' },
  ANNONCE: { icone: Megaphone, classe: 'text-primary bg-primary-soft' },
  CONTESTATION: { icone: FileWarning, classe: 'text-wait bg-wait-bg' },
  COMPTE_SUSPENDU: { icone: ShieldAlert, classe: 'text-suspended bg-suspended-bg' },
};

export default function Notifications() {
  const { t, langue } = useI18n();
  const navigate = useNavigate();
  const [filtre, setFiltre] = useState('toutes'); // toutes | non-lues
  const [page, setPage] = useState(1);

  const requete = useNotifications({
    lu: filtre === 'non-lues' ? false : undefined,
    page,
    taillePage: 15,
  });
  const marquerLue = useMarquerLue();
  const toutMarquerLu = useToutMarquerLu();

  const liste = requete.data?.donnees ?? [];
  const meta = requete.data?.meta?.pagination;

  const ouvrir = (notification) => {
    if (!notification.lu) marquerLue.mutate(notification.id);
    if (notification.lien?.startsWith('/')) navigate(notification.lien);
  };

  return (
    <div className="animer-monter space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{t('notifs.titre')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('notifs.sousTitre')}</p>
        </div>
        <Bouton
          variante="contour" taille="sm" icone={CheckCheck}
          charge={toutMarquerLu.isPending}
          onClick={() => toutMarquerLu.mutate()}
        >
          {t('notifs.toutMarquerLu')}
        </Bouton>
      </div>

      <div className="flex gap-2">
        {[
          { id: 'toutes', libelle: t('notifs.toutes') },
          { id: 'non-lues', libelle: t('notifs.nonLuesFiltre') },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => { setFiltre(f.id); setPage(1); }}
            className={cx(
              'rounded-full px-4 py-2 text-xs font-semibold transition-colors',
              filtre === f.id ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
            )}
          >
            {f.libelle}
          </button>
        ))}
      </div>

      {requete.isLoading ? (
        <SqueletteLignes nombre={5} />
      ) : requete.isError ? (
        <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide
          icone={Bell}
          titre={t('notifs.videTitre')}
          description={t('notifs.videTexte')}
        />
      ) : (
        <>
          <div className="space-y-2.5">
            {liste.map((n, i) => {
              const conf = ICONES_TYPE[n.type] ?? { icone: Bell, classe: 'text-ink-muted bg-surface-alt' };
              const Icone = conf.icone;
              return (
                <Carte
                  key={n.id}
                  className={cx(
                    'animer-monter cursor-pointer p-4 transition-colors hover:border-line-strong',
                    !n.lu && 'border-l-4 border-l-accent'
                  )}
                  style={{ animationDelay: `${i * 40}ms` }}
                  onClick={() => ouvrir(n)}
                >
                  <div className="flex items-start gap-3.5">
                    <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', conf.classe)}>
                      <Icone size={18} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink">{t('notifs.types.' + n.type)}</p>
                        {!n.lu && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-label={t('notifs.nonLue')} />
                        )}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-ink-soft">{n.contenu}</p>
                      <p className="mt-1.5 text-xs text-ink-muted">{formaterDateTime(n.dateEnvoi, langue)}</p>
                    </div>
                  </div>
                </Carte>
              );
            })}
          </div>
          <Pagination page={meta?.page ?? 1} pages={meta?.pages ?? 1} total={meta?.total} onChange={setPage} />
        </>
      )}
    </div>
  );
}
