// Administration — onglets selon le rôle (admin : tout, modérateur :
// commentaires à modérer). Utilisateurs, requêtes des modérateurs,
// commentaires en file, périmètres de modération, journal d'activité.
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users2, Inbox, MessageSquare, ShieldCheck, ScrollText, Search, Trash2,
  Ban, RotateCcw, Plus, ShieldAlert, CheckCircle2, XCircle,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import BadgeStatut from '../components/common/BadgeStatut';
import Bouton from '../components/common/Bouton';
import EtatVide from '../components/common/EtatVide';
import EtatErreur from '../components/common/EtatErreur';
import { SqueletteLignes } from '../components/common/Chargement';
import Pagination from '../components/common/Pagination';
import Onglets from '../components/common/Onglets';
import Modale from '../components/common/Modale';
import BoiteConfirmation from '../components/common/BoiteConfirmation';
import { serviceUtilisateurs } from '../api/utilisateurs';
import { serviceModeration } from '../api/moderation';
import { serviceJournal } from '../api/journal';
import { serviceStructure } from '../api/structure';
import { useRoles } from '../hooks/useRoles';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import { formaterDateTime, nomComplet, libelleStatut } from '../utils/formats';
import { cx } from '../utils/cx';

export default function Administration() {
  const { t, langue } = useI18n();
  const { estAdmin } = useRoles();
  const [onglet, setOnglet] = useState('utilisateurs');

  const ongletsDef = [
    ...(estAdmin ? [
      { id: 'utilisateurs', libelle: t('admin.utilisateurs') },
      { id: 'requetes', libelle: t('admin.requetes') },
      { id: 'perimetres', libelle: t('admin.perimetres') },
      { id: 'journal', libelle: t('admin.journal') },
    ] : []),
    { id: 'commentaires', libelle: t('admin.commentaires') },
  ];

  return (
    <div className="animer-monter space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('admin.titre')}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t('admin.sousTitre')}</p>
      </div>

      <Onglets onglets={ongletsDef} actif={onglet} onChange={setOnglet} />

      <div className={cx(onglet === 'utilisateurs' && estAdmin && 'visible', onglet !== 'utilisateurs' && 'hidden')}>
        {estAdmin && <PanneauUtilisateurs />}
      </div>
      <div className={cx(onglet === 'requetes' ? 'visible' : 'hidden')}>
        {estAdmin && <PanneauRequetes />}
      </div>
      <div className={cx(onglet === 'perimetres' ? 'visible' : 'hidden')}>
        {estAdmin && <PanneauPerimetres />}
      </div>
      <div className={cx(onglet === 'journal' ? 'visible' : 'hidden')}>
        {estAdmin && <PanneauJournal langue={langue} />}
      </div>
      <div className={cx(onglet === 'commentaires' ? 'visible' : 'hidden')}>
        <PanneauCommentaires langue={langue} />
      </div>
    </div>
  );
}

/* ==================== Utilisateurs ==================== */
function PanneauUtilisateurs() {
  const { t, langue } = useI18n();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [statut, setStatut] = useState('');
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [aSupprimer, setASupprimer] = useState(null);
  const [enCours, setEnCours] = useState(false);

  const requete = useQuery({
    queryKey: ['utilisateurs', q, role, statut, page],
    queryFn: () => serviceUtilisateurs.lister({ q, role, statutCompte: statut, page, taillePage: 10 }),
  });

  const detailRequete = useQuery({
    queryKey: ['utilisateurs', 'detail', detail?.id],
    queryFn: () => serviceUtilisateurs.detail(detail.id),
    enabled: Boolean(detail),
  });

  const modifier = useMutation({
    mutationFn: ({ id, corps }) => serviceUtilisateurs.modifier(id, corps),
    onSuccess: (rep, vars) => {
      qc.invalidateQueries({ queryKey: ['utilisateurs'] });
      notifier({ type: 'succes', message: rep.donnees?.statutCompte === 'ACTIF' && vars.corps.statutCompte === 'ACTIF'
        ? t('admin.compteReactiver') : t('admin.utilisateurModifie') });
      setDetail(null);
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  const supprimer = useMutation({
    mutationFn: (id) => serviceUtilisateurs.supprimer(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['utilisateurs'] });
      notifier({ type: 'succes', message: t('admin.utilisateurSupprime') });
      setASupprimer(null);
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  const avertir = useMutation({
    mutationFn: ({ idUtilisateur, motif }) => serviceModeration.avertir({ idUtilisateur, motif }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['utilisateurs'] });
      notifier({ type: 'succes', message: t('admin.avertissementEnvoye') });
    },
    onError: (e) => notifier({ type: 'erreur', message: e instanceof ApiError ? e.message : t('erreurs.generique') }),
  });

  const liste = requete.data?.donnees ?? [];
  const meta = requete.data?.meta?.pagination;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            className="champ-base pl-10"
            placeholder={t('admin.rechercherUtilisateur')}
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            aria-label={t('admin.rechercherUtilisateur')}
          />
        </div>
        <select className="champ-base sm:w-52" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label={t('admin.filtreRole')}>
          <option value="">{t('admin.tousRoles')}</option>
          {['ETUDIANT', 'ENSEIGNANT', 'MODERATEUR', 'ADMINISTRATEUR'].map((r) => (
            <option key={r} value={r}>{t('roles.' + r.toLowerCase())}</option>
          ))}
        </select>
        <select className="champ-base sm:w-44" value={statut} onChange={(e) => { setStatut(e.target.value); setPage(1); }} aria-label={t('admin.filtreStatut')}>
          <option value="">{t('admin.tousStatuts')}</option>
          {['ACTIF', 'SUSPENDU', 'EN_ATTENTE'].map((s) => (
            <option key={s} value={s}>{libelleStatut(s, langue)}</option>
          ))}
        </select>
      </div>

      {requete.isLoading ? (
        <SqueletteLignes nombre={5} />
      ) : requete.isError ? (
        <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide icone={Users2} titre={t('admin.aucunUtilisateur')} description={t('admin.ajusterFiltres')} />
      ) : (
        <>
          <Carte className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-alt text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <th className="px-4 py-3">{t('admin.utilisateur')}</th>
                    <th className="px-4 py-3">{t('admin.role')}</th>
                    <th className="px-4 py-3">{t('admin.statut')}</th>
                    <th className="px-4 py-3">{t('admin.inscription')}</th>
                    <th className="px-4 py-3 text-right">{t('admin.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((u, i) => (
                    <tr key={u.id} className={cx('border-b border-line last:border-0 transition-colors hover:bg-surface-alt', i % 2 === 1 && 'bg-surface/60')}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{nomComplet(u)}</p>
                        <p className="text-xs text-ink-muted">{u.matricule} · {u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-ink-soft">{t('roles.' + u.role.toLowerCase())}</td>
                      <td className="px-4 py-3"><BadgeStatut statut={u.statutCompte} libelle={libelleStatut(u.statutCompte, langue)} /></td>
                      <td className="px-4 py-3 text-xs text-ink-muted">{formaterDateTime(u.dateCreation, langue)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {u.statutCompte === 'SUSPENDU' && (
                            <button
                              type="button"
                              onClick={() => modifier.mutate({ id: u.id, corps: { statut_compte: 'ACTIF' } })}
                              title={t('admin.reactiver')}
                              aria-label={t('admin.reactiver')}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-ok transition-colors hover:bg-ok-bg"
                            >
                              <RotateCcw size={15} aria-hidden="true" />
                            </button>
                          )}
                          {u.statutCompte === 'ACTIF' && u.role !== 'ADMINISTRATEUR' && (
                            <button
                              type="button"
                              onClick={() => modifier.mutate({ id: u.id, corps: { statut_compte: 'SUSPENDU' } })}
                              title={t('admin.suspendre')}
                              aria-label={t('admin.suspendre')}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-wait transition-colors hover:bg-wait-bg"
                            >
                              <Ban size={15} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetail(u)}
                            title={t('admin.detail')}
                            aria-label={t('admin.detail')}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-accent transition-colors hover:bg-accent-soft"
                          >
                            <ShieldCheck size={15} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setASupprimer(u)}
                            title={t('actions.supprimer')}
                            aria-label={t('actions.supprimer')}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-reject transition-colors hover:bg-reject-bg"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Carte>
          <Pagination page={meta?.page ?? 1} pages={meta?.pages ?? 1} total={meta?.total} onChange={setPage} />
        </>
      )}

      {/* Détail : rôle + avertissements */}
      <Modale ouvert={Boolean(detail)} fermer={() => setDetail(null)} titre={nomComplet(detail)} taille="md">
        {detail && (
          <div className="space-y-4">
            <p className="text-sm text-ink-soft">{detail.email} · {detail.matricule}</p>
            <div>
              <label htmlFor="role-select" className="mb-1.5 block text-sm font-medium text-ink-soft">{t('admin.role')}</label>
              <select
                id="role-select"
                className="champ-base"
                value={detail.role}
                onChange={(e) => modifier.mutate({ id: detail.id, corps: { role: e.target.value } })}
              >
                {['ETUDIANT', 'ENSEIGNANT', 'MODERATEUR', 'ADMINISTRATEUR'].map((r) => (
                  <option key={r} value={r}>{t('roles.' + r.toLowerCase())}</option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-ink-muted">{t('admin.roleNote')}</p>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-muted">{t('admin.avertissements')}</h3>
              {detailRequete.isLoading ? (
                <div className="squelette h-14 rounded-lg" />
              ) : (detailRequete.data?.donnees ?? []).length === 0 ? (
                <p className="rounded-lg bg-surface-alt px-3.5 py-2.5 text-sm text-ink-muted">{t('admin.aucunAvertissement')}</p>
              ) : (
                <ul className="space-y-2">
                  {(detailRequete.data?.donnees ?? []).map((a) => (
                    <li key={a.id} className="rounded-lg border border-line px-3.5 py-2.5">
                      <p className="text-sm text-ink-soft">{a.motif}</p>
                      <p className="mt-1 text-xs text-ink-muted">{formaterDateTime(a.dateAvertissement, langue)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <label htmlFor="motif-avertissement" className="mb-1.5 block text-sm font-medium text-ink-soft">{t('admin.nouvelAvertissement')}</label>
              <textarea id="motif-avertissement" rows={2} className="champ-base resize-y" value={detail._motif ?? ''} onChange={(e) => setDetail({ ...detail, _motif: e.target.value })} />
              <Bouton
                taille="sm" icone={ShieldAlert} variante="contour" className="mt-2"
                disabled={!(detail._motif ?? '').trim()}
                charge={avertir.isPending}
                onClick={() => avertir.mutate({ idUtilisateur: detail.id, motif: detail._motif.trim() })}
              >
                {t('admin.avertir')}
              </Bouton>
              <p className="mt-2 text-xs text-ink-muted">{t('admin.avertissementNote')}</p>
            </div>
          </div>
        )}
      </Modale>

      <BoiteConfirmation
        ouvert={Boolean(aSupprimer)}
        fermer={() => setASupprimer(null)}
        titre={t('admin.confirmerSuppression')}
        message={t('admin.messageSuppression', { nom: nomComplet(aSupprimer) })}
        libelleConfirmer={t('actions.supprimer')}
        enCours={supprimer.isPending}
        onConfirmer={() => supprimer.mutate(aSupprimer.id)}
      />
    </div>
  );
}

/* ==================== Requêtes des modérateurs ==================== */
function PanneauRequetes() {
  const { t, langue } = useI18n();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [statutFiltre, setStatutFiltre] = useState('EN_ATTENTE');
  const [page, setPage] = useState(1);
  const [enDecision, setEnDecision] = useState(null);
  const [commentaire, setCommentaire] = useState('');
  const [decision, setDecision] = useState('VALIDE');

  const requete = useQuery({
    queryKey: ['moderation', 'requetes', statutFiltre, page],
    queryFn: () => serviceModeration.requetes({ statut: statutFiltre, page, taillePage: 10 }),
  });

  const decider = useMutation({
    mutationFn: ({ id, d, c }) => serviceModeration.deciderRequete(id, { decision: d, commentaire: c }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['moderation', 'requetes'] });
      qc.invalidateQueries({ queryKey: ['documents'] });
      notifier({ type: 'succes', message: t('admin.requeteTraitee') });
      setEnDecision(null);
      setCommentaire('');
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  const liste = requete.data?.donnees ?? [];
  const meta = requete.data?.meta?.pagination;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {['EN_ATTENTE', 'TRAITEE', 'REJETEE'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => { setStatutFiltre(s); setPage(1); }}
            className={cx(
              'rounded-full px-4 py-2 text-xs font-semibold transition-colors',
              statutFiltre === s ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
            )}
          >
            {t('admin.requeteStatut.' + s)}
          </button>
        ))}
      </div>

      {requete.isLoading ? (
        <SqueletteLignes nombre={4} />
      ) : requete.isError ? (
        <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide icone={Inbox} titre={t('admin.aucuneRequete')} description={t('admin.aucuneRequeteTexte')} />
      ) : (
        <>
          <div className="space-y-3">
            {liste.map((r) => (
              <Carte key={r.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                    {t('admin.requeteType.' + r.type)}
                  </span>
                  <BadgeStatut statut={r.statut} libelle={t('admin.requeteStatut.' + r.statut)} />
                  <span className="text-xs text-ink-muted">{formaterDateTime(r.dateCreation, langue)}</span>
                  {r.statut === 'EN_ATTENTE' && (
                    <Bouton taille="sm" variante="contour" className="ml-auto" onClick={() => { setEnDecision(r); setDecision('VALIDE'); setCommentaire(''); }}>
                      {t('admin.traiter')}
                    </Bouton>
                  )}
                </div>
                {r.document && <p className="mt-2 text-sm font-medium text-ink">{r.document.titre}</p>}
                {r.utilisateurCible && <p className="mt-1 text-sm text-ink-soft">{t('admin.cible')} : {nomComplet(r.utilisateurCible)}</p>}
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{r.motif}</p>
                {r.decisionAdmin && (
                  <p className="mt-2 text-xs text-ink-muted">
                    {t('admin.decision')} : <strong>{t('bannette.' + (r.decisionAdmin === 'VALIDE' ? 'valider' : 'rejeter'))}</strong>
                    {r.commentaire ? ` — ${r.commentaire}` : ''}
                  </p>
                )}
              </Carte>
            ))}
          </div>
          <Pagination page={meta?.page ?? 1} pages={meta?.pages ?? 1} total={meta?.total} onChange={setPage} />
        </>
      )}

      <Modale ouvert={Boolean(enDecision)} fermer={() => setEnDecision(null)} titre={t('admin.traiterRequete')} taille="sm">
        {enDecision && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-soft">{enDecision.motif}</p>
            <div className="flex gap-2">
              {['VALIDE', 'REJETE'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDecision(d)}
                  className={cx(
                    'flex flex-1 items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-colors',
                    decision === d
                      ? d === 'VALIDE' ? 'border-ok bg-ok-bg text-ok' : 'border-reject bg-reject-bg text-reject'
                      : 'border-line bg-surface text-ink-soft'
                  )}
                >
                  {d === 'VALIDE' ? <CheckCircle2 size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
                  {t('bannette.' + (d === 'VALIDE' ? 'valider' : 'rejeter'))}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              className="champ-base resize-y"
              placeholder={t('admin.commentaireDecision')}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Bouton variante="contour" onClick={() => setEnDecision(null)}>{t('actions.annuler')}</Bouton>
              <Bouton
                variante={decision === 'VALIDE' ? 'primaire' : 'danger'}
                charge={decider.isPending}
                onClick={() => decider.mutate({ id: enDecision.id, d: decision, c: commentaire.trim() })}
              >
                {t('admin.confirmerDecision')}
              </Bouton>
            </div>
          </div>
        )}
      </Modale>
    </div>
  );
}

/* ==================== Commentaires à modérer ==================== */
function PanneauCommentaires({ langue }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [page, setPage] = useState(1);

  const requete = useQuery({
    queryKey: ['moderation', 'commentaires', page],
    queryFn: () => serviceModeration.commentaires({ page, taillePage: 10 }),
  });

  const decider = useMutation({
    mutationFn: ({ id, d }) => serviceModeration.decisionCommentaire(id, { decision: d }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['moderation', 'commentaires'] });
      notifier({ type: 'succes', message: t('admin.commentaireTraite') });
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  const liste = requete.data?.donnees ?? [];
  const meta = requete.data?.meta?.pagination;

  return (
    <div className="space-y-4">
      {requete.isLoading ? (
        <SqueletteLignes nombre={4} />
      ) : requete.isError ? (
        <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide icone={MessageSquare} titre={t('admin.aucunCommentaire')} description={t('admin.aucunCommentaireTexte')} />
      ) : (
        <>
          <div className="space-y-3">
            {liste.map((c) => (
              <Carte key={c.id} className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-ink">{nomComplet(c.auteur)}</p>
                  <span className="text-xs text-ink-muted">{formaterDateTime(c.dateDepot, langue)}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{c.contenu}</p>
                {c.document && (
                  <p className="mt-1.5 text-xs text-ink-muted">
                    {t('admin.surDocument')} : « {c.document.titre} »
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <Bouton taille="sm" icone={CheckCircle2} charge={decider.isPending} onClick={() => decider.mutate({ id: c.id, d: 'VALIDE' })}>
                    {t('admin.approuverCommentaire')}
                  </Bouton>
                  <Bouton taille="sm" variante="danger" icone={XCircle} onClick={() => decider.mutate({ id: c.id, d: 'REJETE' })}>
                    {t('admin.rejeterCommentaire')}
                  </Bouton>
                </div>
              </Carte>
            ))}
          </div>
          <Pagination page={meta?.page ?? 1} pages={meta?.pages ?? 1} total={meta?.total} onChange={setPage} />
        </>
      )}
    </div>
  );
}

/* ==================== Périmètres de modération ==================== */
function PanneauPerimetres() {
  const { t, langue } = useI18n();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [nouveau, setNouveau] = useState(false);
  const [aRetirer, setARetirer] = useState(null);

  const requete = useQuery({
    queryKey: ['moderation', 'perimetres'],
    queryFn: () => serviceModeration.perimetres({ taillePage: 50 }),
  });

  const retirer = useMutation({
    mutationFn: (id) => serviceModeration.retirerPerimetre(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['moderation', 'perimetres'] });
      notifier({ type: 'succes', message: t('admin.perimetreRetire') });
      setARetirer(null);
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  const liste = requete.data?.donnees ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-muted">{t('admin.perimetresExplication')}</p>
        <Bouton taille="sm" icone={Plus} onClick={() => setNouveau(true)}>{t('admin.designerPerimetre')}</Bouton>
      </div>

      {requete.isLoading ? (
        <SqueletteLignes nombre={3} />
      ) : requete.isError ? (
        <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide icone={ShieldCheck} titre={t('admin.aucunPerimetre')} description={t('admin.aucunPerimetreTexte')} />
      ) : (
        <div className="space-y-2.5">
          {liste.map((p) => (
            <Carte key={p.id} className="flex items-center justify-between gap-3 p-4">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {nomComplet(p.utilisateur)} · {t('admin.perimetreType.' + p.typePerimetre)}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {p.libelle ?? `#${p.idCible}`} · {t('admin.designeLe')} {formaterDateTime(p.dateDesignation, langue)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setARetirer(p)}
                aria-label={t('admin.retirerPerimetre')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-reject transition-colors hover:bg-reject-bg"
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </Carte>
          ))}
        </div>
      )}

      {nouveau && (
        <ModaleNouveauPerimetre fermer={() => setNouveau(false)} langue={langue} />
      )}

      <BoiteConfirmation
        ouvert={Boolean(aRetirer)}
        fermer={() => setARetirer(null)}
        titre={t('admin.retirerPerimetre')}
        message={t('admin.messageRetraitPerimetre', { nom: nomComplet(aRetirer?.utilisateur) })}
        libelleConfirmer={t('actions.retirer')}
        enCours={retirer.isPending}
        onConfirmer={() => retirer.mutate(aRetirer.id)}
      />
    </div>
  );
}

function ModaleNouveauPerimetre({ fermer, langue }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [idUtilisateur, setIdUtilisateur] = useState('');
  const [typePerimetre, setTypePerimetre] = useState('FILIERE');
  const [idCible, setIdCible] = useState('');
  const [erreur, setErreur] = useState(null);

  const utilisateurs = useQuery({
    queryKey: ['utilisateurs', 'perimetres-select'],
    queryFn: () => serviceUtilisateurs.lister({ taillePage: 100 }),
  });
  const filieres = useQuery({
    queryKey: ['structure', 'filieres', 'perimetres'],
    queryFn: () => serviceStructure.filieres(),
  });
  const departements = useQuery({
    queryKey: ['structure', 'departements', 'perimetres'],
    queryFn: () => serviceStructure.departements(),
  });

  const designer = useMutation({
    mutationFn: () => serviceModeration.designerPerimetre({
      idUtilisateur: Number(idUtilisateur),
      typePerimetre,
      idCible: Number(idCible),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['moderation', 'perimetres'] });
      notifier({ type: 'succes', message: t('admin.perimetreDesignee') });
      fermer();
    },
    onError: (e) => setErreur(e instanceof ApiError ? e.message : t('erreurs.generique')),
  });

  const cibles = typePerimetre === 'DEPARTEMENT'
    ? (departements.data?.donnees ?? []).map((d) => ({ valeur: d.id, libelle: d.nom }))
    : (filieres.data?.donnees ?? []).map((f) => ({ valeur: f.id, libelle: `${f.nom} (${f.typeCursus})` }));

  return (
    <Modale ouvert fermer={fermer} titre={t('admin.nouveauPerimetre')} taille="md">
      <div className="space-y-4">
        {erreur && (
          <p role="alert" className="rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm font-medium text-reject">{erreur}</p>
        )}
        <div>
          <label htmlFor="perimetre-utilisateur" className="mb-1.5 block text-sm font-medium text-ink-soft">
            {t('admin.moderaateur')} <span className="text-reject">*</span>
          </label>
          <select id="perimetre-utilisateur" className="champ-base" value={idUtilisateur} onChange={(e) => setIdUtilisateur(e.target.value)}>
            <option value="">{t('actions.choisir')}</option>
            {(utilisateurs.data?.donnees ?? []).map((u) => (
              <option key={u.id} value={u.id}>{nomComplet(u)} — {u.matricule}</option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-ink-muted">{t('admin.moderaateurNote')}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="perimetre-type" className="mb-1.5 block text-sm font-medium text-ink-soft">{t('admin.typePerimetre')} <span className="text-reject">*</span></label>
            <select id="perimetre-type" className="champ-base" value={typePerimetre} onChange={(e) => { setTypePerimetre(e.target.value); setIdCible(''); }}>
              {['FILIERE', 'DEPARTEMENT', 'TRONC_COMMUN'].map((ty) => (
                <option key={ty} value={ty}>{t('admin.perimetreType.' + ty)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="perimetre-cible" className="mb-1.5 block text-sm font-medium text-ink-soft">{t('admin.ciblePerimetre')} <span className="text-reject">*</span></label>
            <select id="perimetre-cible" className="champ-base" value={idCible} onChange={(e) => setIdCible(e.target.value)}>
              <option value="">{t('actions.choisir')}</option>
              {cibles.map((c) => <option key={c.valeur} value={c.valeur}>{c.libelle}</option>)}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Bouton variante="contour" onClick={fermer}>{t('actions.annuler')}</Bouton>
          <Bouton charge={designer.isPending} disabled={!idUtilisateur || !idCible} onClick={() => designer.mutate()}>
            {t('admin.designer')}
          </Bouton>
        </div>
      </div>
    </Modale>
  );
}

/* ==================== Journal d'activité ==================== */
function PanneauJournal({ langue }) {
  const { t } = useI18n();
  const [action, setAction] = useState('');
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [page, setPage] = useState(1);

  const requete = useQuery({
    queryKey: ['journal', action, dateDebut, dateFin, page],
    queryFn: () => serviceJournal.lister({ action, dateDebut, dateFin, page, taillePage: 15 }),
  });

  const liste = requete.data?.donnees ?? [];
  const meta = requete.data?.meta?.pagination;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <input className="champ-base" placeholder={t('admin.filtreAction')} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label={t('admin.filtreAction')} />
        <input type="date" className="champ-base" value={dateDebut} onChange={(e) => { setDateDebut(e.target.value); setPage(1); }} aria-label={t('admin.dateDebut')} />
        <input type="date" className="champ-base" value={dateFin} onChange={(e) => { setDateFin(e.target.value); setPage(1); }} aria-label={t('admin.dateFin')} />
      </div>

      {requete.isLoading ? (
        <SqueletteLignes nombre={5} />
      ) : requete.isError ? (
        <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide icone={ScrollText} titre={t('admin.journalVide')} description={t('admin.ajusterFiltres')} />
      ) : (
        <>
          <Carte className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface-alt text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    <th className="px-4 py-3">{t('admin.action')}</th>
                    <th className="px-4 py-3">{t('admin.cible')}</th>
                    <th className="px-4 py-3">{t('admin.acteur')}</th>
                    <th className="px-4 py-3">{t('admin.date')}</th>
                    <th className="px-4 py-3">{t('admin.details')}</th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((j, i) => (
                    <tr key={j.id} className={cx('border-b border-line last:border-0 hover:bg-surface-alt', i % 2 === 1 && 'bg-surface/60')}>
                      <td className="px-4 py-3"><code className="rounded bg-surface-alt px-1.5 py-0.5 text-xs font-semibold text-primary">{j.action}</code></td>
                      <td className="px-4 py-3 text-xs text-ink-muted">{j.cibleType} #{j.cibleId}</td>
                      <td className="px-4 py-3 text-ink-soft">{nomComplet(j.utilisateur)}</td>
                      <td className="px-4 py-3 text-xs text-ink-muted">{formaterDateTime(j.dateAction, langue)}</td>
                      <td className="px-4 py-3 text-xs text-ink-soft">{j.details || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Carte>
          <Pagination page={meta?.page ?? 1} pages={meta?.pages ?? 1} total={meta?.total} onChange={setPage} />
        </>
      )}
    </div>
  );
}
