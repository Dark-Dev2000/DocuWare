// Réinitialisation du mot de passe avec jeton signé (expiration 1 h).
import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, AlertTriangle } from 'lucide-react';
import CoqueAuth from '../components/layout/CoqueAuth';
import Bouton from '../components/common/Bouton';
import { ChampTexte, ChampMotDePasse } from '../components/common/Champs';
import { serviceAuth } from '../api/auth';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import { MOT_DE_PASSE_FORT } from './Inscription';

const schema = z
  .object({
    jeton: z.string().min(10, 'Le jeton reçu par email est requis.'),
    nouveauMotDePasse: z.string().refine((v) => MOT_DE_PASSE_FORT.test(v), {
      message: '8 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.',
    }),
    confirmation: z.string(),
  })
  .superRefine((valeurs, ctx) => {
    if (valeurs.confirmation !== valeurs.nouveauMotDePasse) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmation'], message: 'Les mots de passe ne correspondent pas.' });
    }
  });

export default function MotDePasseReinitialisation() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { notifier } = useToast();
  const [params] = useSearchParams();
  const [erreur, setErreur] = useState(null);

  const formulaire = useForm({
    resolver: zodResolver(schema),
    defaultValues: { jeton: params.get('jeton') || '', nouveauMotDePasse: '', confirmation: '' },
  });

  const soumettre = async (valeurs) => {
    setErreur(null);
    try {
      await serviceAuth.reinitialisation({
        jeton: valeurs.jeton.trim(),
        nouveauMotDePasse: valeurs.nouveauMotDePasse,
      });
      notifier({ type: 'succes', message: t('reinit.succes') });
      navigate('/connexion');
    } catch (err) {
      if (err instanceof ApiError) {
        setErreur(err.message);
        for (const [champ, messages] of Object.entries(err.erreurs || {})) {
          formulaire.setError(champ, { message: Array.isArray(messages) ? messages[0] : String(messages) });
        }
      } else {
        setErreur(t('erreurs.generique'));
      }
    }
  };

  return (
    <CoqueAuth
      titre={t('reinit.titre')}
      sousTitre={t('reinit.sousTitre')}
      pied={
        <p>
          <Link to="/connexion" className="font-semibold text-accent hover:underline">
            {t('oubli.retourConnexion')}
          </Link>
        </p>
      }
    >
      <FormProvider {...formulaire}>
      <form onSubmit={formulaire.handleSubmit(soumettre)} noValidate className="space-y-4">
        {erreur && (
          <div role="alert" className="animer-monter flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="font-medium">{erreur}</p>
          </div>
        )}

        <ChampTexte
          label={t('reinit.jeton')}
          nom="jeton"
          obligatoire
          aide={t('reinit.jetonAide')}
        />
        <ChampMotDePasse
          label={t('reinit.nouveauMotDePasse')}
          nom="nouveauMotDePasse"
          obligatoire
          autoComplete="new-password"
        />
        <ChampMotDePasse
          label={t('inscription.confirmation')}
          nom="confirmation"
          obligatoire
          autoComplete="new-password"
        />

        <Bouton
          type="submit"
          taille="lg"
          className="w-full justify-center"
          icone={KeyRound}
          charge={formulaire.formState.isSubmitting}
        >
          {t('reinit.bouton')}
        </Bouton>
      </form>
      </FormProvider>
    </CoqueAuth>
  );
}
