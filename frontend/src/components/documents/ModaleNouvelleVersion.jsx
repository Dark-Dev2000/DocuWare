// Modale partagée « nouvelle version » (A4) — fichier + commentaire de
// version ; sur un document VALIDE, la nouvelle version reste EN_ATTENTE.
import { useState, useRef } from 'react';
import { UploadCloud, FileText, AlertTriangle } from 'lucide-react';
import Modale from '../common/Modale';
import Bouton from '../common/Bouton';
import { serviceDocuments } from '../../api/documents';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../i18n';
import { ApiError } from '../../api/client';
import { TAILLE_MAX_OCTETS, formaterTaille } from '../../utils/formats';

export default function ModaleNouvelleVersion({ ouvert, fermer, document, onSucces }) {
  const { t, langue } = useI18n();
  const { notifier } = useToast();
  const [fichier, setFichier] = useState(null);
  const [commentaire, setCommentaire] = useState('');
  const [erreur, setErreur] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const refFichier = useRef(null);

  const choisirFichier = (f) => {
    setErreur(null);
    if (!f) return;
    if (f.size > TAILLE_MAX_OCTETS) {
      setErreur(t('depot.fichierTropGrand', { taille: formaterTaille(f.size) }));
      return;
    }
    setFichier(f);
  };

  const envoyer = async () => {
    if (!fichier) {
      setErreur(t('depot.choisirFichier'));
      return;
    }
    setErreur(null);
    setEnCours(true);
    try {
      const fd = new FormData();
      fd.append('fichier', fichier);
      fd.append('commentaire_version', commentaire);
      await serviceDocuments.ajouterVersion(document.id, fd);
      notifier({
        type: 'succes',
        titre: t('mesDepots.versionEnvoyee'),
        message: t('mesDepots.versionEnAttente'),
      });
      onSucces?.();
      fermer();
    } catch (e) {
      if (e instanceof ApiError) setErreur(e.message);
      else setErreur(t('erreurs.generique'));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modale ouvert={ouvert} fermer={fermer} titre={t('mesDepots.nouvelleVersionTitre', { titre: document?.titre })} taille="md">
      <div className="space-y-4">
        {erreur && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-reject/30 bg-reject-bg px-4 py-3 text-sm text-reject">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="font-medium">{erreur}</p>
          </div>
        )}

        <button
          type="button"
          onClick={() => refFichier.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line px-4 py-8 transition-colors hover:border-accent hover:bg-accent-soft"
        >
          {fichier ? (
            <>
              <FileText size={26} className="text-accent" aria-hidden="true" />
              <span className="text-sm font-medium text-ink">{fichier.name}</span>
              <span className="text-xs text-ink-muted">{formaterTaille(fichier.size)}</span>
            </>
          ) : (
            <>
              <UploadCloud size={26} className="text-ink-muted" aria-hidden="true" />
              <span className="text-sm font-medium text-ink-soft">{t('depot.choisirFichier')}</span>
              <span className="text-xs text-ink-muted">{t('depot.tailleMax')}</span>
            </>
          )}
        </button>
        <input
          ref={refFichier}
          type="file"
          className="hidden"
          onChange={(e) => choisirFichier(e.target.files?.[0])}
        />

        <div>
          <label htmlFor="commentaire-version" className="mb-1.5 block text-sm font-medium text-ink-soft">
            {t('depot.commentaireVersion')}
          </label>
          <textarea
            id="commentaire-version"
            rows={3}
            value={commentaire}
            onChange={(e) => setCommentaire(e.target.value)}
            className="champ-base resize-y"
            placeholder={t('depot.commentaireAide')}
          />
        </div>

        <div className="rounded-lg bg-surface-alt px-4 py-3 text-xs leading-relaxed text-ink-soft">
          {t('mesDepots.versionRegles')}
        </div>

        <div className="flex justify-end gap-2">
          <Bouton variante="contour" onClick={fermer} disabled={enCours}>
            {t('actions.annuler')}
          </Bouton>
          <Bouton onClick={envoyer} charge={enCours}>
            {t('actions.envoyer')}
          </Bouton>
        </div>
      </div>
    </Modale>
  );
}
