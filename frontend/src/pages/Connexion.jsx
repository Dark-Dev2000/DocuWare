// Connexion — identifiant (email OU matricule) + mot de passe.
// AUCUN choix de rôle : l'interface s'adapte au compte authentifié (D19).
// Erreurs gérées : IDENTIFIANTS_INVALIDES (message unique — C2),
// EMAIL_NON_VERIFIE (renvoi de code), COMPTE_SUSPENDU (écran dédié).
import { useState } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { AlertTriangle, MailCheck, Info } from 'lucide-react';
import CoqueAuth from '../components/layout/CoqueAuth';
import Bouton from '../components/common/Bouton';
import { ChampTexte, ChampMotDePasse } from '../components/common/Champs';
import { serviceAuth } from '../api/auth';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';

const schema = z.object({
  identifiant: z.string().trim().min(4, 'Saisissez votre email ou votre matricule.'),
  motDePasse: z.string().min(1, 'Saisissez votre mot de passe.'),
});

export default function Connexion() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const { connexion } = useAuth();
  const { notifier } = useToast();
  const [erreur, setErreur] = useState(null); // { code, message }
  const [emailNonVerifie, setEmailNonVerifie] = useState(false);
  const [renvoiEnCours, setRenvoiEnCours] = useState(false);

  const formulaire = useForm({
    resolver: zodResolver(schema),
    defaultValues: { identifiant: '', motDePasse: '' },
  });

  const soumettre = async (valeurs) => {
    setErreur(null);
    setEmailNonVerifie(false);
    try {
      await connexion(valeurs);
      notifier({ type: 'succes', titre: t('auth.bienvenueTitre'), message: t('auth.bienvenueTexte') });
      navigate(location.state?.de || '/accueil', { replace: true });
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.code === 'EMAIL_NON_VERIFIE') setEmailNonVerifie(true);
        setErreur({ code: e.code, message: e.message });
      } else {
        setErreur({ code: 'ERREUR_SERVEUR', message: t('erreurs.generique') });
      }
    }
  };

  const renvoyerCode = async () => {
    setRenvoiEnCours(true);
    try {
      const identifiant = formulaire.getValues('identifiant');
      const estEmail = identifiant.includes('@');
      const email = estEmail
        ? identifiant
        : (await serviceAuth.moi().catch(() => null))?.donnees?.email || identifiant;
      await serviceAuth.renvoiCode(email);
      notifier({ type: 'succes', message: t('auth.codeRenvoye') });
      navigate(`/verification?email=${encodeURIComponent(email)}`);
    } catch (e) {
      setErreur({ code: e.code, message: e.message });
    } finally {
      setRenvoiEnCours(false);
    }
  };

  const enModeMocks = import.meta.env.VITE_USE_MOCKS !== 'false';
  const remplirDemo = (identifiant) => {
    formulaire.setValue('identifiant', identifiant);
    formulaire.setValue('motDePasse', 'DocuWare2026!');
  };

  return (
    <CoqueAuth
      titre={t('auth.connexionTitre')}
      sousTitre={t('auth.connexionSousTitre')}
      pied={
        <p>
          {t('auth.pasDeCompte')}{' '}
          <Link to="/inscription" className="font-semibold text-accent hover:underline">
            {t('auth.inscrire')}
          </Link>
        </p>
      }
    >
      <FormProvider {...formulaire}>
        <form onSubmit={formulaire.handleSubmit(soumettre)} noValidate className="space-y-4">
        {erreur && !emailNonVerifie && (
          <div role="alert" className="animer-monter flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium">{erreur.message}</p>
            </div>
          </div>
        )}

        {emailNonVerifie && (
          <div role="alert" className="animer-monter rounded-xl border border-wait/40 bg-wait-bg px-4 py-3.5">
            <p className="flex items-start gap-2.5 text-sm text-wait">
              <MailCheck size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="font-medium">{erreur?.message}</span>
            </p>
            <Bouton variante="contour" taille="sm" className="mt-3 w-full" charge={renvoiEnCours} onClick={renvoyerCode}>
              {t('auth.renvoiCode')}
            </Bouton>
          </div>
        )}

        <ChampTexte
          label={t('auth.identifiant')}
          nom="identifiant"
          obligatoire
          autoComplete="username"
          placeholder="24G00333 ou prenom.nom@univ-douala.cm"
        />
        <ChampMotDePasse label={t('auth.motDePasse')} nom="motDePasse" obligatoire autoComplete="current-password" />

        <div className="flex justify-end">
          <Link to="/mot-de-passe/oublie" className="text-sm font-medium text-accent hover:underline">
            {t('auth.motDePasseOublie')}
          </Link>
        </div>

        <Bouton type="submit" taille="lg" className="w-full justify-center" charge={formulaire.formState.isSubmitting}>
          {t('auth.connexionTitre')}
        </Bouton>
      </form>
      </FormProvider>

      {enModeMocks && (
        <div className="mt-8 rounded-xl border border-dashed border-line bg-surface p-4">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            <Info size={13} aria-hidden="true" />
            {t('demo.titre')}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            {t('demo.explication')}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {[
              { id: '24G00333', libelle: t('roles.etudiant') },
              { id: '0987654', libelle: t('roles.enseignant') },
              { id: '0977231', libelle: t('roles.moderateur') },
              { id: '0955432', libelle: t('roles.administrateur') },
            ].map((compte) => (
              <button
                key={compte.id}
                type="button"
                onClick={() => remplirDemo(compte.id)}
                className="rounded-lg border border-line bg-surface px-3 py-2.5 text-left text-xs transition-colors hover:border-accent hover:bg-accent-soft"
              >
                <span className="block font-bold text-ink">{compte.libelle}</span>
                <span className="text-ink-muted">{compte.id}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </CoqueAuth>
  );
}
