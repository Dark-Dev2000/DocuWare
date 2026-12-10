// Navigation inférieure mobile (< 1024 px) — 5 destinations,
// zones tactiles ≥ 44 px, dépôt central mis en avant.
import { NavLink } from 'react-router-dom';
import { Home, FolderSearch, UploadCloud, Bell, User } from 'lucide-react';
import { useI18n } from '../../i18n';
import { useCompteurNonLues } from '../../hooks/useNotifications';
import { cx } from '../../utils/cx';

export default function BarreBasse() {
  const { t } = useI18n();
  const nonLues = useCompteurNonLues();
  const badge = nonLues.data ?? 0;

  const items = [
    { vers: '/accueil', icone: Home, libelle: t('nav.accueil') },
    { vers: '/explorateur', icone: FolderSearch, libelle: t('nav.explorer') },
    { vers: '/depot', icone: UploadCloud, libelle: t('nav.deposer'), centrale: true },
    { vers: '/notifications', icone: Bell, libelle: t('nav.notifs'), badge },
    { vers: '/profil', icone: User, libelle: t('nav.profil') },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      aria-label={t('nav.principale')}
    >
      <div className="grid grid-cols-5">
        {items.map((item) => (
          <NavLink
            key={item.vers}
            to={item.vers}
            className={({ isActive }) =>
              cx(
                'relative flex min-h-[56px] flex-col items-center justify-center gap-1 py-1.5 transition-colors',
                isActive ? 'text-primary' : 'text-ink-muted'
              )
            }
          >
            {({ isActive }) => (
              <>
                {item.centrale ? (
                  <span
                    className={cx(
                      'flex h-10 w-14 items-center justify-center rounded-xl transition-colors',
                      isActive ? 'bg-primary text-on-primary' : 'bg-primary-soft text-primary'
                    )}
                  >
                    <item.icone size={21} aria-hidden="true" />
                  </span>
                ) : (
                  <span className="relative">
                    <item.icone size={21} aria-hidden="true" />
                    {item.badge > 0 && (
                      <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-reject px-1 text-[10px] font-bold text-white dark:text-[#2E1512]">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    )}
                  </span>
                )}
                <span className={cx('text-[10.5px]', isActive && 'font-semibold')}>{item.libelle}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
