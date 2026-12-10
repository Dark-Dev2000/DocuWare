// Mes dépôts — documents de l'utilisateur (auteur=moi, A3), statuts,
// fenêtre de contestation 48 h avec compteur, motifs de rejet visibles,
// nouvelle version et modification des métadonnées.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileStack, Clock, ShieldQuestion, Pencil, UploadCloud, Info,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import BadgeStatut from '../components/common/BadgeStatut';
import EtatVide from '../components/common/EtatVide';
import EtatErreur from '../components/common/EtatErreur';
import { SqueletteLignes } from '../components/common/Chargement';
import Pagination from '../components/common/Pagination';
import Bouton from '../components/common/Bouton';
import Modale from '../components/common/Modale';
import ModaleNouvelleVersion from '../components/documents/ModaleNouvelleVersion';
import ModaleContestation from '../components/documents/ModaleContestation';
import { serviceDocuments } from '../api/documents';
import { useDocuments } from '../hooks/useDocuments';
import { useI18n } from '../i18n';
import { dureeRestante, formaterTaille, formaterRelatif } from '../utils/formats';
import { cx } from '../utils/cx';

const FILTRES = ['tous', 'EN_ATTENTE', 'VALIDE', 'REJETE', 'ARCHIVE'];

export default function MesDepots() {
  const { t, langue } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [statut, setStatut] = useState('tous');
  const [page, setPage] = useState(1);
  const [docVersion, setDocVersion] = useState(null);
  const [docContestation, setDocContestation] = useState(null);
  const [docMotif, setDocMotif] = useState(null);

  const documents = useDocuments(
    { auteur: 'moi', statut: statut === 'tous' ? undefined : statut, page, taillePage: 10 },
    { enabled: true }
  );

  const liste = documents.data?.donnees ?? [];

  return (
    <div className="animer-monter space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{t('mesDepots.titre')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('mesDepots.sousTitre')}</p>
        </div>
        <Link to="/depot">
          <Bouton icone={UploadCloud}>{t('nav.deposer')}</Bouton>
        </Link>
      </div>

      {/* Filtres statut */}
      <div className="flex flex-wrap gap-2">
        {FILTRES.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => { setStatut(f); setPage(1); }}
            className={cx(
              'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
              statut === f ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
            )}
          >
            {f === 'tous' ? t('actions.tous') : t('statuts.' + f)}
          </button>
        ))}
      </div>

      {documents.isLoading ? (
        <SqueletteLignes nombre={4} />
      ) : documents.isError ? (
        <EtatErreur erreur={documents.error} reessayer={() => documents.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide
          icone={FileStack}
          titre={t('mesDepots.videTitre')}
          description={t('mesDepots.videTexte')}
          action={<Link to="/depot"><Bouton>{t('nav.deposer')}</Bouton></Link>}
        />
      ) : (
        <>
          <div className="space-y-3">
            {liste.map((doc, i) => {
              const reste = doc.dateExpirationRejet && !dureeRestante(doc.dateExpirationRejet).expire;
              const rejetsFerme = (doc.nombreRejetsConsecutifs ?? 0) >= 3;
              return (
                <Carte key={doc.id} className="animer-monter p-4 sm:p-5" style={{ animationDelay: `${i * 50}ms` }}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <BadgeStatut statut={doc.statut} libelle={t('statuts.' + doc.statut)} />
                        <span className="text-xs text-ink-muted">
                          {doc.type?.libelle} · {formaterTaille(doc.versionCourante?.tailleOctets)} · {formaterRelatif(doc.dateCreation, langue)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/documents/${doc.id}`)}
                        className="mt-2 block text-left text-[15px] font-semibold text-ink hover:text-accent hover:underline"
                      >
                        {doc.titre}
                      </button>

                      {/* Fenêtre de contestation 48 h */}
                      {doc.statut === 'REJETE' && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {reste ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-reject-bg px-3 py-1 text-xs font-bold text-reject">
                              <Clock size={12} aria-hidden="true" />
                              {t('mesDepots.contestationReste', { duree: dureeRestante(doc.dateExpirationRejet).texte })}
                            </span>
                          ) : (
                            <span className="text-xs text-ink-muted">{t('document.fenetreFermee')}</span>
                          )}
                          {rejetsFerme && (
                            <span className="rounded-full bg-suspended-bg px-3 py-1 text-xs font-bold text-suspended">
                              {t('mesDepots.redpotFerme')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions contextuelles */}
                    <div className="flex flex-wrap items-center gap-2">
                      {doc.statut === 'REJETE' && (
                        <>
                          <Bouton variante="fantome" taille="sm" icone={ShieldQuestion} onClick={() => setDocMotif(doc)}>
                            {t('mesDepots.voirMotif')}
                          </Bouton>
                          {reste && !rejetsFerme && (
                            <Bouton variante="contour" taille="sm" onClick={() => setDocContestation(doc)}>
                              {t('mesDepots.contesterTitre')}
                            </Bouton>
                          )}
                        </>
                      )}
                      {doc.statut === 'EN_ATTENTE' && (
                        <Bouton variante="contour" taille="sm" icone={Pencil} onClick={() => navigate(`/depot?edition=${doc.id}`)}>
                          {t('document.modifier')}
                        </Bouton>
                      )}
                      {(doc.statut === 'VALIDE' || doc.statut === 'REJETE') && !rejetsFerme && (
                        <Bouton variante="contour" taille="sm" icone={UploadCloud} onClick={() => setDocVersion(doc)}>
                          {t('document.nouvelleVersion')}
                        </Bouton>
                      )}
                      <Link to={`/documents/${doc.id}`} className="text-sm font-semibold text-accent hover:underline">
                        {t('actions.consulter')}
                      </Link>
                    </div>
                  </div>
                </Carte>
              );
            })}
          </div>

          <Pagination
            page={documents.data?.meta?.pagination?.page ?? 1}
            pages={documents.data?.meta?.pagination?.pages ?? 1}
            total={documents.data?.meta?.pagination?.total}
            onChange={setPage}
          />
        </>
      )}

      {/* Modale motif de rejet */}
      <ModaleMotifRejet docMotif={docMotif} fermer={() => setDocMotif(null)} />

      <ModaleNouvelleVersion
        ouvert={Boolean(docVersion)} fermer={() => setDocVersion(null)} document={docVersion}
        onSucces={() => qc.invalidateQueries({ queryKey: ['documents'] })}
      />
      <ModaleContestation
        ouvert={Boolean(docContestation)} fermer={() => setDocContestation(null)} document={docContestation}
        onSucces={() => qc.invalidateQueries({ queryKey: ['documents'] })}
      />

      <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
        <Info size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
        {t('mesDepots.rappelFenetre')}
      </p>
    </div>
  );
}

/** Motif de rejet : lu depuis la fiche complète du document. */
function ModaleMotifRejet({ docMotif, fermer }) {
  const { t } = useI18n();
  const detail = useQuery({
    queryKey: ['documents', 'detail', String(docMotif?.id)],
    queryFn: () => serviceDocuments.detail(docMotif.id),
    enabled: Boolean(docMotif),
  });
  const fiche = detail.data?.donnees;
  const historique = fiche?.historiqueStatuts ?? [];
  const rejet = [...historique].reverse().find((h) => h.statut === 'REJETE' && h.motif);

  return (
    <Modale ouvert={Boolean(docMotif)} fermer={fermer} titre={t('mesDepots.motifRejetTitre')} taille="sm">
      {docMotif && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-ink">{docMotif.titre}</p>
          {detail.isLoading ? (
            <div className="squelette h-16 rounded-lg" />
          ) : (
            <p className="rounded-lg bg-reject-bg px-4 py-3 text-sm leading-relaxed text-reject">
              {rejet?.motif || t('mesDepots.motifIndisponible')}
            </p>
          )}
          <p className="text-xs text-ink-muted">{t('mesDepots.motifRejetAide')}</p>
        </div>
      )}
    </Modale>
  );
}
