// Champs de formulaire — labels au-dessus, aide contextuelle,
// erreurs inline (contrat §2.3 : erreurs champ par champ). Les champs
// se branchent sur React Hook Form via useFormContext.
import { forwardRef, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { cx } from '../../utils/cx';

function Etiquette({ label, nom, obligatoire }) {
  return (
    <label htmlFor={nom} className="mb-1.5 block text-sm font-medium text-ink-soft">
      {label}
      {obligatoire && <span className="ml-0.5 text-reject" aria-hidden="true"> *</span>}
    </label>
  );
}

function MessageErreur({ erreur }) {
  if (!erreur) return null;
  return (
    <p role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-reject">
      <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{erreur}</span>
    </p>
  );
}

function Aide({ aide }) {
  if (!aide) return null;
  return <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{aide}</p>;
}

export function ChampTexte({ label, nom, aide, obligatoire = false, className, ...props }) {
  const { register, formState: { errors } } = useFormContext();
  const erreur = errors?.[nom]?.message;
  return (
    <div className={className}>
      <Etiquette label={label} nom={nom} obligatoire={obligatoire} />
      <input
        id={nom}
        aria-invalid={erreur ? 'true' : 'false'}
        className="champ-base"
        {...props}
        {...register(nom)}
      />
      <MessageErreur erreur={erreur} />
      {!erreur && <Aide aide={aide} />}
    </div>
  );
}

export function ChampMotDePasse({ label, nom, aide, obligatoire = false, className, ...props }) {
  const { register, formState: { errors } } = useFormContext();
  const erreur = errors?.[nom]?.message;
  const [visible, setVisible] = useState(false);
  return (
    <div className={className}>
      <Etiquette label={label} nom={nom} obligatoire={obligatoire} />
      <div className="relative">
        <input
          id={nom}
          type={visible ? 'text' : 'password'}
          aria-invalid={erreur ? 'true' : 'false'}
          className="champ-base pr-11"
          {...props}
          {...register(nom)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted transition-colors hover:text-ink"
        >
          {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
      </div>
      <MessageErreur erreur={erreur} />
      {!erreur && <Aide aide={aide} />}
    </div>
  );
}

export function ChampZone({ label, nom, aide, obligatoire = false, className, ...props }) {
  const { register, formState: { errors } } = useFormContext();
  const erreur = errors?.[nom]?.message;
  return (
    <div className={className}>
      <Etiquette label={label} nom={nom} obligatoire={obligatoire} />
      <textarea
        id={nom}
        rows={4}
        aria-invalid={erreur ? 'true' : 'false'}
        className="champ-base resize-y"
        {...props}
        {...register(nom)}
      />
      <MessageErreur erreur={erreur} />
      {!erreur && <Aide aide={aide} />}
    </div>
  );
}

export function ChampSelect({ label, nom, aide, obligatoire = false, options = [], children, className, ...props }) {
  const { register, formState: { errors } } = useFormContext();
  const erreur = errors?.[nom]?.message;
  return (
    <div className={className}>
      <Etiquette label={label} nom={nom} obligatoire={obligatoire} />
      <select
        id={nom}
        aria-invalid={erreur ? 'true' : 'false'}
        className="champ-base appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 fill=%22none%22 stroke=%22%236B7C93%22 stroke-width=%222%22><path d=%22M4 6l4 4 4-4%22/></svg>')] bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-10"
        {...props}
        {...register(nom)}
      >
        {children ?? options.map((o) => (
          <option key={o.valeur ?? o.id} value={o.valeur ?? o.id}>
            {o.libelle ?? o.nom}
          </option>
        ))}
      </select>
      <MessageErreur erreur={erreur} />
      {!erreur && <Aide aide={aide} />}
    </div>
  );
}

/** Champ contrôlé hors RHF (cas particuliers), même style. */
export const ChampLibre = forwardRef(function ChampLibre(
  { label, nom, aide, erreur, obligatoire = false, className, ...props },
  ref
) {
  return (
    <div className={className}>
      {label && <Etiquette label={label} nom={nom} obligatoire={obligatoire} />}
      <input
        id={nom}
        ref={ref}
        aria-invalid={erreur ? 'true' : 'false'}
        className="champ-base"
        {...props}
      />
      <MessageErreur erreur={erreur} />
      {!erreur && <Aide aide={aide} />}
    </div>
  );
});
