// Barre latérale desktop (≥ 1024 px) — navigation adaptée au rôle
// du compte authentifié ; les actions interdites sont masquées.
import { NavLink } from 'react-router-dom';
import {
  Home, FolderSearch, Search, UploadCloud, ScanLine, FileStack,
  Megaphone, ClipboardCheck, Settings2, Bell, User, BookOpenCheck,
} from 'lucide-react';
import Logo from '../common/Logo';
import { cx } from '../../utils/cx';
import { useI18n } from '../../i18n';
import { useRoles } from '../../hooks/useRoles';
import { useCompteurNonLues } from '../../hooks/useNotifications';

function Lien({ vers, icone: Icone, libelle, badge }) {
  return (
    <NavLink
      to={vers}
      className={({ isActive }) =>
        cx(
          'group flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150',
          isActive
            ? 'bg-primary-soft text-primary'
            : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icone size={18} className={isActive ? 'text-primary' : 'text-ink-muted group-hover:text-ink-soft'} aria-hidden="true" />
          <span className="flex-1">{libelle}</span>
          {badge > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[11px] font-bold text-on-primary">
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

function Section({ libelle, children }) {
  return (
    <div className="mt-6">
      <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-widest text-ink-muted">
        {libelle}
      </p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

export default function BarreLaterale() {
  const { t } = useI18n();
  const { peutAccederAdmin } = useRoles();
  const nonLues = useCompteurNonLues();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-line bg-surface px-4 py-5 lg:flex">
      <div className="px-1">
        <Logo taille={34} />
      </div>

      <nav className="flex-1 overflow-y-auto pb-4">
        <Section libelle={t('nav.general')}>
          <Lien vers="/accueil" icone={Home} libelle={t('nav.accueil')} />
          <Lien vers="/explorateur" icone={FolderSearch} libelle={t('nav.explorateur')} />
          <Lien vers="/recherche" icone={Search} libelle={t('nav.recherche')} />
        </Section>
        <Section libelle={t('nav.contribuer')}>
          <Lien vers="/depot" icone={UploadCloud} libelle={t('nav.depot')} />
          <Lien vers="/scan" icone={ScanLine} libelle={t('nav.scan')} />
          <Lien vers="/mes-depots" icone={FileStack} libelle={t('nav.mesDepots')} />
        </Section>
        <Section libelle={t('nav.communautaire')}>
          <Lien vers="/annonces" icone={Megaphone} libelle={t('nav.annonces')} />
          <Lien vers="/notifications" icone={Bell} libelle={t('nav.notifications')} badge={nonLues.data ?? 0} />
        </Section>
        {peutAccederAdmin && (
          <Section libelle={t('nav.supervision')}>
            <Lien vers="/validation" icone={ClipboardCheck} libelle={t('nav.validation')} />
            <Lien vers="/admin" icone={BookOpenCheck} libelle={t('nav.administration')} />
          </Section>
        )}
        <Section libelle={t('nav.compte')}>
          <Lien vers="/profil" icone={User} libelle={t('nav.profil')} />
          <Lien vers="/parametres" icone={Settings2} libelle={t('nav.parametres')} />
        </Section>
      </nav>
    </aside>
  );
}
