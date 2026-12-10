// Barre supérieure — desktop : titre courant, raccourcis recherche,
// bascule de thème, bascule de langue, cloche de notifications, avatar.
// Mobile : logo, cloche et avatar (navigation en BottomNav).
import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Bell, Search, LogOut, User, Settings2, Sun, Moon, Languages } from 'lucide-react';
import Logo from '../common/Logo';
import BadgeRole from '../common/BadgeRole';
import { Symbole } from '../common/Logo';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n';
import { useCompteurNonLues } from '../../hooks/useNotifications';
import { initiales } from '../../utils/formats';
import { cx } from '../../utils/cx';

const TITRES = {
  '/accueil': ['nav.accueil'],
  '/explorateur': ['nav.explorateur'],
  '/recherche': ['nav.recherche'],
  '/depot': ['nav.depot'],
  '/scan': ['nav.scan'],
  '/mes-depots': ['nav.mesDepots'],
  '/annonces': ['nav.annonces'],
  '/notifications': ['nav.notifications'],
  '/validation': ['nav.validation'],
  '/admin': ['nav.administration'],
  '/profil': ['nav.profil'],
  '/parametres': ['nav.parametres'],
};

function BoutonIcone({ label, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="relative flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft transition-colors duration-150 hover:bg-surface-alt hover:text-ink"
    >
      {children}
    </button>
  );
}

export default function BarreHaut() {
  const { profil, deconnexion } = useAuth();
  const { theme, basculerTheme } = useTheme();
  const { t, langue, changerLangue } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const nonLues = useCompteurNonLues();
  const [menuOuvert, setMenuOuvert] = useState(false);
  const refMenu = useRef(null);

  useEffect(() => {
    const horsClic = (e) => {
      if (refMenu.current && !refMenu.current.contains(e.target)) setMenuOuvert(false);
    };
    document.addEventListener('mousedown', horsClic);
    return () => document.removeEventListener('mousedown', horsClic);
  }, []);

  const entree = TITRES[location.pathname];
  const titre = entree ? t(entree[0]) : '';
  const nonLuesNombre = nonLues.data ?? 0;

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur md:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Link to="/accueil" className="lg:hidden" aria-label="DocuWare">
          <Symbole taille={30} />
        </Link>
        <h1 className="hidden truncate text-[15px] font-semibold text-ink lg:block">{titre}</h1>
      </div>

      <div className="flex items-center gap-1">
        <BoutonIcone label={t('nav.recherche')} onClick={() => navigate('/recherche')}>
          <Search size={19} aria-hidden="true" />
        </BoutonIcone>

        <BoutonIcone
          label={theme === 'sombre' ? t('parametres.themeClair') : t('parametres.themeSombre')}
          onClick={basculerTheme}
        >
          {theme === 'sombre' ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
        </BoutonIcone>

        <BoutonIcone
          label={t('parametres.langue')}
          onClick={() => changerLangue(langue === 'fr' ? 'en' : 'fr')}
        >
          <span className="flex items-center gap-1 text-[11px] font-bold uppercase">
            <Languages size={17} aria-hidden="true" />
            {langue}
          </span>
        </BoutonIcone>

        <BoutonIcone label={t('nav.notifications')} onClick={() => navigate('/notifications')}>
          <Bell size={19} aria-hidden="true" />
          {nonLuesNombre > 0 && (
            <span className="absolute right-1 top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-reject px-1 text-[10px] font-bold text-white dark:text-[#2E1512]">
              {nonLuesNombre > 99 ? '99+' : nonLuesNombre}
            </span>
          )}
        </BoutonIcone>

        <div className="relative ml-1" ref={refMenu}>
          <button
            type="button"
            onClick={() => setMenuOuvert((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOuvert}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary ring-1 ring-line transition-transform hover:scale-105"
            aria-label={t('nav.menuCompte')}
          >
            {initiales(profil?.nom, profil?.prenom)}
          </button>

          {menuOuvert && (
            <div
              role="menu"
              className="animer-letal absolute right-0 top-12 w-60 overflow-hidden rounded-xl border border-line bg-surface shadow-pop"
            >
              <div className="border-b border-line px-4 py-3">
                <p className="truncate text-sm font-semibold text-ink">
                  {profil?.prenom} {profil?.nom}
                </p>
                <p className="mt-0.5 truncate text-xs text-ink-muted">{profil?.matricule}</p>
                <div className="mt-2">
                  <BadgeRole role={profil?.role} />
                </div>
              </div>
              <div className="p-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOuvert(false); navigate('/profil'); }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-ink-soft transition-colors hover:bg-surface-alt hover:text-ink"
                >
                  <User size={16} aria-hidden="true" /> {t('nav.profil')}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOuvert(false); navigate('/parametres'); }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-ink-soft transition-colors hover:bg-surface-alt hover:text-ink"
                >
                  <Settings2 size={16} aria-hidden="true" /> {t('nav.parametres')}
                </button>
                <div className="my-1 border-t border-line" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOuvert(false); deconnexion(); }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-reject transition-colors hover:bg-reject-bg"
                >
                  <LogOut size={16} aria-hidden="true" /> {t('actions.deconnexion')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
