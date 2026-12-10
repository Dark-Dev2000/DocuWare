// Modale partagée « contester un rejet » — CONTESTATION_REJET (I2),
// possible uniquement dans la fenêtre de 48 h (D6) ; hors délai :
// 409 DELAI_DEPASSE, affiché tel quel par le contrat.
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Modale from '../common/Modale';
import Bouton from '../common/Bouton';
import { serviceModeration } from '../../api/moderation';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n';
import { ApiError } from '../../api/client';

export default function ModaleContestation({ ouvert, fermer, document, onSucces }) {
  const { t } = useI18n();
  const { notifier } = useToast();
  const [motif, setMotif] = useState('');
  const [erreur, setErreur] = useState(null);
  const [enCours, setEnCours] = useState(false);

  const envoyer = async () => {
    if (motif.trim().length < 10) {
      setErreur(t('mesDepots.contestationMotifCourt'));
      return;
    }
    setErreur(null);
    setEnCours(true);
    try {
      await serviceModeration.creerRequete({
        type: 'CONTESTATION_REJET',
        motif: motif.trim(),
        idDocument: document.id,
      });
      notifier({
        type: 'succes',
        titre: t('mesDepots.contestationEnvoyee'),
        message: t('mesDepots.contestationExplication'),
      });
      onSucces?.();
      fermer();
    } catch (e) {
      setErreur(e instanceof ApiError ? e.message : t('erreurs.generique'));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modale ouvert={ouvert} fermer={fermer} titre={t('mesDepots.contesterTitre')} taille="md">
      <div className="space-y-4">
        {erreur && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="font-medium">{erreur}</p>
          </div>
        )}

        <p className="rounded-lg bg-surface-alt px-4 py-3 text-sm leading-relaxed text-ink-soft">
          {t('mesDepots.contesterContexte', { titre: document?.titre })}
        </p>

        <div>
          <label htmlFor="motif-contestation" className="mb-1.5 block text-sm font-medium text-ink-soft">
            {t('mesDepots.contestationMotif')} <span className="text-reject" aria-hidden="true">*</span>
          </label>
          <textarea
            id="motif-contestation"
            rows={5}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            className="champ-base resize-y"
            placeholder={t('mesDepots.contestationMotifAide')}
          />
        </div>

        <div className="flex justify-end gap-2">
          <Bouton variante="contour" onClick={fermer} disabled={enCours}>
            {t('actions.annuler')}
          </Bouton>
          <Bouton onClick={envoyer} charge={enCours}>
            {t('mesDepots.contesterEnvoyer')}
          </Bouton>
        </div>
      </div>
    </Modale>
  );
}
