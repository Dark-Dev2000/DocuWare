// =============================================================
// Page d'accueil publique « / » — entièrement animée (exigence
// maître d'ouvrage §1.2) : transitions au scroll via
// IntersectionObserver, animations transform/opacity uniquement
// (60 fps), prefers-reduced-motion respecté par le CSS global.
// Présente DocuWare, ses 4 rôles et ses services clés.
// =============================================================
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderSearch, UploadCloud, ScanLine, ClipboardCheck, GraduationCap,
  BookOpen, ShieldCheck, Building2, ArrowRight, Sun, Moon, Languages,
  LibraryBig, ChevronRight,
} from 'lucide-react';
import Reveal from '../components/common/Reveal';
import Bouton from '../components/common/Bouton';
import BadgeStatut from '../components/common/BadgeStatut';
import Logo from '../components/common/Logo';
import { Symbole } from '../components/common/Logo';
import { useDepartements } from '../hooks/useDocuments';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n';

/** Compteur animé à l'entrée dans le viewport (rAF, transform-free). */
function CompteurAnime({ cible, suffixe = '' }) {
  const [valeur, setValeur] = useState(0);
  const ref = useRef(null);
  const [demarre, setDemarre] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setDemarre(true); obs.disconnect(); }
    }, { threshold: 0.4 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!demarre) return undefined;
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduit) { setValeur(cible); return undefined; }
    const debut = performance.now();
    const duree = 1100;
    let image;
    const pas = (t) => {
      const p = Math.min(1, (t - debut) / duree);
      const assoupli = 1 - Math.pow(1 - p, 3);
      setValeur(Math.round(cible * assoupli));
      if (p < 1) image = requestAnimationFrame(pas);
    };
    image = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(image);
  }, [demarre, cible]);

  return (
    <span ref={ref} className="tabular-nums">
      {valeur.toLocaleString()}
      {suffixe}
    </span>
  );
}

/** Composition illustrative du héros (aplats plats, aucune image lourde). */
function CompositionHeros() {
  const { t } = useI18n();
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
      {/* Carte document principale */}
      <div className="animer-flotter rounded-2xl border border-line bg-surface p-5 shadow-pop">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <LibraryBig size={17} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">Cours — Réseaux informatiques</p>
            <p className="text-xs text-ink-muted">Département Génie Informatique</p>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          <div className="h-2.5 w-full rounded-full bg-surface-alt" />
          <div className="h-2.5 w-5/6 rounded-full bg-surface-alt" />
          <div className="h-2.5 w-2/3 rounded-full bg-surface-alt" />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <BadgeStatut statut="VALIDE" libelle={t('statuts.VALIDE')} />
          <span className="text-xs font-medium text-ink-muted">2,4 Mo · PDF</span>
        </div>
      </div>

      {/* Badge validation flottant */}
      <div
        className="animer-flotter absolute -right-3 -top-5 flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-pop sm:-right-6"
        style={{ animationDelay: '0.8s' }}
      >
        <ClipboardCheck size={16} className="text-ok" aria-hidden="true" />
        <span className="text-xs font-semibold text-ink">{t('accueil.heros.bannette')}</span>
      </div>

      {/* Badge scan OCR flottant */}
      <div
        className="animer-flotter absolute -bottom-6 -left-3 flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 shadow-pop sm:-left-8"
        style={{ animationDelay: '1.6s' }}
      >
        <ScanLine size={16} className="text-accent" aria-hidden="true" />
        <span className="text-xs font-semibold text-ink">{t('accueil.heros.scanOcr')}</span>
      </div>

      {/* Liseré décoratif plat */}
      <div className="absolute -z-10 -inset-4 rounded-[28px] border border-line bg-primary-soft/60" />
    </div>
  );
}

export default function AccueilPublique() {
  const { t, langue, changerLangue } = useI18n();
  const { theme, basculerTheme } = useTheme();
  const departements = useDepartements();

  const totalDocuments = (departements.data?.donnees ?? []).reduce(
    (somme, d) => somme + (d.nombreDocuments ?? 0), 0
  );
  const nbDepartements = departements.data?.donnees?.length ?? 0;

  const services = [
    { icone: FolderSearch, titre: t('accueil.service1.titre'), texte: t('accueil.service1.texte') },
    { icone: UploadCloud, titre: t('accueil.service2.titre'), texte: t('accueil.service2.texte') },
    { icone: ScanLine, titre: t('accueil.service3.titre'), texte: t('accueil.service3.texte') },
    { icone: ClipboardCheck, titre: t('accueil.service4.titre'), texte: t('accueil.service4.texte') },
  ];

  const roles = [
    { icone: GraduationCap, titre: t('roles.etudiant'), texte: t('accueil.roleEtudiant') },
    { icone: BookOpen, titre: t('roles.enseignant'), texte: t('accueil.roleEnseignant') },
    { icone: ShieldCheck, titre: t('roles.moderateur'), texte: t('accueil.roleModerateur') },
    { icone: Building2, titre: t('roles.administrateur'), texte: t('accueil.roleAdministrateur') },
  ];

  return (
    <div className="min-h-dvh bg-bg">
      {/* ---------- Barre publique ---------- */}
      <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-6">
          <Logo taille={32} />
          <div className="flex items-center gap-1.5">
            <button
              type="button" onClick={basculerTheme} aria-label={t('parametres.apparence')}
              className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-surface-alt hover:text-ink"
            >
              {theme === 'sombre' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              type="button" onClick={() => changerLangue(langue === 'fr' ? 'en' : 'fr')}
              aria-label={t('parametres.langue')}
              className="flex h-10 items-center justify-center gap-1 rounded-lg px-2 text-[11px] font-bold uppercase text-ink-soft transition-colors hover:bg-surface-alt hover:text-ink"
            >
              <Languages size={17} /> {langue}
            </button>
            <Link to="/connexion" className="hidden sm:block">
              <Bouton variante="contour" taille="sm">{t('auth.connexionTitre')}</Bouton>
            </Link>
            <Link to="/inscription">
              <Bouton taille="sm">{t('auth.inscrire')}</Bouton>
            </Link>
          </div>
        </div>
      </header>

      {/* ---------- Héros ---------- */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 md:px-6 md:pt-20 lg:grid-cols-2 lg:pb-24">
          <div>
            <p className="animer-monter inline-flex items-center gap-2 rounded-full bg-primary-soft px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-primary">
              <Symbole taille={14} />
              {t('accueil.eyebrow')}
            </p>
            <h1
              className="animer-monter mt-5 text-4xl font-bold leading-[1.08] tracking-tight text-ink sm:text-5xl"
              style={{ animationDelay: '80ms' }}
            >
              {t('accueil.titre')}
            </h1>
            <p
              className="animer-monter mt-5 max-w-lg text-base leading-relaxed text-ink-soft sm:text-lg"
              style={{ animationDelay: '160ms' }}
            >
              {t('accueil.sousTitre')}
            </p>
            <div className="animer-monter mt-8 flex flex-wrap items-center gap-3" style={{ animationDelay: '240ms' }}>
              <Link to="/inscription">
                <Bouton taille="lg" icone={ArrowRight}>
                  {t('accueil.ctaInscription')}
                </Bouton>
              </Link>
              <Link to="/connexion">
                <Bouton variante="contour" taille="lg">{t('accueil.ctaConnexion')}</Bouton>
              </Link>
            </div>
            <p className="animer-monter mt-6 text-sm text-ink-muted" style={{ animationDelay: '320ms' }}>
              {t('accueil.reassurance')}
            </p>
          </div>
          <Reveal delai={200} className="pt-6 lg:pt-0">
            <CompositionHeros />
          </Reveal>
        </div>
      </section>

      {/* ---------- Bande de statistiques ---------- */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-y-8 px-4 py-10 sm:grid-cols-4 md:px-6">
          <Reveal className="text-center">
            <p className="text-3xl font-bold text-primary sm:text-4xl">
              <CompteurAnime cible={totalDocuments} />
            </p>
            <p className="mt-1 text-sm text-ink-muted">{t('accueil.statDocuments')}</p>
          </Reveal>
          <Reveal delai={80} className="text-center">
            <p className="text-3xl font-bold text-primary sm:text-4xl">
              <CompteurAnime cible={nbDepartements} />
            </p>
            <p className="mt-1 text-sm text-ink-muted">{t('accueil.statDepartements')}</p>
          </Reveal>
          <Reveal delai={160} className="text-center">
            <p className="text-3xl font-bold text-primary sm:text-4xl">
              <CompteurAnime cible={4} />
            </p>
            <p className="mt-1 text-sm text-ink-muted">{t('accueil.statRoles')}</p>
          </Reveal>
          <Reveal delai={240} className="text-center">
            <p className="text-3xl font-bold text-primary sm:text-4xl">
              <CompteurAnime cible={24} suffixe="/7" />
            </p>
            <p className="mt-1 text-sm text-ink-muted">{t('accueil.statAcces')}</p>
          </Reveal>
        </div>
      </section>

      {/* ---------- Services ---------- */}
      <section className="mx-auto max-w-6xl px-4 py-16 md:px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{t('accueil.servicesTitre')}</h2>
          <p className="mt-3 text-base text-ink-soft">{t('accueil.servicesTexte')}</p>
        </Reveal>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((s, i) => (
            <Reveal key={s.titre} delai={i * 80}>
              <div className="group h-full rounded-xl border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-1 hover:shadow-pop">
                <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary transition-transform duration-200 group-hover:scale-105">
                  <s.icone size={20} aria-hidden="true" />
                </span>
                <h3 className="text-[15px] font-semibold text-ink">{s.titre}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{s.texte}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------- Rôles ---------- */}
      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 md:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{t('accueil.rolesTitre')}</h2>
            <p className="mt-3 text-base text-ink-soft">{t('accueil.rolesTexte')}</p>
          </Reveal>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {roles.map((r, i) => (
              <Reveal key={r.titre} delai={i * 80}>
                <div className="h-full rounded-xl border border-line bg-bg p-5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <r.icone size={17} aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-bold uppercase tracking-wide text-ink">{r.titre}</h3>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">{r.texte}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delai={320} className="mx-auto mt-8 max-w-2xl rounded-xl bg-primary-soft px-5 py-4 text-center">
            <p className="text-sm leading-relaxed text-primary">
              {t('accueil.rolesNote')}
            </p>
          </Reveal>
        </div>
      </section>

      {/* ---------- Comment ça marche ---------- */}
      <section className="mx-auto max-w-6xl px-4 py-16 md:px-6">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{t('accueil.etapesTitre')}</h2>
        </Reveal>
        <ol className="mx-auto mt-10 grid max-w-4xl gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((n, i) => (
            <Reveal key={n} delai={i * 100} as="li">
              <div className="relative h-full rounded-xl border border-line bg-surface p-5">
                <span className="absolute -top-3 left-5 flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-on-primary text-sm font-bold">
                  {n}
                </span>
                <h3 className="mt-3 text-[15px] font-semibold text-ink">{t(`accueil.etape${n}.titre`)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{t(`accueil.etape${n}.texte`)}</p>
              </div>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* ---------- Appel à l'action final ---------- */}
      <section className="mx-auto max-w-6xl px-4 pb-20 md:px-6">
        <Reveal>
          <div className="rounded-2xl bg-primary px-6 py-12 text-center sm:py-16">
            <h2 className="text-2xl font-bold tracking-tight text-on-primary sm:text-3xl">
              {t('accueil.ctaFinalTitre')}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-on-primary/80">
              {t('accueil.ctaFinalTexte')}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to="/inscription">
                <Bouton taille="lg" className="bg-surface text-primary hover:bg-surface/90">
                  {t('accueil.ctaInscription')}
                </Bouton>
              </Link>
              <Link to="/connexion">
                <Bouton
                  taille="lg"
                  className="border border-on-primary/30 bg-transparent text-on-primary hover:bg-on-primary/10"
                >
                  {t('accueil.ctaConnexion')}
                </Bouton>
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ---------- Pied de page ---------- */}
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row md:px-6">
          <div className="flex items-center gap-3">
            <Symbole taille={26} />
            <div>
              <p className="text-sm font-semibold text-ink">DocuWare — ENSPD</p>
              <p className="text-xs text-ink-muted">
                {t('accueil.footerMention')}
              </p>
            </div>
          </div>
          <nav className="flex items-center gap-5 text-sm text-ink-soft" aria-label={t('nav.pied')}>
            <Link to="/connexion" className="transition-colors hover:text-primary">{t('auth.connexionTitre')}</Link>
            <Link to="/inscription" className="inline-flex items-center gap-1 transition-colors hover:text-primary">
              {t('auth.inscrire')} <ChevronRight size={13} aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
