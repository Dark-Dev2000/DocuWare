// Explorateur — navigation Département → Filière → Promotion → Module
// avec compteurs, filtre rapide par type et grille de documents.
import { useState } from 'react';
import {
  Building2, Layers, GraduationCap, BookMarked, ChevronRight,
  FolderSearch, LibraryBig,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import EtatVide from '../components/common/EtatVide';
import EtatErreur from '../components/common/EtatErreur';
import { SqueletteCartes } from '../components/common/Chargement';
import Pagination from '../components/common/Pagination';
import CarteDocument from '../components/documents/CarteDocument';
import {
  useDepartements, useFilieres, usePromotions, useModules, useReferentiels, useDocuments,
} from '../hooks/useDocuments';
import { useI18n } from '../i18n';
import { cx } from '../utils/cx';

export default function Explorateur() {
  const { t } = useI18n();
  const [idDepartement, setIdDepartement] = useState(null);
  const [idFiliere, setIdFiliere] = useState(null);
  const [idPromotion, setIdPromotion] = useState(null);
  const [idModule, setIdModule] = useState(null);
  const [idType, setIdType] = useState(null);
  const [page, setPage] = useState(1);

  const departements = useDepartements();
  const filieres = useFilieres(idDepartement);
  const promotions = usePromotions(idFiliere);
  const modules = useModules(idPromotion);
  const referentiels = useReferentiels();

  const filtres = {
    idDepartement,
    idFiliere,
    idPromotion,
    idModule,
    idType,
    page,
    taillePage: 12,
  };
  const documents = useDocuments(filtres, { enabled: idPromotion != null || idDepartement != null });

  const reinitialiser = () => {
    setIdDepartement(null); setIdFiliere(null); setIdPromotion(null);
    setIdModule(null); setIdType(null); setPage(1);
  };

  const etape = idModule ? 4 : idPromotion ? 3 : idFiliere ? 2 : idDepartement ? 1 : 0;

  const niveaux = [
    { icone: Building2, libelle: t('structure.departements'), requete: departements, valeur: idDepartement, choisir: (id) => { setIdDepartement(id); setIdFiliere(null); setIdPromotion(null); setIdModule(null); } },
    { icone: Layers, libelle: t('structure.filieres'), requete: filieres, valeur: idFiliere, actif: idDepartement != null, choisir: (id) => { setIdFiliere(id); setIdPromotion(null); setIdModule(null); } },
    { icone: GraduationCap, libelle: t('structure.promotions'), requete: promotions, valeur: idPromotion, actif: idFiliere != null, choisir: (id) => { setIdPromotion(id); setIdModule(null); } },
    { icone: BookMarked, libelle: t('structure.modules'), requete: modules, valeur: idModule, actif: idPromotion != null, choixLibre: true, choisir: (id) => setIdModule(id) },
  ];

  const libellePromo = (p) => `${t('structure.niveau')} ${p.niveau} · ${p.anneeAcademique}`;

  return (
    <div className="animer-monter space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{t('explorateur.titre')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('explorateur.sousTitre')}</p>
        </div>
      </div>

      {/* Fil d'ariane */}
      <nav className="flex flex-wrap items-center gap-1.5 text-sm" aria-label={t('explorateur.chemin')}>
        <button
          type="button"
          onClick={reinitialiser}
          className={cx(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium transition-colors',
            etape === 0 ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft hover:bg-surface-alt border border-line'
          )}
        >
          <LibraryBig size={14} aria-hidden="true" /> {t('explorateur.racine')}
        </button>
        {etape >= 1 && (
          <button type="button" onClick={() => { setIdFiliere(null); setIdPromotion(null); setIdModule(null); setIdModule(null); }}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink-soft transition-colors hover:bg-surface-alt">
            {departements.data?.donnees?.find((d) => d.id === idDepartement)?.nom}
          </button>
        )}
        {etape >= 2 && (
          <button type="button" onClick={() => { setIdPromotion(null); setIdModule(null); }}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink-soft transition-colors hover:bg-surface-alt">
            {filieres.data?.donnees?.find((f) => f.id === idFiliere)?.nom}
          </button>
        )}
        {etape >= 3 && (
          <button type="button" onClick={() => setIdModule(null)}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink-soft transition-colors hover:bg-surface-alt">
            {libellePromo(promotions.data?.donnees?.find((p) => p.id === idPromotion) ?? {})}
          </button>
        )}
      </nav>

      {/* Cascade de niveaux */}
      <div className="space-y-5">
        {niveaux.map((niveau, index) => {
          if (niveau.actif === false) return null;
          const liste = niveau.requete.data?.donnees ?? [];
          return (
            <section key={niveau.libelle}>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
                <niveau.icone size={15} aria-hidden="true" /> {niveau.libelle}
              </h2>
              {niveau.requete.isLoading ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => <div key={i} className="squelette h-20 rounded-xl" />)}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {liste.map((element, i) => {
                    const selectionne = niveau.valeur === element.id;
                    const compte =
                      element.nombreDocuments ??
                      (niveau.libelle === t('structure.filieres') ? element.nombreDocuments : element.nombreDocuments);
                    return (
                      <button
                        key={element.id}
                        type="button"
                        onClick={() => niveau.choisir(element.id)}
                        aria-pressed={selectionne}
                        className={cx(
                          'animer-letal flex items-center justify-between gap-2 rounded-xl border p-4 text-left transition-all duration-150',
                          selectionne
                            ? 'border-primary bg-primary-soft'
                            : 'border-line bg-surface hover:border-line-strong hover:shadow-card'
                        )}
                        style={{ animationDelay: `${i * 40}ms` }}
                      >
                        <span>
                          <span className={cx('block text-sm font-semibold', selectionne ? 'text-primary' : 'text-ink')}>
                            {niveau.libelle === t('structure.promotions') ? libellePromo(element) : element.nom}
                          </span>
                          {(element.code || element.anneeAcademique) && (
                            <span className="mt-0.5 block text-xs text-ink-muted">
                              {element.code ?? element.anneeAcademique}
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                          {compte != null && <span className="rounded-full bg-surface-alt px-2 py-0.5">{compte}</span>}
                          <ChevronRight size={14} aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Documents (dès la promotion sélectionnée) */}
      {(idPromotion != null || idDepartement != null) && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
            <FolderSearch size={15} aria-hidden="true" /> {t('explorateur.documents')}
          </h2>

          {/* Filtre type */}
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => { setIdType(null); setPage(1); }}
              className={cx(
                'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                idType == null ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
              )}
            >
              {t('actions.tous')}
            </button>
            {(referentiels.data?.donnees?.typesDocuments ?? []).map((type) => (
              <button
                key={type.id}
                type="button"
                onClick={() => { setIdType(type.id); setPage(1); }}
                className={cx(
                  'rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  idType === type.id ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
                )}
              >
                {type.libelle}
              </button>
            ))}
          </div>

          {documents.isLoading ? (
            <SqueletteCartes nombre={6} />
          ) : documents.isError ? (
            <EtatErreur erreur={documents.error} reessayer={() => documents.refetch()} />
          ) : (documents.data?.donnees ?? []).length === 0 ? (
            <EtatVide
              icone={FolderSearch}
              titre={t('explorateur.videTitre')}
              description={t('explorateur.videTexte')}
              action={
                <Carte className="inline-block">
                  <button type="button" onClick={() => navigateDepot()} className="hidden" aria-hidden="true" />
                </Carte>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(documents.data?.donnees ?? []).map((doc) => (
                  <CarteDocument key={doc.id} document={doc} />
                ))}
              </div>
              <div className="mt-6">
                <Pagination
                  page={documents.data?.meta?.pagination?.page ?? 1}
                  pages={documents.data?.meta?.pagination?.pages ?? 1}
                  total={documents.data?.meta?.pagination?.total}
                  onChange={setPage}
                />
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function navigateDepot() {
  window.location.assign('/depot');
}
