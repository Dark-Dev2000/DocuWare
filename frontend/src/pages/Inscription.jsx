// Inscription — email institutionnel, matricule (rôle DÉDUIT du format,
// jamais choisi — D19), promotion obligatoire pour un étudiant (A1),
// mot de passe fort (§2.11). Le compte créé est un compte en attente
// de vérification par code à 6 chiffres.
import { useState } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, BookOpen, AlertTriangle } from 'lucide-react';
import CoqueAuth from '../components/layout/CoqueAuth';
import Bouton from '../components/common/Bouton';
import {
  ChampTexte, ChampMotDePasse, ChampSelect,
} from '../components/common/Champs';
import { serviceAuth } from '../api/auth';
import { useDepartements, useFilieres, usePromotions } from '../hooks/useDocuments';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';

export const MATRICULE_ETUDIANT = /^\d{2}[A-Z]\d{5}$/;
export const MATRICULE_ENSEIGNANT = /^\d{6,9}$/;
export const MOT_DE_PASSE_FORT =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;

export function roleDuMatricule(matricule) {
  const m = (matricule || '').trim();
  if (MATRICULE_ETUDIANT.test(m)) return 'ETUDIANT';
  if (MATRICULE_ENSEIGNANT.test(m)) return 'ENSEIGNANT';
  return null;
}

const schema = z
  .object({
    email: z.string().trim().email('Adresse email invalide.'),
    matricule: z
      .string()
      .trim()
      .refine((v) => roleDuMatricule(v) !== null, {
        message: 'Matricule non reconnu : format étudiant (ex. 24G00333) ou enseignant (ex. 0987654) attendu.',
      }),
    nom: z.string().trim().min(2, 'Nom requis.'),
    prenom: z.string().trim().min(2, 'Prénom requis.'),
    motDePasse: z
      .string()
      .refine((v) => MOT_DE_PASSE_FORT.test(v), {
        message: '8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.',
      }),
    confirmation: z.string(),
  })
  .superRefine((valeurs, ctx) => {
    if (valeurs.confirmation !== valeurs.motDePasse) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmation'], message: 'Les mots de passe ne correspondent pas.' });
    }
  });

function ForceMotDePasse({ valeur }) {
  const critères = [valeur.length >= 8, /[A-Z]/.test(valeur), /\d/.test(valeur), /[^A-Za-z0-9]/.test(valeur)];
  const score = critères.filter(Boolean).length;
  if (!valeur) return null;
  const couleur = score <= 1 ? 'bg-reject' : score <= 2 ? 'bg-wait' : score <= 3 ? 'bg-accent' : 'bg-ok';
  return (
    <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full ${i < score ? couleur : 'bg-surface-alt'}`} />
      ))}
    </div>
  );
}

export default function Inscription() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { notifier } = useToast();
  const [erreur, setErreur] = useState(null);
  const [idDepartement, setIdDepartement] = useState('');
  const [idFiliere, setIdFiliere] = useState('');

  const departements = useDepartements();
  const filieres = useFilieres(idDepartement ? Number(idDepartement) : null);
  const promotions = usePromotions(idFiliere ? Number(idFiliere) : null);

  const formulaire = useForm({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    defaultValues: { email: '', matricule: '', nom: '', prenom: '', motDePasse: '', confirmation: '' },
  });

  const { watch, setValue, setError } = formulaire;
  const matricule = watch('matricule');
  const motDePasse = watch('motDePasse');
  const roleDeduit = roleDuMatricule(matricule);
  const estEtudiant = roleDeduit === 'ETUDIANT';

  const soumettre = async (valeurs) => {
    setErreur(null);
    const promotionChoisie = document.getElementById('promo-select')?.value;
    if (estEtudiant && !promotionChoisie) {
      setError('racine', { message: t('inscription.promotionRequise') });
      return;
    }
    try {
      const rep = await serviceAuth.inscription({
        email: valeurs.email,
        matricule: valeurs.matricule,
        id_promotion: estEtudiant ? Number(promotionChoisie) : undefined,
        nom: valeurs.nom,
        prenom: valeurs.prenom,
        mot_de_passe: valeurs.motDePasse,
        confirmation: valeurs.confirmation,
      });
      notifier({ type: 'succes', message: rep.donnees?.message || t('inscription.succesCreation') });
      navigate(`/verification?email=${encodeURIComponent(valeurs.email)}`, {
        state: { demoCode: rep.meta?.demoCode },
      });
    } catch (e) {
      if (e instanceof ApiError) {
        setErreur({ message: e.message });
        for (const [champ, messages] of Object.entries(e.erreurs || {})) {
          setError(champ, { message: Array.isArray(messages) ? messages[0] : String(messages) });
        }
      } else {
        setErreur({ message: t('erreurs.generique') });
      }
    }
  };

  const messageCascade = (req, cleVide) => {
    if (req.isLoading) return t('inscription.chargement');
    const liste = req.data?.donnees ?? [];
    if (liste.length === 0) return cleVide;
    return null;
  };

  return (
    <CoqueAuth
      titre={t('inscription.titre')}
      sousTitre={t('inscription.sousTitre')}
      pied={
        <p>
          {t('inscription.dejaCompte')}{' '}
          <Link to="/connexion" className="font-semibold text-accent hover:underline">
            {t('auth.connexionTitre')}
          </Link>
        </p>
      }
    >
      <FormProvider {...formulaire}>
      <form onSubmit={formulaire.handleSubmit(soumettre)} noValidate className="space-y-4">
        {erreur && (
          <div role="alert" className="animer-monter flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="font-medium">{erreur.message}</p>
          </div>
        )}

        <ChampTexte
          label={t('inscription.email')}
          nom="email"
          obligatoire
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="prenom.nom@univ-douala.cm"
          aide={t('inscription.emailAide')}
        />

        <div>
          <ChampTexte
            label={t('inscription.matricule')}
            nom="matricule"
            obligatoire
            autoComplete="off"
            placeholder="24G00333"
            aide={t('inscription.matriculeAide')}
          />
          {matricule.trim().length >= 6 && (
            <p className="animer-glisser mt-1.5 flex items-center gap-1.5 text-xs font-medium text-ink-soft">
              {roleDeduit === 'ETUDIANT' ? (
                <><GraduationCap size={13} className="text-accent" aria-hidden="true" /> {t('inscription.roleEtudiantDeduit')}</>
              ) : roleDeduit === 'ENSEIGNANT' ? (
                <><BookOpen size={13} className="text-accent" aria-hidden="true" /> {t('inscription.roleEnseignantDeduit')}</>
              ) : (
                <span className="text-reject">{t('inscription.matriculeInconnu')}</span>
              )}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <ChampTexte label={t('inscription.nom')} nom="nom" obligatoire autoComplete="family-name" />
          <ChampTexte label={t('inscription.prenom')} nom="prenom" obligatoire autoComplete="given-name" />
        </div>

        {/* Cascade promotion : référentiels publics (A1) */}
        <div className="rounded-xl border border-line bg-surface p-4">
          <p className="mb-3 text-sm font-semibold text-ink">{t('inscription.cascadeTitre')}</p>
          <div className="space-y-3">
            <div>
              <label htmlFor="dep-select" className="mb-1.5 block text-sm font-medium text-ink-soft">
                {t('structure.departement')} <span className="text-reject" aria-hidden="true">*</span>
              </label>
              <select
                id="dep-select"
                className="champ-base"
                value={idDepartement}
                onChange={(e) => { setIdDepartement(e.target.value); setIdFiliere(''); }}
              >
                <option value="">{t('actions.choisir')}</option>
                {(departements.data?.donnees ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.nom}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fil-select" className="mb-1.5 block text-sm font-medium text-ink-soft">
                {t('structure.filiere')} <span className="text-reject" aria-hidden="true">*</span>
              </label>
              <select
                id="fil-select"
                className="champ-base"
                value={idFiliere}
                disabled={!idDepartement}
                onChange={(e) => setIdFiliere(e.target.value)}
              >
                <option value="">{t('actions.choisir')}</option>
                {(filieres.data?.donnees ?? []).map((f) => (
                  <option key={f.id} value={f.id}>{f.nom}</option>
                ))}
              </select>
              {idDepartement && messageCascade(filieres, t('inscription.aucuneFiliere')) && (
                <p className="mt-1.5 text-xs text-ink-muted">{messageCascade(filieres, t('inscription.aucuneFiliere'))}</p>
              )}
            </div>

            <div>
              <label htmlFor="promo-select" className="mb-1.5 block text-sm font-medium text-ink-soft">
                {t('structure.promotion')} {estEtudiant && <span className="text-reject" aria-hidden="true">*</span>}
              </label>
              <select
                id="promo-select"
                className="champ-base"
                disabled={!idFiliere}
                onChange={() => setValue('racine', undefined)}
              >
                <option value="">{t('actions.choisir')}</option>
                {(promotions.data?.donnees ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {t('structure.niveau')} {p.niveau} · {p.anneeAcademique}
                  </option>
                ))}
              </select>
              {estEtudiant && <p className="mt-1.5 text-xs text-ink-muted">{t('inscription.promotionAide')}</p>}
            </div>
          </div>
        </div>

        <div>
          <ChampMotDePasse
            label={t('inscription.motDePasse')}
            nom="motDePasse"
            obligatoire
            autoComplete="new-password"
            aide={t('inscription.motDePasseAide')}
          />
          <ForceMotDePasse valeur={motDePasse} />
        </div>

        <ChampMotDePasse label={t('inscription.confirmation')} nom="confirmation" obligatoire autoComplete="new-password" />

        <Bouton type="submit" taille="lg" className="w-full justify-center" charge={formulaire.formState.isSubmitting}>
          {t('inscription.creerCompte')}
        </Bouton>

        <p className="text-center text-xs leading-relaxed text-ink-muted">{t('inscription.noteEtudiant')}</p>
      </form>
      </FormProvider>
    </CoqueAuth>
  );
}
