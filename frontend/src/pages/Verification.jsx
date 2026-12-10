// Vérification de l'email par code à 6 chiffres — renvoi de code avec
// compteur de 60 s (throttling 1/60 s du contrat), expiration 15 min,
// 5 tentatives maximum (C1/C3).
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams, Link, useLocation } from 'react-router-dom';
import { MailCheck, AlertTriangle, ArrowRight } from 'lucide-react';
import CoqueAuth from '../components/layout/CoqueAuth';
import Bouton from '../components/common/Bouton';
import { serviceAuth } from '../api/auth';
import { ApiError } from '../api/client';
import { useI18n } from '../i18n';

export default function Verification() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const email = params.get('email') || '';

  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState(null);
  const [verifie, setVerifie] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [secondes, setSecondes] = useState(60);
  const [demoCode, setDemoCode] = useState(location.state?.demoCode ?? null);
  const refCode = useRef(null);

  useEffect(() => {
    refCode.current?.focus();
  }, []);

  useEffect(() => {
    if (secondes <= 0) return undefined;
    const t2 = setTimeout(() => setSecondes((s) => s - 1), 1000);
    return () => clearTimeout(t2);
  }, [secondes]);

  const verifier = async (e) => {
    e.preventDefault();
    setErreur(null);
    setEnCours(true);
    try {
      const rep = await serviceAuth.verificationEmail({ email, code: code.trim() });
      setVerifie(true);
      setDemoCode(null);
      if (rep?.meta?.demoCode) setDemoCode(rep.meta.demoCode);
    } catch (err) {
      if (err instanceof ApiError) setErreur({ message: err.message });
      else setErreur({ message: t('erreurs.generique') });
    } finally {
      setEnCours(false);
    }
  };

  const renvoyer = async () => {
    setErreur(null);
    try {
      const rep = await serviceAuth.renvoiCode(email);
      setSecondes(60);
      setCode('');
      if (rep?.meta?.demoCode) setDemoCode(rep.meta.demoCode);
    } catch (err) {
      if (err instanceof ApiError) setErreur({ message: err.message });
    }
  };

  return (
    <CoqueAuth
      titre={t('verification.titre')}
      sousTitre={
        verifie
          ? t('verification.sousTitreSucces')
          : `${t('verification.sousTitre')} ${email}`
      }
      pied={
        <p>
          {t('verification.retour')}{' '}
          <Link to="/connexion" className="font-semibold text-accent hover:underline">
            {t('auth.connexionTitre')}
          </Link>
        </p>
      }
    >
      {verifie ? (
        <div className="animer-letal text-center">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-ok-bg text-ok">
            <MailCheck size={30} aria-hidden="true" />
          </span>
          <p className="text-[15px] leading-relaxed text-ink-soft">{t('verification.succes')}</p>
          <Bouton taille="lg" className="mt-6 w-full justify-center" icone={ArrowRight} onClick={() => navigate('/connexion')}>
            {t('verification.allerConnexion')}
          </Bouton>
        </div>
      ) : (
        <form onSubmit={verifier} noValidate className="space-y-4">
          {erreur && (
            <div role="alert" className="animer-monter flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p className="font-medium">{erreur.message}</p>
            </div>
          )}

          {demoCode && (
            <div className="rounded-xl border border-dashed border-info/40 bg-info-bg px-4 py-3 text-sm text-info">
              <strong className="font-semibold">{t('demo.titre')} :</strong> {t('demo.codeEnvoye')}{' '}
              <code className="rounded bg-surface px-1.5 py-0.5 font-bold">{demoCode}</code>
            </div>
          )}

          <div>
            <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-ink-soft">
              {t('verification.code')} <span className="text-reject" aria-hidden="true">*</span>
            </label>
            <input
              id="code"
              ref={refCode}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              aria-invalid={erreur ? 'true' : 'false'}
              className="champ-base text-center text-2xl font-bold tracking-[0.4em]"
            />
            <p className="mt-1.5 text-xs text-ink-muted">{t('verification.codeAide')}</p>
          </div>

          <Bouton type="submit" taille="lg" className="w-full justify-center" charge={enCours} disabled={code.length < 6}>
            {t('verification.verifier')}
          </Bouton>

          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-muted">{t('verification.codeExpire')}</span>
            {secondes > 0 ? (
              <span className="font-medium tabular-nums text-ink-muted">
                {t('verification.renvoiDans', { secondes })}
              </span>
            ) : (
              <button
                type="button"
                onClick={renvoyer}
                className="font-semibold text-accent hover:underline"
              >
                {t('auth.renvoiCode')}
              </button>
            )}
          </div>
        </form>
      )}
    </CoqueAuth>
  );
}
