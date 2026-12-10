// Fiche document — métadonnées, visionneuse PDF (URL signée, B3),
// historique des versions, commentaires modérés, actions selon rôle
// et statut (nouvelle version A4, édition auteur, archivage, contestation).
import { useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Download, Eye, Pencil, Archive, UploadCloud, MessageSquare,
  Send, Info, Clock, ShieldQuestion,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import BadgeStatut from '../components/common/BadgeStatut';
import Bouton from '../components/common/Bouton';
import { Spinner, SqueletteLignes } from '../components/common/Chargement';
import EtatErreur from '../components/common/EtatErreur';
import Modale from '../components/common/Modale';
import Visionneuse from '../components/common/Visionneuse';
import ModaleNouvelleVersion from '../components/documents/ModaleNouvelleVersion';
import ModaleContestation from '../components/documents/ModaleContestation';
import { serviceDocuments } from '../api/documents';
import { clesDocuments } from '../hooks/useDocuments';
import { useAuth } from '../context/AuthContext';
import { useRoles } from '../hooks/useRoles';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import {
  formaterDateTime, formaterTaille, formaterRelatif, dureeRestante, nomComplet, libelleStatut,
} from '../utils/formats';

export default function Document() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { profil } = useAuth();
  const { estModerateurOuPlus } = useRoles();
  const { notifier } = useToast();
  const { t, langue } = useI18n();

  const [apercuUrl, setApercuUrl] = useState(null);
  const [apercuEnCours, setApercuEnCours] = useState(false);
  const [modaleVersion, setModaleVersion] = useState(false);
  const [modaleContestation, setModaleContestation] = useState(false);

  const requete = useQuery({
    queryKey: clesDocuments.detail(id),
    queryFn: () => serviceDocuments.detail(id),
  });
  const versions = useQuery({
    queryKey: clesDocuments.versions(id),
    queryFn: () => serviceDocuments.versions(id),
  });
  const commentaires = useQuery({
    queryKey: clesDocuments.commentaires(id, 1),
    queryFn: () => serviceDocuments.commentaires(id, { page: 1 }),
  });

  const doc = requete.data?.donnees;
  const monDocument = doc && profil && doc.auteur?.id === profil.id;
  const fenetreOuverte = useMemo(() => {
    if (!doc?.dateExpirationRejet) return false;
    return !dureeRestante(doc.dateExpirationRejet).expire;
  }, [doc]);

  // Mutations
  const telecharger = useMutation({
    mutationFn: (idVersion) => serviceDocuments.telechargement(idVersion),
    onSuccess: (rep) => {
      window.open(rep.donnees.url, '_blank', 'noopener,noreferrer');
      notifier({ type: 'info', message: t('document.lienExpire') });
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  const chargerApercu = async () => {
    setApercuEnCours(true);
    try {
      const rep = await serviceDocuments.apercu(doc.versionCourante.id);
      setApercuUrl(rep.donnees.url);
    } catch (e) {
      notifier({ type: 'erreur', message: e.message });
    } finally {
      setApercuEnCours(false);
    }
  };

  const archiver = useMutation({
    mutationFn: () => serviceDocuments.archiver(doc.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['documents'] });
      notifier({ type: 'succes', message: t('document.archive') });
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  /* ---------- Formulaire commentaire ---------- */
  const [contenu, setContenu] = useState('');
  const [erreurCommentaire, setErreurCommentaire] = useState(null);
  const publierCommentaire = useMutation({
    mutationFn: () => serviceDocuments.ajouterCommentaire(doc.id, contenu.trim()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['documents', 'commentaires'] });
      setContenu('');
      notifier({ type:'info', titre: t('document.commentaireEnvoye'), message: t('document.commentaireModere') });
    },
    onError: (e) => setErreurCommentaire(e.message),
  });

  if (requete.isLoading) {
    return <div className="space-y-4" aria-hidden="true">
      <div className="squelette h-24 rounded-xl" />
      <div className="squelette h-96 rounded-xl" />
    </div>;
  }
  if (requete.isError) return <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />;

  const rejetsFerme = (doc.nombreRejetsConsecutifs ?? 0) >= 3;

  return (
    <div className="animer-monter space-y-6">
      {/* ---------- En-tête ---------- */}
      <div>
        <Link to="/explorateur" className="text-sm font-medium text-accent hover:underline">
          ← {t('nav.explorateur')}
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-snug tracking-tight text-ink sm:text-2xl">{doc.titre}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <BadgeStatut statut={doc.statut} libelle={t('statuts.' + doc.statut)} />
              <span className="rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                {doc.type?.libelle}
              </span>
              <span className="rounded-full bg-surface-alt px-2.5 py-1 text-xs font-medium text-ink-soft">
                {t('document.visibilite.' + doc.visibilite)}
              </span>
              {doc.origine === 'SCAN' && (
                <span className="rounded-full bg-info-bg px-2.5 py-1 text-xs font-semibold text-info">
                  {t('statuts.SCAN')}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Bouton
              variante="primaire" icone={Download} charge={telecharger.isPending}
              onClick={() => telecharger.mutate(doc.versionCourante?.id)}
            >
              {t('document.telecharger')}
            </Bouton>
            {monDocument && (doc.statut === 'VALIDE' || doc.statut === 'REJETE' || doc.statut === 'ARCHIVE') && (
              <Bouton variante="contour" icone={UploadCloud} onClick={() => setModaleVersion(true)}>
                {t('document.nouvelleVersion')}
              </Bouton>
            )}
            {monDocument && (doc.statut === 'EN_ATTENTE' || (doc.origine === 'SCAN' && doc.statut === 'VALIDE')) && (
              <Bouton variante="contour" icone={Pencil} onClick={() => navigate(`/depot?edition=${doc.id}`)}>
                {t('document.modifier')}
              </Bouton>
            )}
            {estModerateurOuPlus && doc.statut !== 'ARCHIVE' && (
              <Bouton variante="fantome" icone={Archive} charge={archiver.isPending} onClick={() => archiver.mutate()}>
                {t('document.archiver')}
              </Bouton>
            )}
          </div>
        </div>
      </div>

      {/* ---------- Alertes selon statut ---------- */}
      {doc.statut === 'REJETE' && monDocument && (
        <div className="rounded-xl border border-reject/30 bg-reject-bg px-4 py-3.5 sm:px-5">
          <p className="flex items-start gap-2.5 text-sm font-semibold text-reject">
            <ShieldQuestion size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
            {t('document.rejeteTitre')}
          </p>
          {dernierMotif(doc) && (
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              <strong className="text-ink">{t('document.motif')} :</strong> {dernierMotif(doc)}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {!fenetreOuverte || rejetsFerme ? (
              <span className="text-sm font-medium text-ink-muted">{t('document.fenetreFermee')}</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-reject">
                <Clock size={13} aria-hidden="true" />
                {t('document.contestationPossible', { duree: dureeRestante(doc.dateExpirationRejet).texte })}
              </span>
            )}
            {fenetreOuverte && !rejetsFerme && (
              <Bouton variante="contour" taille="sm" onClick={() => setModaleContestation(true)}>
                {t('mesDepots.contesterTitre')}
              </Bouton>
            )}
          </div>
        </div>
      )}

      {doc.statut === 'EN_ATTENTE' && monDocument && (
        <div className="flex items-start gap-2.5 rounded-xl border border-wait/40 bg-wait-bg px-4 py-3.5 text-sm text-wait">
          <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>{t('document.enAttenteExplication')}</p>
        </div>
      )}

      {/* ---------- Visionneuse ---------- */}
      <Carte className="overflow-hidden">
        {apercuUrl ? (
          <div className="p-4">
            <Visionneuse url={apercuUrl} titre={doc.titre} />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-4 px-6 py-14 text-center">
            <Eye size={28} className="text-ink-muted" aria-hidden="true" />
            <p className="max-w-sm text-sm leading-relaxed text-ink-soft">{t('document.apercuExplication')}</p>
            <Bouton icone={Eye} charge={apercuEnCours} onClick={chargerApercu}>
              {t('document.chargerApercu')}
            </Bouton>
          </div>
        )}
      </Carte>

      {/* ---------- Métadonnées ---------- */}
      <Carte className="p-5">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-ink-muted">{t('document.metadonnees')}</h2>
        {doc.description && <p className="mb-4 text-[15px] leading-relaxed text-ink-soft">{doc.description}</p>}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3.5 sm:grid-cols-3">
          <Metadonnee libelle={t('document.auteur')} valeur={doc.auteur ? nomComplet(doc.auteur) : t('document.auteurAnonyme')} />
          <Metadonnee libelle={t('structure.departement')} valeur={doc.departement?.nom} />
          <Metadonnee libelle={t('structure.filiere')} valeur={doc.promotion?.filiere?.nom} />
          <Metadonnee libelle={t('structure.promotion')} valeur={doc.promotion ? `${t('structure.niveau')} ${doc.promotion.niveau} · ${doc.promotion.anneeAcademique}` : '—'} />
          <Metadonnee libelle={t('structure.module')} valeur={doc.module?.nom} />
          <Metadonnee libelle={t('document.annee')} valeur={doc.anneeAcademique} />
          <Metadonnee libelle={t('document.taille')} valeur={formaterTaille(doc.versionCourante?.tailleOctets)} />
          <Metadonnee libelle={t('document.deposeLe')} valeur={formaterDateTime(doc.dateCreation, langue)} />
          <Metadonnee libelle={t('document.versions')} valeur={`v${doc.versionCourante?.numeroVersion ?? 1}`} />
        </dl>
      </Carte>

      {/* ---------- Versions ---------- */}
      <Carte className="p-5">
        <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-ink-muted">{t('document.historiqueVersions')}</h2>
        {versions.isLoading ? (
          <SqueletteLignes nombre={2} />
        ) : (
          <ul className="divide-y divide-line">
            {(versions.data?.donnees ?? []).map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 py-3.5 first:pt-0 last:pb-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-xs font-bold text-primary">
                  v{v.numeroVersion}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-ink">
                    {t('document.version')} {v.numeroVersion}
                    <BadgeStatut statut={v.statut} libelle={t('statuts.' + v.statut)} />
                  </p>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {v.commentaire || t('document.sansCommentaire')} · {formaterTaille(v.tailleOctets)} · {formaterDateTime(v.dateDepot, langue)}
                  </p>
                </div>
                <code className="hidden rounded bg-surface-alt px-2 py-1 text-[11px] text-ink-muted sm:block">
                  {v.hashSha256?.slice(0, 12)}…
                </code>
              </li>
            ))}
          </ul>
        )}
      </Carte>

      {/* ---------- Commentaires ---------- */}
      <Carte className="p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
          <MessageSquare size={15} aria-hidden="true" />
          {t('document.commentaires')} ({commentaires.data?.meta?.pagination?.total ?? 0})
        </h2>

        <div className="space-y-3">
          {commentaires.isLoading ? (
            <SqueletteLignes nombre={2} />
          ) : (commentaires.data?.donnees ?? []).length === 0 ? (
            <p className="rounded-lg bg-surface-alt px-4 py-3 text-sm text-ink-muted">{t('document.aucunCommentaire')}</p>
          ) : (
            (commentaires.data?.donnees ?? []).map((c) => (
              <div key={c.id} className="rounded-xl border border-line p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-ink">{nomComplet(c.auteur)}</p>
                  <span className="text-xs text-ink-muted">{formaterRelatif(c.dateDepot, langue)}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{c.contenu}</p>
              </div>
            ))
          )}
        </div>

        {/* Ajouter un commentaire */}
        <div className="mt-5 border-t border-line pt-4">
          {erreurCommentaire && (
            <p role="alert" className="mb-2 rounded-lg bg-reject-bg px-3 py-2 text-xs font-medium text-reject">{erreurCommentaire}</p>
          )}
          <textarea
            rows={3}
            value={contenu}
            onChange={(e) => setContenu(e.target.value)}
            maxLength={2000}
            placeholder={t('document.placeholderCommentaire')}
            className="champ-base resize-y"
            aria-label={t('document.nouveauCommentaire')}
          />
          <div className="mt-2 flex items-center justify-between">
            <p className="text-xs text-ink-muted">{t('document.commentaireModere')}</p>
            <Bouton
              taille="sm" icone={Send}
              charge={publierCommentaire.isPending}
              disabled={contenu.trim().length < 2}
              onClick={() => publierCommentaire.mutate()}
            >
              {t('document.envoyerCommentaire')}
            </Bouton>
          </div>
        </div>
      </Carte>

      {/* Modales partagées */}
      <ModaleNouvelleVersion
        ouvert={modaleVersion} fermer={() => setModaleVersion(false)} document={doc}
        onSucces={() => {
          qc.invalidateQueries({ queryKey: ['documents'] });
          navigate('/mes-depots');
        }}
      />
      <ModaleContestation
        ouvert={modaleContestation} fermer={() => setModaleContestation(false)} document={doc}
        onSucces={() => qc.invalidateQueries({ queryKey: ['moderation', 'requetes'] })}
      />
    </div>
  );
}

function Metadonnee({ libelle, valeur }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{libelle}</dt>
      <dd className="mt-1 text-sm font-medium text-ink">{valeur || '—'}</dd>
    </div>
  );
}

/** Dernier motif de rejet depuis l'historique de statuts. */
function dernierMotif(doc) {
  const historique = doc.historiqueStatuts ?? [];
  const rejet = [...historique].reverse().find((h) => h.statut === 'REJETE' && h.motif);
  return rejet?.motif ?? null;
}
