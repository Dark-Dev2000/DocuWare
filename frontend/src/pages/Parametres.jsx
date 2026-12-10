// Paramètres — apparence (thème clair / sombre, 3 couleurs
// principales par palette) et langue (français / anglais).
// Le choix est persisté et appliqué à toute l'application.
import { Check, Sun, Moon, Languages } from 'lucide-react';
import Carte from '../components/common/Carte';
import Logo from '../components/common/Logo';
import { useTheme } from '../theme/ThemeContext';
import { useI18n, LANGUES } from '../i18n';
import { cx } from '../utils/cx';

const PALETTES = {
  clair: {
    nom: 'Lumière académique',
    couleurs: [
      { nom: 'Bleu ENSPD', hex: '#00355F' },
      { nom: 'Bleu Horizon', hex: '#0B72B9' },
      { nom: 'Gris Perle', hex: '#F5F7FA' },
    ],
  },
  sombre: {
    nom: 'Minuit Douala',
    couleurs: [
      { nom: 'Bleu Minuit', hex: '#0B1622' },
      { nom: 'Bleu Clair', hex: '#7CC0F0' },
      { nom: 'Azur', hex: '#3E8FD0' },
    ],
  },
};

export default function Parametres() {
  const { theme, changerTheme } = useTheme();
  const { langue, changerLangue, t } = useI18n();

  return (
    <div className="animer-monter mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('parametres.titre')}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t('parametres.sousTitre')}</p>
      </div>

      {/* Apparence */}
      <Carte className="p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
          <Sun size={15} aria-hidden="true" />
          {t('parametres.apparence')}
        </h2>
        <p className="mb-5 text-sm text-ink-muted">{t('parametres.apparenceAide')}</p>

        <div className="grid gap-4 sm:grid-cols-2">
          {['clair', 'sombre'].map((th) => {
            const palette = PALETTES[th];
            const selectionne = theme === th;
            return (
              <button
                key={th}
                type="button"
                onClick={() => changerTheme(th)}
                aria-pressed={selectionne}
                className={cx(
                  'animer-letal rounded-xl border-2 p-4 text-left transition-all duration-150',
                  selectionne ? 'border-accent shadow-card' : 'border-line bg-surface hover:border-line-strong'
                )}
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold text-ink">
                    {th === 'clair' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
                    {th === 'clair' ? t('parametres.themeClair') : t('parametres.themeSombre')}
                  </span>
                  {selectionne && (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-on-primary">
                      <Check size={14} aria-hidden="true" />
                    </span>
                  )}
                </div>

                {/* Aperçu de la palette */}
                <div
                  className="rounded-lg p-3"
                  style={{
                    backgroundColor: th === 'clair' ? palette.couleurs[2].hex : palette.couleurs[0].hex,
                  }}
                >
                  <div
                    className="rounded-md px-3 py-2 text-xs font-bold"
                    style={{
                      backgroundColor: th === 'clair' ? palette.couleurs[0].hex : palette.couleurs[1].hex,
                      color: th === 'clair' ? '#FFFFFF' : '#081420',
                    }}
                  >
                    {t('parametres.boutonApercu')}
                  </div>
                </div>

                <p className="mt-3 text-xs font-semibold text-ink-soft">{palette.nom}</p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  {palette.couleurs.map((c) => (
                    <span key={c.hex} className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
                      <span className="h-3 w-3 rounded-full border border-line" style={{ backgroundColor: c.hex }} />
                      {c.nom} <code className="text-[10px]">{c.hex}</code>
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </Carte>

      {/* Langue */}
      <Carte className="p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
          <Languages size={15} aria-hidden="true" />
          {t('parametres.langue')}
        </h2>
        <p className="mb-5 text-sm text-ink-muted">{t('parametres.langueAide')}</p>

        <div className="grid gap-4 sm:grid-cols-2">
          {LANGUES.map((l) => {
            const selectionne = langue === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => changerLangue(l.code)}
                aria-pressed={selectionne}
                className={cx(
                  'animer-letal flex items-center justify-between rounded-xl border-2 p-4 transition-all duration-150',
                  selectionne ? 'border-accent shadow-card' : 'border-line bg-surface hover:border-line-strong'
                )}
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-xs font-bold uppercase text-primary">
                    {l.code}
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-ink">{l.libelle}</span>
                    <span className="text-xs text-ink-muted">
                      {l.code === 'fr' ? t('parametres.langueParDefaut') : t('parametres.langueSecondaire')}
                    </span>
                  </span>
                </span>
                {selectionne && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-on-primary">
                    <Check size={14} aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-ink-muted">{t('parametres.langueNote')}</p>
      </Carte>

      {/* À propos */}
      <Carte className="flex items-center justify-between gap-4 p-5">
        <Logo taille={30} />
        <div className="text-right">
          <p className="text-xs font-semibold text-ink-soft">DocuWare 1.0.0</p>
          <p className="text-[11px] text-ink-muted">{t('parametres.contrat')} v1.2.0 · 58 endpoints</p>
        </div>
      </Carte>
    </div>
  );
}
