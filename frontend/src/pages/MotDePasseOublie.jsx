// Mot de passe oublié — réponse toujours neutre (pas d'énumération
// d'emails, C3). En mode démonstration, le jeton simulé est proposé.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, Info } from 'lucide-react';
import CoqueAuth from '../components/layout/CoqueAuth';
import Bouton from '../components/common/Bouton';
import { ChampTexte } from '../components/common/Champs';
import { serviceAuth } from '../api/auth';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';

export default function MotDePasseOublie() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [demoJeton, setDemoJeton] = useState(null);
  const [enCours, setEnCours] = useState(false);

  const soumettre = async (e) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setErreur(t('oubli.emailInvalide'));
      return;
    }
    setErreur(null);
    setEnCours(true);
    try {
      const rep = await serviceAuth.motDePasseOubli(email);
      setMessage(rep.donnees?.message || t('oubli.succes'));
      if (rep.meta?.demoJeton) setDemoJeton(rep.meta.demoJeton);
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : t('erreurs.generique'));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <CoqueAuth
      titre={t('oubli.titre')}
      sousTitre={t('oubli.sousTitre')}
      pied={
        <p>
          <Link to="/connexion" className="font-semibold text-accent hover:underline">
            {t('oubli.retourConnexion')}
          </Link>
        </p>
      }
    >
      {message ? (
        <div className="animer-letal space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-ok/30 bg-ok-bg px-4 py-3.5 text-sm text-ok">
            <MailCheck size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{message}</p>
          </div>
          {demoJeton && (
            <div className="rounded-xl border border-dashed border-info/40 bg-info-bg px-4 py-3 text-sm text-info">
              <p className="flex items-center gap-1.5 font-semibold">
                <Info size={14} aria-hidden="true" /> {t('demo.titre')}
              </p>
              <p className="mt-1.5">{t('demo.jetonOubli')}</p>
              <Link
                to={`/mot-de-passe/reinitialisation?jeton=${encodeURIComponent(demoJeton)}`}
                className="mt-2 inline-block font-semibold underline"
              >
                {t('oubli.allerReinitialisation')}
              </Link>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={soumettre} noValidate className="space-y-4">
          {erreur && (
            <p role="alert" className="rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm font-medium text-reject">
              {erreur}
            </p>
          )}
          <ChampTexte
            label={t('oubli.email')}
            nom="email"
            obligatoire
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="prenom.nom@univ-douala.cm"
          />
          <Bouton type="submit" taille="lg" className="w-full justify-center" charge={enCours}>
            {t('oubli.envoyer')}
          </Bouton>
        </form>
      )}
    </CoqueAuth>
  );
}
