// Bannette de validation — file EN_ATTENTE du périmètre du modérateur
// (tri ancien d'abord — §2.5), onglets normatifs (EN_ATTENTE/VALIDE/
// REJETE), aperçu PDF inline, décision VALIDE / REJETE avec motif,
// signal des dépôts en attente depuis plus de 48 h (relance).
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ClipboardCheck, Eye, CheckCircle2, XCircle, Clock, Download,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import BadgeStatut from '../components/common/BadgeStatut';
import Bouton from '../components/common/Bouton';
import EtatVide from '../components/common/EtatVide';
import EtatErreur from '../components/common/EtatErreur';
import { SqueletteLignes } from '../components/common/Chargement';
import Pagination from '../components/common/Pagination';
import Onglets from '../components/common/Onglets';
import BoiteConfirmation from '../components/common/BoiteConfirmation';
import Modale from '../components/common/Modale';
import { serviceValidation } from '../api/validation';
import { serviceDocuments } from '../api/documents';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import {
  formaterDateTime, formaterRelatif, formaterTaille, nomComplet, dureeRestante,
} from '../utils/formats';
import { cx } from '../utils/cx';

export default function Bannette() {
  const { t, langue } = useI18n();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [onglet, setOnglet] = useState('EN_ATTENTE');
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState(null);
  const [aperUrl, setAperUrl] = useState(null);
  const [decision, setDecision] = useState(null); // { item, type }
  const [motif, setMotif] = useState('');
  const [erreurDecision, setErreurDecision] = useState(null);

  const requete = useQuery({
    queryKey: ['validation', 'bannette', onglet, page],
    queryFn: () => serviceValidation.bannette({ statut: onglet, page, taillePage: 12 }),
  });

  const decisionsReussies = () => {
    qc.invalidateQueries({ queryKey: ['validation'] });
    qc.invalidateQueries({ queryKey: ['documents'] });
    qc.invalidateQueries({ queryKey: ['notifications'] });
    setSelection(null);
    setAperUrl(null);
    setDecision(null);
    setMotif('');
  };

  const decider = useMutation({
    mutationFn: ({ idVersion, type, motif }) =>
      serviceValidation.decision(idVersion, { decision: type, motif: type === 'REJETE' ? motif : undefined }),
    onSuccess: (rep, variables) => {
      notifier({
        type: 'succes',
        titre: variables.type === 'VALIDE' ? t('bannette.valideeTitre') : t('bannette.rejeteeTitre'),
        message: variables.type === 'VALIDE'
          ? t('bannette.valideeMessage')
          : t('bannette.rejeteeMessage'),
      });
      decisionsReussies();
    },
    onError: (e) => setErreurDecision(e instanceof ApiError ? e.message : t('erreurs.generique')),
  });

  const chargerApercu = async (item) => {
    try {
      const rep = await serviceDocuments.apercu(item.version.id);
      setAperUrl(rep.donnees.url);
    } catch (e) {
      notifier({ type: 'erreur', message: e instanceof ApiError ? e.message : t('erreurs.generique') });
    }
  };

  const liste = requete.data?.donnees ?? [];
  const meta = requete.data?.meta?.pagination;

  // Compteurs d'onglets (une seule requête légère par statut)
  const compteEnAttente = useQuery({
    queryKey: ['validation', 'compteur', 'EN_ATTENTE'],
    queryFn: () => serviceValidation.bannette({ statut: 'EN_ATTENTE', page: 1, taillePage: 1 }),
    select: (r) => r.meta?.pagination?.total ?? 0,
  });

  const ongletsDef = [
    { id: 'EN_ATTENTE', libelle: t('statuts.EN_ATTENTE'), compteur: compteEnAttente.data },
    { id: 'VALIDE', libelle: t('statuts.VALIDE') },
    { id: 'REJETE', libelle: t('statuts.REJETE') },
  ];

  return (
    <div className="animer-monter space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('bannette.titre')}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t('bannette.sousTitre')}</p>
      </div>

      <Onglets onglets={ongletsDef} actif={onglet} onChange={(id) => { setOnglet(id); setPage(1); setSelection(null); setAperUrl(null); }} />

      <div className="grid gap-5 lg:grid-cols-5">
        {/* File de versions */}
        <div className={cx('space-y-3', selection ? 'lg:col-span-2' : 'lg:col-span-5')}>
          {requete.isLoading ? (
            <SqueletteLignes nombre={5} />
          ) : requete.isError ? (
            <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
          ) : liste.length === 0 ? (
            <EtatVide
              icone={ClipboardCheck}
              titre={t('bannette.videTitre')}
              description={t('bannette.videTexte')}
            />
          ) : (
            <>
              {liste.map((item, i) => {
                const attenteLongue = onglet === 'EN_ATTENTE'
                  && dureeRestante(new Date(new Date(item.dateDepot).getTime() + 48 * 3600 * 1000).toISOString()).expire;
                return (
                  <button
                    key={item.idVersion}
                    type="button"
                    onClick={() => { setSelection(item); setAperUrl(null); }}
                    className={cx(
                      'animer-monter block w-full rounded-xl border p-4 text-left transition-all duration-150',
                      selection?.idVersion === item.idVersion
                        ? 'border-primary bg-primary-soft'
                        : 'border-line bg-surface hover:border-line-strong hover:shadow-card'
                    )}
                    style={{ animationDelay: `${i * 40}ms` }}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">{item.document.titre}</p>
                        <p className="mt-1 text-xs text-ink-muted">
                          v{item.version.numeroVersion} · {formaterTaille(item.version.tailleOctets)} · {nomComplet(item.auteur)}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {formaterRelatif(item.dateDepot, langue)} · {item.document.type?.libelle}
                        </p>
                      </div>
                      <BadgeStatut statut={onglet} libelle={t('statuts.' + onglet)} />
                    </div>
                    {attenteLongue && (
                      <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-wait-bg px-2.5 py-1 text-xs font-bold text-wait">
                        <Clock size={12} aria-hidden="true" />
                        {t('bannette.relance')}
                      </span>
                    )}
                  </button>
                );
              })}
              <Pagination page={meta?.page ?? 1} pages={meta?.pages ?? 1} total={meta?.total} onChange={setPage} />
            </>
          )}
        </div>

        {/* Panneau de décision */}
        {selection && (
          <Carte className="animer-glisser lg:col-span-3 lg:sticky lg:top-20 self-start p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold leading-snug text-ink">{selection.document.titre}</h2>
                <p className="mt-1.5 text-sm text-ink-soft">
                  {nomComplet(selection.auteur)} · {selection.document.type?.libelle} · {formaterTaille(selection.version.tailleOctets)}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {t('document.deposeLe')} {formaterDateTime(selection.dateDepot, langue)} (Douala)
                </p>
              </div>
              <BadgeStatut statut={selection.version.statut} libelle={t('statuts.' + selection.version.statut)} />
            </div>

            {/* Aperçu inline */}
            <div className="mt-4">
              {aperUrl ? (
                <iframe src={aperUrl} title={t('bannette.apercu')} className="h-[320px] w-full rounded-lg border border-line bg-white" />
              ) : (
                <button
                  type="button"
                  onClick={() => chargerApercu(selection)}
                  className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-line py-8 text-sm font-medium text-ink-soft transition-colors hover:border-accent hover:text-accent"
                >
                  <Eye size={22} aria-hidden="true" />
                  {t('bannette.chargerApercu')}
                </button>
              )}
            </div>

            {selection.version.commentaire && (
              <p className="mt-3 rounded-lg bg-surface-alt px-3.5 py-2.5 text-sm text-ink-soft">
                « {selection.version.commentaire} »
              </p>
            )}

            {onglet === 'EN_ATTENTE' && (
              <div className="mt-5 border-t border-line pt-4">
                {erreurDecision && (
                  <p role="alert" className="mb-3 rounded-lg bg-reject-bg px-3.5 py-2.5 text-sm font-medium text-reject">{erreurDecision}</p>
                )}
                <textarea
                  rows={3}
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                  placeholder={t('bannette.motifPlaceholder')}
                  className="champ-base resize-y"
                  aria-label={t('bannette.motif')}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Bouton icone={CheckCircle2} onClick={() => { setErreurDecision(null); setDecision({ type: 'VALIDE' }); }}>
                    {t('bannette.valider')}
                  </Bouton>
                  <Bouton
                    variante="danger" icone={XCircle}
                    onClick={() => { setErreurDecision(null); setDecision({ type: 'REJETE' }); }}
                  >
                    {t('bannette.rejeter')}
                  </Bouton>
                  <Bouton
                    variante="fantome" taille="sm" icone={Download}
                    onClick={() => serviceDocuments.telechargement(selection.version.id)
                      .then((rep) => window.open(rep.donnees.url, '_blank', 'noopener,noreferrer'))
                      .catch((e) => notifier({ type: 'erreur', message: e.message }))}
                  >
                    {t('document.telecharger')}
                  </Bouton>
                </div>
                <p className="mt-2.5 text-xs text-ink-muted">{t('bannette.motifRecommande')}</p>
              </div>
            )}
          </Carte>
        )}
      </div>

      {/* Confirmations */}
      <BoiteConfirmation
        ouvert={decision?.type === 'VALIDE'}
        fermer={() => setDecision(null)}
        titre={t('bannette.confirmerValidation')}
        message={t('bannette.messageValidation', { titre: selection?.document.titre })}
        libelleConfirmer="Confirmer"
        variante="primaire"
        enCours={decider.isPending}
        onConfirmer={() => decider.mutate({ idVersion: selection.idVersion, type: 'VALIDE', motif })}
      />
      <BoiteConfirmation
        ouvert={decision?.type === 'REJETE'}
        fermer={() => setDecision(null)}
        titre={t('bannette.confirmerRejet')}
        message={t('bannette.messageRejet', { titre: selection?.document.titre })}
        libelleConfirmer="Confirmer"
        enCours={decider.isPending}
        onConfirmer={() => decider.mutate({ idVersion: selection.idVersion, type: 'REJETE', motif })}
      />
    </div>
  );
}
