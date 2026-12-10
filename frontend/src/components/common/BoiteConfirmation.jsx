// Confirmation obligatoire avant toute action destructive (règle design).
import Bouton from './Bouton';
import Modale from './Modale';

export default function BoiteConfirmation({
  ouvert,
  fermer,
  titre,
  message,
  libelleConfirmer = 'Confirmer',
  libelleAnnuler = 'Annuler',
  variante = 'danger',
  enCours = false,
  onConfirmer,
}) {
  return (
    <Modale ouvert={ouvert} fermer={fermer} titre={titre} taille="sm">
      <p className="text-sm leading-relaxed text-ink-soft">{message}</p>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Bouton variante="contour" onClick={fermer} disabled={enCours}>
          {libelleAnnuler}
        </Bouton>
        <Bouton variante={variante} onClick={onConfirmer} charge={enCours}>
          {libelleConfirmer}
        </Bouton>
      </div>
    </Modale>
  );
}
