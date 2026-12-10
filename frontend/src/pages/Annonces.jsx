// Annonces ciblées — consultation pour tous, publication
// (modérateur dans son périmètre / enseignant aux promotions et
// filières où il enseigne / admin), suppression (admin ou auteur).
// Les cibles proposées dérivent du périmètre (P5) : l'interface ne
// propose jamais ce que l'API refuserait.
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Megaphone, Plus, Trash2, Globe2, Users2, Layers, Building2,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import Bouton from '../components/common/Bouton';
import EtatVide from '../components/common/EtatVide';
import EtatErreur from '../components/common/EtatErreur';
import { SqueletteLignes } from '../components/common/Chargement';
import Pagination from '../components/common/Pagination';
import Modale from '../components/common/Modale';
import BoiteConfirmation from '../components/common/BoiteConfirmation';
import { serviceAnnonces } from '../api/annonces';
import { serviceStructure } from '../api/structure';
import { useRoles } from '../hooks/useRoles';
import { usePromotions } from '../hooks/useDocuments';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import { formaterDateTime, nomComplet } from '../utils/formats';

const ICONES_CIBLE = { PUBLIC: Globe2, PROMOTION: Users2, FILIERE: Layers, DEPARTEMENT: Building2 };

export default function Annonces() {
  const { t, langue } = useI18n();
  const { profil } = useAuth();
  const { peutPublierAnnonce, perimetres, estEnseignant, estAdmin } = useRoles();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [page, setPage] = useState(1);
  const [publier, setPublier] = useState(false);
  const [aSupprimer, setASupprimer] = useState(null);

  const requete = useQuery({
    queryKey: ['annonces', page],
    queryFn: () => serviceAnnonces.lister({ page, taillePage: 10 }),
  });

  const supprimer = useMutation({
    mutationFn: (id) => serviceAnnonces.supprimer(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['annonces'] });
      notifier({ type: 'succes', message: t('annonces.supprimee') });
      setASupprimer(null);
    },
    onError: (e) => notifier({ type: 'erreur', message: e.message }),
  });

  const liste = requete.data?.donnees ?? [];
  const meta = requete.data?.meta?.pagination;

  return (
    <div className="animer-monter space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">{t('annonces.titre')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('annonces.sousTitre')}</p>
        </div>
        {peutPublierAnnonce && (
          <Bouton icone={Plus} onClick={() => setPublier(true)}>{t('annonces.publier')}</Bouton>
        )}
      </div>

      {requete.isLoading ? (
        <SqueletteLignes nombre={4} />
      ) : requete.isError ? (
        <EtatErreur erreur={requete.error} reessayer={() => requete.refetch()} />
      ) : liste.length === 0 ? (
        <EtatVide icone={Megaphone} titre={t('annonces.videTitre')} description={t('annonces.videTexte')} />
      ) : (
        <>
          <div className="space-y-3">
            {liste.map((annonce, i) => {
              const Icone = ICONES_CIBLE[annonce.typeCible] ?? Globe2;
              const peutSupprimer = estAdmin || annonce.auteur?.id === profil?.id;
              return (
                <Carte key={annonce.id} className="animer-monter p-5" style={{ animationDelay: `${i * 50}ms` }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                      <Icone size={12} aria-hidden="true" />
                      {t('annonces.cible.' + annonce.typeCible)}
                    </span>
                    <span className="text-xs text-ink-muted">
                      {formaterDateTime(annonce.datePublication, langue)} · {nomComplet(annonce.auteur)}
                    </span>
                    {peutSupprimer && (
                      <button
                        type="button"
                        onClick={() => setASupprimer(annonce)}
                        aria-label={t('annonces.supprimer')}
                        className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-reject-bg hover:text-reject"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <h2 className="mt-2.5 text-[16px] font-semibold text-ink">{annonce.titre}</h2>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{annonce.contenu}</p>
                </Carte>
              );
            })}
          </div>
          <Pagination page={meta?.page ?? 1} pages={meta?.pages ?? 1} total={meta?.total} onChange={setPage} />
        </>
      )}

      {publier && (
        <ModalePublication ouverte={publier} fermer={() => setPublier(false)} perimetres={perimetres} estEnseignant={estEnseignant} estAdmin={estAdmin} />
      )}

      <BoiteConfirmation
        ouvert={Boolean(aSupprimer)}
        fermer={() => setASupprimer(null)}
        titre={t('annonces.confirmerSuppression')}
        message={t('annonces.messageSuppression', { titre: aSupprimer?.titre })}
        libelleConfirmer={t('actions.supprimer')}
        enCours={supprimer.isPending}
        onConfirmer={() => supprimer.mutate(aSupprimer.id)}
      />
    </div>
  );
}

/** Formulaire de publication — cibles dérivées du périmètre (P5). */
function ModalePublication({ ouverte, fermer, perimetres, estEnseignant, estAdmin }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { notifier } = useToast();
  const [titre, setTitre] = useState('');
  const [contenu, setContenu] = useState('');
  const [typeCible, setTypeCible] = useState('PUBLIC');
  const [idCible, setIdCible] = useState('');
  const [erreur, setErreur] = useState(null);
  const [enCours, setEnCours] = useState(false);

  // Cibles autorisées selon le rôle (l'interface ne propose que ce que l'API autorise)
  const ciblesAutorisees = estAdmin
    ? ['PUBLIC', 'PROMOTION', 'FILIERE', 'DEPARTEMENT']
    : estEnseignant
      ? ['PROMOTION', 'FILIERE']
      : ['PUBLIC', 'FILIERE'];

  // Filtrée du périmètre : filières et promotions dérivées (enseignant : promotions des modules enseignés — dérivation serveur P5, ici le profil expose les périmètres équivalents)
  const filieresPerimetre = perimetres.filter((p) => p.typePerimetre === 'FILIERE' || p.typePerimetre === 'TRONC_COMMUN');
  const departementsPerimetre = perimetres.filter((p) => p.typePerimetre === 'DEPARTEMENT');

  // Filières connues (admin : toutes ; enseignant : via profil promotion)
  const filieresAdmin = useQuery({
    queryKey: ['structure', 'filieres', 'annonces'],
    queryFn: () => serviceStructure.filieres(),
    enabled: ouverte && typeCible === 'FILIERE' && estAdmin,
  });
  const departementsAdmin = useQuery({
    queryKey: ['structure', 'departements', 'annonces'],
    queryFn: () => serviceStructure.departements(),
    enabled: ouverte && typeCible === 'DEPARTEMENT' && estAdmin,
  });
  // Promotions de la première filière du périmètre (modérateur)
  const idFilierePerimetre = filieresPerimetre[0]?.idCible ?? null;
  const promotions = usePromotions(ouverte && typeCible === 'PROMOTION' ? idFilierePerimetre : null);

  const envoyer = async () => {
    setErreur(null);
    if (titre.trim().length < 4) return setErreur(t('annonces.titreCourt'));
    if (contenu.trim().length < 10) return setErreur(t('annonces.contenuCourt'));
    if (typeCible !== 'PUBLIC' && !idCible) return setErreur(t('annonces.cibleRequise'));
    setEnCours(true);
    try {
      await serviceAnnonces.publier({
        titre: titre.trim(),
        contenu: contenu.trim(),
        typeCible,
        idCible: typeCible === 'PUBLIC' ? null : Number(idCible),
      });
      qc.invalidateQueries({ queryKey: ['annonces'] });
      notifier({ type: 'succes', titre: t('annonces.publiee'), message: t('annonces.notifiees') });
      fermer();
      setTitre(''); setContenu(''); setTypeCible('PUBLIC'); setIdCible('');
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : t('erreurs.generique'));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modale ouvert={ouverte} fermer={fermer} titre={t('annonces.nouvelleTitre')} taille="md">
      <div className="space-y-4">
        {erreur && (
          <p role="alert" className="rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm font-medium text-reject">{erreur}</p>
        )}

        <div>
          <label htmlFor="annonce-titre" className="mb-1.5 block text-sm font-medium text-ink-soft">
            {t('annonces.champTitre')} <span className="text-reject">*</span>
          </label>
          <input id="annonce-titre" className="champ-base" value={titre} onChange={(e) => setTitre(e.target.value)} />
        </div>

        <div>
          <label htmlFor="annonce-contenu" className="mb-1.5 block text-sm font-medium text-ink-soft">
            {t('annonces.champContenu')} <span className="text-reject">*</span>
          </label>
          <textarea id="annonce-contenu" rows={5} className="champ-base resize-y" value={contenu} onChange={(e) => setContenu(e.target.value)} />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink-soft">{t('annonces.champCible')}</label>
          <div className="flex flex-wrap gap-2">
            {ciblesAutorisees.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => { setTypeCible(c); setIdCible(''); }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  typeCible === c ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
                }`}
              >
                {t('annonces.cible.' + c)}
              </button>
            ))}
          </div>
        </div>

        {typeCible !== 'PUBLIC' && (
          <div className="animer-monter">
            <label htmlFor="annonce-cible" className="mb-1.5 block text-sm font-medium text-ink-soft">
              {t('annonces.champCibleValeur')} <span className="text-reject">*</span>
            </label>
            <select id="annonce-cible" className="champ-base" value={idCible} onChange={(e) => setIdCible(e.target.value)}>
              <option value="">{t('actions.choisir')}</option>

              {typeCible === 'FILIERE' && (estAdmin
                ? (filieresAdmin.data?.donnees ?? []).map((f) => (
                    <option key={f.id} value={f.id}>{f.nom}</option>
                  ))
                : filieresPerimetre.map((p) => (
                    <option key={p.id} value={p.idCible}>{p.libelle ?? `${t('annonces.filiere')} #${p.idCible}`}</option>
                  )))}

              {typeCible === 'PROMOTION' && (promotions.data?.donnees ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {t('structure.niveau')} {p.niveau} · {p.anneeAcademique}
                </option>
              ))}

              {typeCible === 'DEPARTEMENT' && (estAdmin
                ? (departementsAdmin.data?.donnees ?? []).map((d) => (
                    <option key={d.id} value={d.id}>{d.nom}</option>
                  ))
                : departementsPerimetre.map((p) => (
                    <option key={p.id} value={p.idCible}>{p.libelle ?? `${t('annonces.departement')} #${p.idCible}`}</option>
                  )))}
            </select>
            {!estAdmin && (typeCible === 'PROMOTION' || typeCible === 'FILIERE') && filieresPerimetre.length === 0 && (
              <p className="mt-2 text-xs text-ink-muted">{t('annonces.perimetreVide')}</p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Bouton variante="contour" onClick={fermer} disabled={enCours}>{t('actions.annuler')}</Bouton>
          <Bouton onClick={envoyer} charge={enCours} icone={Megaphone}>{t('annonces.publier')}</Bouton>
        </div>
      </div>
    </Modale>
  );
}
