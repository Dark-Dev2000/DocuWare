// Dépôt et indexation — multipart conforme (clés exactes du contrat),
// contrôles client AVANT envoi (18 Mo, extensions par type — §2.6 B2),
// progression d'upload, erreurs 413/415/409 lisibles, mode édition des
// métadonnées (PATCH /documents/{id}) y compris pour un scan (A5).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  UploadCloud, FileText, X, GraduationCap, Building2, Lock, AlertTriangle,
  CheckCircle2, Pencil,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import Bouton from '../components/common/Bouton';
import EtatErreur from '../components/common/EtatErreur';
import { ChampTexte, ChampZone } from '../components/common/Champs';
import { serviceDocuments } from '../api/documents';
import {
  useDepartements, useFilieres, usePromotions, useModules, useReferentiels, useDocument,
} from '../hooks/useDocuments';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import {
  TAILLE_MAX_OCTETS, extensionDe, formaterTaille, nomComplet,
} from '../utils/formats';
import { cx } from '../utils/cx';

const schema = z.object({
  titre: z.string().trim().min(4, 'Titre : 4 caractères minimum.'),
  description: z.string().trim().max(2000, 'Description : 2000 caractères maximum.').optional(),
  commentaireVersion: z.string().trim().max(500, '500 caractères maximum.').optional(),
});

export default function Depot() {
  const { t, langue } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { profil } = useAuth();
  const { notifier } = useToast();
  const [params] = useSearchParams();
  const idEdition = params.get('edition');

  const referentiels = useReferentiels();
  const departements = useDepartements();
  const ficheEdition = useDocument(idEdition ?? undefined);

  const [fichier, setFichier] = useState(null);
  const [erreurFichier, setErreurFichier] = useState(null);
  const [idType, setIdType] = useState('');
  const [mode, setMode] = useState('promotion'); // promotion | departement
  const [idDepartement, setIdDepartement] = useState('');
  const [idFiliere, setIdFiliere] = useState('');
  const [idPromotion, setIdPromotion] = useState('');
  const [idModule, setIdModule] = useState('');
  const [visibilite, setVisibilite] = useState('');
  const [destinataires, setDestinataires] = useState([]);
  const [saisieDestinataire, setSaisieDestinataire] = useState('');
  const [annee, setAnnee] = useState('');
  const [erreur, setErreur] = useState(null);
  const [progression, setProgression] = useState(null);
  const refFichier = useRef(null);
  const [drag, setDrag] = useState(false);

  const filieres = useFilieres(idDepartement && mode === 'promotion' ? Number(idDepartement) : null);
  const promotions = usePromotions(idFiliere ? Number(idFiliere) : null);
  const modulesRequete = useModules(idPromotion ? Number(idPromotion) : null);

  const formulaire = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { titre: '', description: '', commentaireVersion: '' },
  });

  // Pré-remplissage en mode édition (métadonnées)
  useEffect(() => {
    const doc = ficheEdition.data?.donnees;
    if (!doc || !idEdition) return;
    formulaire.reset({
      titre: doc.titre,
      description: doc.description || '',
      commentaireVersion: '',
    });
    setIdType(String(doc.type?.id ?? ''));
    if (doc.promotion) {
      setMode('promotion');
      setIdDepartement(String(doc.promotion.filiere?.departement?.id ?? ''));
      setIdFiliere(String(doc.promotion.filiere?.id ?? ''));
      setIdPromotion(String(doc.promotion.id));
      setIdModule(doc.module ? String(doc.module.id) : '');
      setVisibilite(doc.visibilite);
    } else {
      setMode('departement');
      setIdDepartement(String(doc.departement?.id ?? ''));
      setVisibilite(doc.visibilite);
    }
  }, [ficheEdition.data, idEdition, formulaire, t]);

  const types = referentiels.data?.donnees?.typesDocuments ?? [];
  const regles = referentiels.data?.donnees?.reglesTypeExtension ?? [];
  const extensions = referentiels.data?.donnees?.extensions ?? [];
  const annees = referentiels.data?.donnees?.anneesAcademiques ?? [];

  // Extensions autorisées pour le type choisi (REGLE_TYPE_EXTENSION)
  const extensionsAutorisees = useMemo(() => {
    if (!idType) return extensions;
    const ids = regles.filter((r) => r.idTypeDocument === Number(idType)).map((r) => r.idExtension);
    return ids.length ? extensions.filter((e) => ids.includes(e.id)) : extensions;
  }, [idType, regles, extensions]);

  // Visibilité par défaut du type (pré-cochée — contrat §3.3)
  useEffect(() => {
    if (!idType || visibilite) return;
    const type = types.find((ty) => ty.id === Number(idType));
    if (type?.visibiliteDefaut) setVisibilite(type.visibiliteDefaut);
  }, [idType, types, visibilite]);

  useEffect(() => {
    if (!annee && annees.length) setAnnee(annees[annees.length - 1]);
  }, [annees, annee]);

  const validerFichier = (f) => {
    setErreurFichier(null);
    if (!f) return;
    if (f.size > TAILLE_MAX_OCTETS) {
      setErreurFichier(t('depot.fichierTropGrand', { taille: formaterTaille(f.size) }));
      return;
    }
    const ext = extensionDe(f.name);
    if (!extensionsAutorisees.some((e) => e.code === ext)) {
      setErreurFichier(
        t('depot.extensionRefusee', { ext, liste: extensionsAutorisees.map((e) => e.code).join(', ') })
      );
      return;
    }
    setFichier(f);
  };

  const ajouterDestinataire = () => {
    const valeur = saisieDestinataire.trim();
    if (!valeur) return;
    setDestinataires((liste) => (liste.includes(valeur) ? liste : [...liste, valeur]));
    setSaisieDestinataire('');
  };

  const visibilitesDisponibles = mode === 'promotion'
    ? ['PROMOTION', 'FILIERE']
    : ['DEPARTEMENT', 'PUBLIC'];
  const visibilites = ['RESTREINT', ...visibilitesDisponibles];

  const envoyer = async (valeurs) => {
    setErreur(null);
    // Validations structurelles avant envoi
    if (!idType) return setErreur(t('depot.typeRequis'));
    if (mode === 'promotion' && !idPromotion) return setErreur(t('depot.promotionRequise'));
    if (mode === 'departement' && !idDepartement) return setErreur(t('depot.departementRequis'));
    if (visibilite === 'RESTREINT' && destinataires.length === 0) {
      return setErreur(t('depot.destinatairesRequis'));
    }
    if (!ficheEdition.data && !fichier) return setErreur(t('depot.choisirFichier'));

    setProgression(0);
    const enEdition = Boolean(idEdition);
    const fd = new FormData();
    if (!enEdition) fd.append('fichier', fichier);
    fd.append('titre', valeurs.titre);
    if (valeurs.description) fd.append('description', valeurs.description);
    fd.append('id_type', idType);
    fd.append('visibilite', visibilite || 'PROMOTION');
    fd.append('annee_academique', annee);
    if (mode === 'promotion') {
      fd.append('id_promotion', idPromotion);
      if (idModule) fd.append('id_module', idModule);
    } else {
      fd.append('id_departement', idDepartement);
    }
    if (visibilite === 'RESTREINT') fd.append('destinataires', destinataires.join(','));
    if (!enEdition && valeurs.commentaireVersion) fd.append('commentaire_version', valeurs.commentaireVersion);

    try {
      if (enEdition) {
        await serviceDocuments.modifier(idEdition, {
          titre: valeurs.titre,
          description: valeurs.description || '',
          id_type: Number(idType),
          visibilite: visibilite,
          id_module: idModule ? Number(idModule) : null,
        });
        notifier({ type: 'succes', message: t('depot.modifie') });
      } else {
        const rep = await serviceDocuments.deposer(fd, (pourcentage) => setProgression(pourcentage));
        notifier({
          type: 'succes',
          titre: t('depot.envoye'),
          message: profil?.role === 'ENSEIGNANT' ? t('depot.publieDirect') : t('depot.enAttenteValidation'),
        });
        qc.invalidateQueries({ queryKey: ['documents'] });
        navigate(`/documents/${rep.donnees.id}`);
        return;
      }
      qc.invalidateQueries({ queryKey: ['documents'] });
      navigate('/mes-depots');
    } catch (e) {
      setProgression(null);
      if (e instanceof ApiError) {
        setErreur(e.message);
        if (e.erreurs?.fichier) setErreurFichier(e.erreurs.fichier[0]);
      } else {
        setErreur(t('erreurs.generique'));
      }
    }
  };

  if (idEdition && ficheEdition.isLoading) return <Spinner />;
  if (idEdition && ficheEdition.isError) return <EtatErreur erreur={ficheEdition.error} />;

  return (
    <div className="animer-monter mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          {idEdition ? t('depot.editionTitre') : t('depot.titre')}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          {idEdition ? t('depot.editionSousTitre') : t('depot.sousTitre')}
        </p>
        {profil?.role === 'ENSEIGNANT' && !idEdition && (
          <p className="mt-3 flex items-center gap-2 rounded-lg bg-ok-bg px-3.5 py-2.5 text-sm font-medium text-ok">
            <CheckCircle2 size={15} aria-hidden="true" />
            {t('depot.enseignantDirect')}
          </p>
        )}
      </div>

      <FormProvider {...formulaire}>
      <form onSubmit={formulaire.handleSubmit(envoyer)} noValidate className="space-y-5">
        {erreur && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="font-medium">{erreur}</p>
          </div>
        )}

        {/* Fichier (pas en mode édition) */}
        {!idEdition && (
          <Carte className="p-5">
            <button
              type="button"
              onClick={() => refFichier.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); validerFichier(e.dataTransfer.files?.[0]); }}
              className={cx(
                'flex w-full flex-col items-center gap-2.5 rounded-xl border-2 border-dashed px-4 py-10 transition-all duration-150',
                drag ? 'border-accent bg-accent-soft scale-[1.01]' : 'border-line hover:border-accent hover:bg-accent-soft',
                erreurFichier && 'border-reject bg-reject-bg'
              )}
            >
              {fichier ? (
                <>
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-ok-bg text-ok">
                    <FileText size={24} aria-hidden="true" />
                  </span>
                  <span className="text-[15px] font-semibold text-ink">{fichier.name}</span>
                  <span className="text-sm text-ink-muted">{formaterTaille(fichier.size)}</span>
                </>
              ) : (
                <>
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
                    <UploadCloud size={24} aria-hidden="true" />
                  </span>
                  <span className="text-[15px] font-semibold text-ink">{t('depot.deposerIci')}</span>
                  <span className="text-sm text-ink-muted">{t('depot.tailleMax')} · {t('depot.extensionsSelonType')}</span>
                </>
              )}
            </button>
            <input ref={refFichier} type="file" className="hidden" onChange={(e) => validerFichier(e.target.files?.[0])} />
            {erreurFichier && (
              <p role="alert" className="mt-3 flex items-start gap-2 text-sm font-medium text-reject">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                {erreurFichier}
              </p>
            )}
          </Carte>
        )}

        {/* Indexation */}
        <Carte className="p-5">
          <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-ink-muted">{t('depot.indexation')}</h2>
          <div className="space-y-4">
            <ChampTexte label={t('depot.titre')} nom="titre" obligatoire placeholder={t('depot.titrePlaceholder')} />
            <ChampZone label={t('depot.description')} nom="description" rows={3} placeholder={t('depot.descriptionPlaceholder')} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="type-select" className="mb-1.5 block text-sm font-medium text-ink-soft">
                  {t('depot.typeDocument')} <span className="text-reject" aria-hidden="true">*</span>
                </label>
                <select
                  id="type-select"
                  className="champ-base"
                  value={idType}
                  onChange={(e) => { setIdType(e.target.value); setFichier(null); setErreurFichier(null); }}
                >
                  <option value="">{t('actions.choisir')}</option>
                  {types.map((ty) => <option key={ty.id} value={ty.id}>{ty.libelle}</option>)}
                </select>
                {idType && extensionsAutorisees.length < extensions.length && (
                  <p className="mt-1.5 text-xs text-ink-muted">
                    {t('depot.extensionsAutorisees', { liste: extensionsAutorisees.map((e) => e.code).join(', ') })}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-soft">{t('document.annee')}</label>
                <select className="champ-base" value={annee} onChange={(e) => setAnnee(e.target.value)}>
                  {annees.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
            </div>
          </div>
        </Carte>

        {/* Rattachement académique */}
        <Carte className="p-5">
          <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-ink-muted">{t('depot.rattachement')}</h2>

          {!idEdition && (
            <div className="mb-4 grid grid-cols-2 gap-3">
              {[
                { valeur: 'promotion', libelle: t('depot.parPromotion'), icone: GraduationCap },
                { valeur: 'departement', libelle: t('depot.parDepartement'), icone: Building2 },
              ].map((o) => (
                <button
                  key={o.valeur}
                  type="button"
                  onClick={() => { setMode(o.valeur); setVisibilite(''); }}
                  className={cx(
                    'flex items-center gap-3 rounded-xl border p-3.5 text-left text-sm font-medium transition-all',
                    mode === o.valeur ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-ink-soft hover:border-line-strong'
                  )}
                >
                  <o.icone size={17} aria-hidden="true" />
                  {o.libelle}
                </button>
              ))}
            </div>
          )}

          {mode === 'promotion' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-soft">{t('structure.departement')} <span className="text-reject">*</span></label>
                <select className="champ-base" value={idDepartement} onChange={(e) => { setIdDepartement(e.target.value); setIdFiliere(''); setIdPromotion(''); setIdModule(''); }}>
                  <option value="">{t('actions.choisir')}</option>
                  {(departements.data?.donnees ?? []).map((d) => <option key={d.id} value={d.id}>{d.nom}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-soft">{t('structure.filiere')} <span className="text-reject">*</span></label>
                <select className="champ-base" value={idFiliere} disabled={!idDepartement} onChange={(e) => { setIdFiliere(e.target.value); setIdPromotion(''); setIdModule(''); }}>
                  <option value="">{t('actions.choisir')}</option>
                  {(filieres.data?.donnees ?? []).map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-soft">{t('structure.promotion')} <span className="text-reject">*</span></label>
                <select className="champ-base" value={idPromotion} disabled={!idFiliere} onChange={(e) => { setIdPromotion(e.target.value); setIdModule(''); }}>
                  <option value="">{t('actions.choisir')}</option>
                  {(promotions.data?.donnees ?? []).map((p) => (
                    <option key={p.id} value={p.id}>{t('structure.niveau')} {p.niveau} · {p.anneeAcademique}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-soft">{t('structure.module')}</label>
                <select className="champ-base" value={idModule} disabled={!idPromotion} onChange={(e) => setIdModule(e.target.value)}>
                  <option value="">{t('depot.aucunModule')}</option>
                  {(modulesRequete.data?.donnees ?? []).map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                </select>
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink-soft">{t('structure.departement')} <span className="text-reject">*</span></label>
              <select className="champ-base" value={idDepartement} onChange={(e) => setIdDepartement(e.target.value)}>
                <option value="">{t('actions.choisir')}</option>
                {(departements.data?.donnees ?? []).map((d) => <option key={d.id} value={d.id}>{d.nom}</option>)}
              </select>
            </div>
          )}
        </Carte>

        {/* Visibilité et diffusion */}
        <Carte className="p-5">
          <h2 className="mb-4 text-sm font-bold uppercase tracking-wide text-ink-muted">{t('depot.visibilite')}</h2>
          <div className="flex flex-wrap gap-2">
            {visibilites.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVisibilite(v)}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  visibilite === v ? 'bg-primary text-on-primary' : 'bg-surface text-ink-soft border border-line hover:bg-surface-alt'
                )}
              >
                {v === 'RESTREINT' && <Lock size={12} aria-hidden="true" />}
                {t('document.visibilite.' + v)}
              </button>
            ))}
          </div>

          {visibilite === 'RESTREINT' && (
            <div className="animer-monter mt-4">
              <label htmlFor="destinataire-saisie" className="mb-1.5 block text-sm font-medium text-ink-soft">
                {t('depot.destinataires')} <span className="text-reject">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="destinataire-saisie"
                  className="champ-base"
                  value={saisieDestinataire}
                  onChange={(e) => setSaisieDestinataire(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouterDestinataire(); } }}
                  placeholder={t('depot.destinatairePlaceholder')}
                />
                <Bouton type="button" variante="contour" onClick={ajouterDestinataire}>{t('actions.ajouter')}</Bouton>
              </div>
              {destinataires.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {destinataires.map((d) => (
                    <span key={d} className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-xs font-medium text-primary">
                      {d}
                      <button type="button" onClick={() => setDestinataires((l) => l.filter((x) => x !== d))} aria-label={`Retirer ${d}`}>
                        <X size={12} aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-2 text-xs text-ink-muted">{t('depot.destinatairesAide')}</p>
            </div>
          )}
        </Carte>

        {/* Commentaire de version + envoi */}
        {!idEdition && (
          <Carte className="p-5">
            <ChampZone label={t('depot.commentaireVersion')} nom="commentaireVersion" rows={2} />
          </Carte>
        )}

        {progression !== null && progression < 100 && (
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="mb-2 flex justify-between text-sm font-medium text-ink-soft">
              <span>{t('depot.transfertEnCours')}</span>
              <span className="tabular-nums">{progression}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-alt">
              <div className="h-full rounded-full bg-accent transition-all duration-200" style={{ width: `${progression}%` }} />
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Bouton variante="contour" onClick={() => navigate(-1)} disabled={progression !== null && progression < 100}>
            {t('actions.annuler')}
          </Bouton>
          <Bouton
            type="submit"
            icone={idEdition ? Pencil : UploadCloud}
            charge={progression !== null}
            disabled={progression !== null && progression < 100}
          >
            {idEdition ? t('depot.enregistrerModifs') : t('nav.deposer')}
          </Bouton>
        </div>
      </form>
      </FormProvider>
    </div>
  );
}
