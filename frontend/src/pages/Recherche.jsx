// Recherche multicritère — debounce 300 ms, filtres type / promotion /
// année / origine, tri normatif (pertinence seulement avec q — §2.5).
import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import BarreRecherche from '../components/documents/BarreRecherche';
import CarteDocument from '../components/documents/CarteDocument';
import EtatVide from '../components/common/EtatVide';
import EtatErreur from '../components/common/EtatErreur';
import Pagination from '../components/common/Pagination';
import { SqueletteCartes } from '../components/common/Chargement';
import { useDocuments, useReferentiels, usePromotions } from '../hooks/useDocuments';
import { useDebounce } from '../hooks/useDebounce';
import { useI18n } from '../i18n';
import { cx } from '../utils/cx';

export default function Recherche() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [idType, setIdType] = useState('');
  const [idPromotion, setIdPromotion] = useState('');
  const [annee, setAnnee] = useState('');
  const [origine, setOrigine] = useState('');
  const [tri, setTri] = useState('recent');
  const [page, setPage] = useState(1);

  const qRetardee = useDebounce(q, 300);
  const referentiels = useReferentiels();
  const promotions = usePromotions(null);

  useEffect(() => { setPage(1); }, [qRetardee, idType, idPromotion, annee, origine, tri]);

  const aDesFiltres = qRetardee || idType || idPromotion || annee || origine;

  const filtres = useMemo(
    () => ({
      q: qRetardee || undefined,
      idType: idType || undefined,
      idPromotion: idPromotion || undefined,
      anneeAcademique: annee || undefined,
      origine: origine || undefined,
      tri: qRetardee && tri !== 'pertinence' ? tri : tri,
      page,
      taillePage: 12,
    }),
    [qRetardee, idType, idPromotion, annee, origine, tri, page]
  );

  const documents = useDocuments(filtres, { enabled: Boolean(aDesFiltres) });

  const tris = qRetardee
    ? [
        { valeur: 'pertinence', libelle: t('recherche.triPertinence') },
        { valeur: 'recent', libelle: t('recherche.triRecent') },
        { valeur: 'ancien', libelle: t('recherche.triAncien') },
        { valeur: 'titre', libelle: t('recherche.triTitre') },
      ]
    : [
        { valeur: 'recent', libelle: t('recherche.triRecent') },
        { valeur: 'ancien', libelle: t('recherche.triAncien') },
        { valeur: 'titre', libelle: t('recherche.triTitre') },
      ];

  return (
    <div className="animer-monter space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('recherche.titre')}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t('recherche.sousTitre')}</p>
      </div>

      <BarreRecherche valeur={q} onChange={setQ} />

      {/* Filtres */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <FiltreSelect
          label={t('recherche.filtreType')}
          valeur={idType}
          onChange={setIdType}
          options={(referentiels.data?.donnees?.typesDocuments ?? []).map((ty) => ({ valeur: ty.id, libelle: ty.libelle }))}
          tout={t('actions.tous')}
        />
        <FiltreSelect
          label={t('recherche.filtrePromotion')}
          valeur={idPromotion}
          onChange={setIdPromotion}
          options={(promotions.data?.donnees ?? []).map((p) => ({ valeur: p.id, libelle: `${t('structure.niveau')} ${p.niveau} · ${p.anneeAcademique}` }))}
          tout={t('actions.tous')}
        />
        <FiltreSelect
          label={t('recherche.filtreAnnee')}
          valeur={annee}
          onChange={setAnnee}
          options={(referentiels.data?.donnees?.anneesAcademiques ?? []).map((a) => ({ valeur: a, libelle: a }))}
          tout={t('actions.tous')}
        />
        <FiltreSelect
          label={t('recherche.filtreOrigine')}
          valeur={origine}
          onChange={setOrigine}
          options={[
            { valeur: 'IMPORT', libelle: t('statuts.IMPORT') },
            { valeur: 'SCAN', libelle: t('statuts.SCAN') },
          ]}
          tout={t('actions.tous')}
        />
      </div>

      {/* Tri normatif */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          {aDesFiltres ? t('recherche.resultats', { nombre: documents.data?.meta?.pagination?.total ?? '…' }) : t('recherche.consigne')}
        </p>
        <div className="flex items-center gap-1.5">
          {tris.map((option) => (
            <button
              key={option.valeur}
              type="button"
              onClick={() => setTri(option.valeur)}
              className={cx(
                'rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                tri === option.valeur
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
              )}
            >
              {option.libelle}
            </button>
          ))}
        </div>
      </div>

      {/* Résultats */}
      {!aDesFiltres ? (
        <EtatVide icone={Search} titre={t('recherche.videTitre')} description={t('recherche.videTexte')} />
      ) : documents.isLoading ? (
        <SqueletteCartes nombre={6} />
      ) : documents.isError ? (
        <EtatErreur erreur={documents.error} reessayer={() => documents.refetch()} />
      ) : (documents.data?.donnees ?? []).length === 0 ? (
        <EtatVide
          icone={Search}
          titre={t('recherche.aucunResultat')}
          description={t('recherche.aucunResultatTexte')}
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
    </div>
  );
}

function FiltreSelect({ label, valeur, onChange, options, tout }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-muted">
        {label}
      </label>
      <select
        className="champ-base text-sm"
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{tout}</option>
        {options.map((o) => (
          <option key={o.valeur} value={o.valeur}>{o.libelle}</option>
        ))}
      </select>
    </div>
  );
}
