// Mode scan — cas d'usage premier sur mobile (exigence §1.1) :
// capture caméra (getUserMedia avec repli input file capture=
// environment), 1 à 20 photos (une par page, P3), ordre des pages,
// poids total ≤ 18 Mo (B2), envoi POST /scan puis suivi du job OCR
// GET /scan/{id} jusqu'à TERMINE/ECHEC (B4) et suggestions (A5).
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera, ImagePlus, ScanLine, Trash2, ArrowLeft, ArrowRight,
  CheckCircle2, XCircle, Loader2, FileText, Wand2, Link as IconeLien, AlertTriangle,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import Bouton from '../components/common/Bouton';
import EtatErreur from '../components/common/EtatErreur';
import { serviceScan } from '../api/scan';
import { serviceDocuments } from '../api/documents';
import { useAuth } from '../context/AuthContext';
import { useReferentiels } from '../hooks/useDocuments';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import { TAILLE_MAX_OCTETS, formaterTaille } from '../utils/formats';

export default function Scan() {
  const { t, langue } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { profil } = useAuth();
  const { notifier } = useToast();
  const referentiels = useReferentiels();

  const [images, setImages] = useState([]);
  const [erreur, setErreur] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [jobId, setJobId] = useState(null);
  const [camOuverte, setCamOuverte] = useState(false);
  const [erreurCam, setErreurCam] = useState(null);
  const [apercus, setApercus] = useState([]);

  // URLs d'aperçu des pages (créées une seule fois par lot de fichiers)
  useEffect(() => {
    const urls = images.map((img) => URL.createObjectURL(img));
    setApercus(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [images]);

  const refFichier = useRef(null);
  const refVideo = useRef(null);
  const refFlux = useRef(null);

  // Nettoyage du flux caméra
  useEffect(() => () => refFlux.current?.getTracks().forEach((piste) => piste.stop()), []);

  const ouvrirCamera = async () => {
    setErreurCam(null);
    try {
      const flux = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 } },
        audio: false,
      });
      refFlux.current = flux;
      setCamOuverte(true);
      // laisser le DOM monter la vidéo puis attacher le flux
      setTimeout(() => {
        if (refVideo.current) refVideo.current.srcObject = flux;
      }, 50);
    } catch {
      setErreurCam(t('scan.cameraIndisponible'));
    }
  };

  const fermerCamera = () => {
    refFlux.current?.getTracks().forEach((piste) => piste.stop());
    refFlux.current = null;
    setCamOuverte(false);
  };

  const capturer = () => {
    const video = refVideo.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const fichier = new File([blob], `page-${Date.now()}.jpg`, { type: 'image/jpeg' });
        ajouterImage(fichier);
      },
      'image/jpeg',
      0.9
    );
  };

  const ajouterImage = (fichier) => {
    if (!/image\/(png|jpe?g)/.test(fichier.type)) {
      setErreur(t('scan.formatImage'));
      return;
    }
    const total = [...images, fichier].reduce((somme, f) => somme + f.size, 0);
    if (images.length >= 20) {
      setErreur(t('scan.tropPages'));
      return;
    }
    if (total > TAILLE_MAX_OCTETS) {
      setErreur(t('scan.tropLourd', { taille: formaterTaille(total) }));
      return;
    }
    setErreur(null);
    setImages((liste) => [...liste, fichier]);
  };

  const deplacer = (index, direction) => {
    setImages((liste) => {
      const copie = [...liste];
      const cible = index + direction;
      if (cible < 0 || cible >= copie.length) return liste;
      [copie[index], copie[cible]] = [copie[cible], copie[index]];
      return copie;
    });
  };

  const poidsTotal = images.reduce((somme, f) => somme + f.size, 0);

  // Suivi du job OCR : refetch toutes les 3 s jusqu'à TERMINE / ECHEC
  const job = useQuery({
    queryKey: ['scan', jobId],
    queryFn: () => serviceScan.statut(jobId),
    enabled: jobId != null,
    refetchInterval: (requete) =>
      requete.state.data?.donnees?.statut === 'EN_COURS' ? 3000 : false,
  });
  const donneesJob = job.data?.donnees;

  const envoyer = async () => {
    if (images.length === 0) {
      setErreur(t('scan.unePageRequise'));
      return;
    }
    setErreur(null);
    setEnvoi(true);
    try {
      const fd = new FormData();
      images.forEach((img) => fd.append('images', img, img.name));
      fd.append('visibilite', 'PROMOTION');
      if (profil?.promotion?.id) fd.append('id_promotion', profil.promotion.id);
      const annees = referentiels.data?.donnees?.anneesAcademiques ?? [];
      if (annees.length) fd.append('annee_academique', annees[annees.length - 1]);

      const rep = await serviceScan.lancer(fd);
      setJobId(rep.donnees.scanJob?.id ?? rep.donnees.scan_job?.id ?? null);
      notifier({ type: 'info', message: t('scan.envoye') });
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : t('erreurs.generique'));
    } finally {
      setEnvoi(false);
    }
  };

  const appliquerSuggestions = async () => {
    try {
      await serviceDocuments.modifier(donneesJob.idDocument, {
        titre: donneesJob.suggestions?.titreSuggere,
        id_type: donneesJob.suggestions?.typeSuggere?.id,
      });
      qc.invalidateQueries({ queryKey: ['documents'] });
      notifier({ type: 'succes', message: t('scan.suggestionsAppliquees') });
      navigate(`/documents/${donneesJob.idDocument}`);
    } catch (e) {
      notifier({ type: 'erreur', message: e instanceof ApiError ? e.message : t('erreurs.generique') });
    }
  };

  /* ---------- Écran de suivi du job ---------- */
  if (jobId != null) {
    return (
      <div className="animer-monter mx-auto max-w-2xl space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('scan.suiviTitre')}</h1>

        {job.isLoading || donneesJob?.statut === 'EN_COURS' ? (
          <Carte className="flex flex-col items-center gap-4 p-10 text-center">
            <Loader2 size={34} className="animate-spin text-accent" aria-hidden="true" />
            <p className="text-[15px] font-semibold text-ink">{t('scan.ocrEnCours')}</p>
            <p className="text-sm text-ink-muted">
              {t('scan.pagesAnalyse', { nombre: images.length })} · {t('scan.patience')}
            </p>
          </Carte>
        ) : donneesJob?.statut === 'ECHEC' ? (
          <EtatErreur
            erreur={{ message: t('scan.echec'), code: 'SCAN_ECHEC' }}
            reessayer={() => { setJobId(null); job.refetch(); }}
          />
        ) : donneesJob?.statut === 'TERMINE' ? (
          <div className="animer-letal space-y-4">
            <Carte className="p-5">
              <p className="flex items-center gap-2.5 text-[15px] font-semibold text-ok">
                <CheckCircle2 size={18} aria-hidden="true" />
                {t('scan.ocrTermine', { pages: donneesJob.pagesTotal })}
              </p>

              {donneesJob.texteExtrait && (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-semibold text-ink">{t('scan.texteExtrait')}</p>
                  <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface-alt p-4 text-xs leading-relaxed text-ink-soft">
                    {donneesJob.texteExtrait}
                  </pre>
                </div>
              )}

              {donneesJob.suggestions?.titreSuggere && (
                <div className="mt-4 rounded-lg border border-info/30 bg-info-bg p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-info">
                    <Wand2 size={15} aria-hidden="true" />
                    {t('scan.suggestions')}
                  </p>
                  <p className="mt-2 text-sm text-ink-soft">
                    <strong className="text-ink">{donneesJob.suggestions.titreSuggere}</strong>
                    {donneesJob.suggestions.typeSuggere?.libelle && (
                      <> — {donneesJob.suggestions.typeSuggere.libelle}</>
                    )}
                  </p>
                </div>
              )}

              <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                {donneesJob.suggestions?.titreSuggere && (
                  <Bouton icone={Wand2} onClick={appliquerSuggestions}>
                    {t('scan.appliquerSuggestions')}
                  </Bouton>
                )}
                <Bouton variante="contour" icone={IconeLien} onClick={() => navigate(`/documents/${donneesJob.idDocument}`)}>
                  {t('scan.ouvrirDocument')}
                </Bouton>
              </div>
            </Carte>
          </div>
        ) : (
          <Carte className="p-6 text-center text-sm text-ink-muted">{t('scan.chargeSuivi')}</Carte>
        )}
      </div>
    );
  }

  /* ---------- Écran de capture ---------- */
  return (
    <div className="animer-monter mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{t('scan.titre')}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t('scan.sousTitre')}</p>
      </div>

      {erreur && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p className="font-medium">{erreur}</p>
        </div>
      )}

      {/* Caméra */}
      <Carte className="overflow-hidden">
        {camOuverte ? (
          <div className="relative">
            <video ref={refVideo} autoPlay playsInline muted className="aspect-[4/3] w-full bg-black object-cover" />
            <div className="flex items-center justify-between gap-3 bg-surface px-4 py-3">
              <Bouton variante="contour" taille="sm" onClick={fermerCamera}>{t('scan.fermerCamera')}</Bouton>
              <span className="text-sm font-medium text-ink-soft">{images.length} {images.length > 1 ? t('scan.pages') : t('scan.page')}</span>
              <Bouton icone={Camera} onClick={capturer}>{t('scan.capturer')}</Bouton>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 px-6 py-10 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary">
              <ScanLine size={26} aria-hidden="true" />
            </span>
            <p className="max-w-sm text-sm leading-relaxed text-ink-soft">{t('scan.explication')}</p>
            {erreurCam && <p role="alert" className="text-sm font-medium text-reject">{erreurCam}</p>}
            <div className="flex flex-wrap justify-center gap-2">
              <Bouton icone={Camera} onClick={ouvrirCamera}>{t('scan.ouvrirCamera')}</Bouton>
              <Bouton variante="contour" icone={ImagePlus} onClick={() => refFichier.current?.click()}>
                {t('scan.choisirImages')}
              </Bouton>
            </div>
          </div>
        )}
        <input
          ref={refFichier}
          type="file"
          accept="image/png,image/jpeg"
          multiple
          capture="environment"
          className="hidden"
          onChange={(e) => {
            Array.from(e.target.files ?? []).forEach(ajouterImage);
            e.target.value = '';
          }}
        />
      </Carte>

      {/* Pages capturées */}
      {images.length > 0 && (
        <Carte className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-ink-muted">
              {t('scan.pages')} · {images.length}/20
            </h2>
            <span className={`text-sm font-semibold tabular-nums ${poidsTotal > TAILLE_MAX_OCTETS ? 'text-reject' : 'text-ink-soft'}`}>
              {formaterTaille(poidsTotal)} / 18 Mo
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((img, i) => (
              <div key={i} className="animer-letal group relative overflow-hidden rounded-xl border border-line">
                <img
                  src={apercus[i]}
                  alt={`${t('scan.page')} ${i + 1}`}
                  className="aspect-[3/4] w-full bg-surface-alt object-cover"
                />
                <span className="absolute left-2 top-2 rounded-md bg-primary px-2 py-0.5 text-[11px] font-bold text-on-primary">
                  {i + 1}
                </span>
                <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between opacity-0 transition-opacity duration-150 group-hover:opacity-100 sm:opacity-100">
                  <button
                    type="button" onClick={() => deplacer(i, -1)} disabled={i === 0}
                    aria-label={t('scan.deplacerGauche')}
                    className="flex h-8 w-8 items-center justify-center rounded-md bg-surface/90 text-ink shadow disabled:opacity-40"
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button" onClick={() => setImages((l) => l.filter((_, j) => j !== i))}
                    aria-label={t('scan.supprimerPage')}
                    className="flex h-8 w-8 items-center justify-center rounded-md bg-surface/90 text-reject shadow"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button" onClick={() => deplacer(i, 1)} disabled={i === images.length - 1}
                    aria-label={t('scan.deplacerDroite')}
                    className="flex h-8 w-8 items-center justify-center rounded-md bg-surface/90 text-ink shadow disabled:opacity-40"
                  >
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Bouton variante="contour" onClick={() => setImages([])} disabled={envoi}>
              {t('scan.toutEffacer')}
            </Bouton>
            <Bouton icone={FileText} charge={envoi} onClick={envoyer}>
              {t('scan.envoyer', { nombre: images.length })}
            </Bouton>
          </div>
        </Carte>
      )}

      <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted">
        <XCircle size={13} className="mt-0.5 shrink-0 opacity-50" aria-hidden="true" />
        {t('scan.rappel')}
      </p>
    </div>
  );
}
