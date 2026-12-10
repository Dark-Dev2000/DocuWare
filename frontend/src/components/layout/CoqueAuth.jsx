// Coque des pages publiques d'authentification : panneau institutionnel
// à gauche (desktop), formulaire centré à droite, mobile-first.
import { Link } from 'react-router-dom';
import { FileCheck2, ShieldCheck, ScanLine } from 'lucide-react';
import Logo, { Symbole } from '../common/Logo';
import { useI18n } from '../../i18n';

const ARGUMENTS = [
  { cle: 'auth.arg1', icone: FileCheck2 },
  { cle: 'auth.arg2', icone: ShieldCheck },
  { cle: 'auth.arg3', icone: ScanLine },
];

export default function CoqueAuth({ titre, sousTitre, children, pied }) {
  const { t } = useI18n();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,480px)]">
      {/* Panneau institutionnel — desktop uniquement */}
      <aside className="relative hidden flex-col justify-between bg-primary px-10 py-12 lg:flex">
        <Link to="/" aria-label="DocuWare — retour à l'accueil" className="w-fit">
          <span className="flex items-center gap-3">
            <span className="rounded-xl bg-on-primary/10 p-1.5">
              <Symbole taille={30} />
            </span>
            <span className="text-lg font-bold text-on-primary">DocuWare</span>
          </span>
        </Link>

        <div className="max-w-md">
          <h2 className="text-3xl font-bold leading-snug text-on-primary">
            {t('auth.panTitre')}
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-on-primary/75">
            {t('auth.panTexte')}
          </p>
          <ul className="mt-8 space-y-4">
            {ARGUMENTS.map(({ cle, icone: Icone }) => (
              <li key={cle} className="flex items-center gap-3 text-[15px] text-on-primary/90">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-on-primary/10">
                  <Icone size={17} aria-hidden="true" />
                </span>
                {t(cle)}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-on-primary/50">
          {t('auth.panSignature')}
        </p>
      </aside>

      {/* Colonne formulaire */}
      <div className="flex flex-col bg-bg px-5 py-8 sm:px-8">
        <div className="lg:hidden">
          <Link to="/" aria-label="DocuWare — retour à l'accueil">
            <Logo taille={34} />
          </Link>
        </div>

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <h1 className="text-2xl font-bold tracking-tight text-ink">{titre}</h1>
          {sousTitre && <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{sousTitre}</p>}
          <div className="animer-monter mt-8">{children}</div>
        </main>

        {pied && <div className="mx-auto w-full max-w-md pb-2 text-sm text-ink-soft">{pied}</div>}
      </div>
    </div>
  );
}
