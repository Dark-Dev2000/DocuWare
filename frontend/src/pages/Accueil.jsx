// Accueil connecté — résumé selon le rôle, actions rapides,
// notifications non lues et dernières annonces ciblées.
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  FolderSearch, Search, UploadCloud, ScanLine, Bell, Megaphone,
  ClipboardCheck, FileStack, ArrowRight, ChevronRight,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import BadgeRole from '../components/common/BadgeRole';
import BadgeStatut from '../components/common/BadgeStatut';
import EtatVide from '../components/common/EtatVide';
import { serviceAnnonces } from '../api/annonces';
import { serviceDocuments } from '../api/documents';
import { serviceValidation } from '../api/validation';
import { useAuth } from '../context/AuthContext';
import { useCompteurNonLues } from '../hooks/useNotifications';
import { useI18n } from '../i18n';
import { formaterRelatif, heureDeDouala } from '../utils/formats';

const ICONES_ACTIONS = {
  '/explorateur': FolderSearch,
  '/recherche': Search,
  '/depot': UploadCloud,
  '/scan': ScanLine,
  '/mes-depots': FileStack,
  '/validation': ClipboardCheck,
};

export default function Accueil() {
  const { t, langue } = useI18n();
  const { profil } = useAuth();
  const navigate = useNavigate();
  const nonLues = useCompteurNonLues();

  // Dernières annonces visibles (contrat §3.8)
  const annonces = useQuery({
    queryKey: ['annonces', 'accueil', 1],
    queryFn: () => serviceAnnonces.lister({ page: 1, taillePage: 3 }),
  });

  // Résumé selon le rôle : dépôts personnels ou bannette à traiter
  const estModerateurOuPlus = ['MODERATEUR', 'ADMINISTRATEUR'].includes(profil?.role);
  const mesDocuments = useQuery({
    queryKey: ['documents', 'resume-moi'],
    queryFn: () => serviceDocuments.lister({ auteur: 'moi', page: 1, taillePage: 1 }),
  });
  const bannette = useQuery({
    queryKey: ['validation', 'resume'],
    queryFn: () => serviceValidation.bannette({ statut: 'EN_ATTENTE', page: 1, taillePage: 1 }),
    enabled: estModerateurOuPlus,
  });

  const heure = heureDeDouala(langue);
  const salutation = Number(heure.split(':')[0]) < 17 ? t('accueilConnecte.soir') : t('accueilConnecte.soir');
  const salutationCle = Number(heure.split(':')[0]) < 17 ? 'accueilConnecte.bonjour' : 'accueilConnecte.soir';

  const actions = [
    { vers: '/explorateur', cle: 'accueilConnecte.actionExplorer' },
    { vers: '/recherche', cle: 'accueilConnecte.actionRechercher' },
    { vers: '/depot', cle: 'accueilConnecte.actionDeposer' },
    { vers: '/scan', cle: 'accueilConnecte.actionScanner' },
  ];

  return (
    <div className="animer-monter space-y-8">
      {/* Salutation */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-ink-muted">
            {t(salutationCle)} · {heure} (Douala)
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            {t('accueilConnecte.bonjourNom', { prenom: profil?.prenom })}
          </h1>
        </div>
        <BadgeRole role={profil?.role} />
      </div>

      {/* Actions rapides */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {actions.map((a, i) => {
          const Icone = ICONES_ACTIONS[a.vers];
          return (
            <Carte
              key={a.vers}
              interactive
              onClick={() => navigate(a.vers)}
              className="animer-letal flex flex-col gap-3 p-4"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Icone size={19} aria-hidden="true" />
              </span>
              <span className="flex items-center justify-between text-sm font-semibold text-ink">
                {t(a.cle)}
                <ArrowRight size={15} className="text-ink-muted" aria-hidden="true" />
              </span>
            </Carte>
          );
        })}
      </div>

      {/* Résumé selon rôle */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Carte className="p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-ok-bg text-ok">
                <FileStack size={19} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink">{t('accueilConnecte.mesDepots')}</p>
                <p className="text-sm text-ink-muted">
                  {t('accueilConnecte.nombreDepots', {
                    nombre: mesDocuments.data?.meta?.pagination?.total ?? '…',
                  })}
                </p>
              </div>
            </div>
            <Link to="/mes-depots" className="text-sm font-semibold text-accent hover:underline">
              {t('actions.ouvrir')}
            </Link>
          </div>
        </Carte>

        {estModerateurOuPlus ? (
          <Carte className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-wait-bg text-wait">
                  <ClipboardCheck size={19} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{t('bannette.titre')}</p>
                  <p className="text-sm text-ink-muted">
                    {t('bannette.aTraiter', { nombre: bannette.data?.meta?.pagination?.total ?? '…' })}
                  </p>
                </div>
              </div>
              <Link to="/validation" className="text-sm font-semibold text-accent hover:underline">
                {t('actions.ouvrir')}
              </Link>
            </div>
          </Carte>
        ) : (
          <Carte className="p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-info-bg text-info">
                  <Bell size={19} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{t('notifs.titre')}</p>
                  <p className="text-sm text-ink-muted">
                    {nonLues.data > 0
                      ? t('notifs.nonLues', { nombre: nonLues.data })
                      : t('notifs.toutLu')}
                  </p>
                </div>
              </div>
              <Link to="/notifications" className="text-sm font-semibold text-accent hover:underline">
                {t('actions.ouvrir')}
              </Link>
            </div>
          </Carte>
        )}
      </div>

      {/* Dernières annonces */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
            <Megaphone size={18} className="text-primary" aria-hidden="true" />
            {t('accueilConnecte.dernieresAnnonces')}
          </h2>
          <Link to="/annonces" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
            {t('actions.voirTout')} <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>

        {annonces.isLoading ? (
          <div className="space-y-3" aria-hidden="true">
            {[0, 1].map((i) => <div key={i} className="squelette h-24 rounded-xl" />)}
          </div>
        ) : (annonces.data?.donnees ?? []).length === 0 ? (
          <EtatVide
            icone={Megaphone}
            titre={t('annonces.videTitre')}
            description={t('annonces.videTexte')}
          />
        ) : (
          <div className="space-y-3">
            {(annonces.data?.donnees ?? []).map((annonce, i) => (
              <Carte key={annonce.id} className="animer-monter p-4" style={{ animationDelay: `${i * 70}ms` }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                    {t('annonces.cible.' + annonce.typeCible)}
                  </span>
                  <span className="text-xs text-ink-muted">{formaterRelatif(annonce.datePublication, langue)}</span>
                </div>
                <h3 className="mt-2 text-[15px] font-semibold text-ink">{annonce.titre}</h3>
                <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-ink-soft">{annonce.contenu}</p>
              </Carte>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
