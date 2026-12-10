// Profil — informations du compte, changement de mot de passe,
// avertissements reçus (visibles via notifications du contrat) et
// déconnexion propre (blacklist du refresh).
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useForm, FormProvider } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  KeyRound, LogOut, ShieldAlert, GraduationCap, Mail, Hash, CalendarDays,
  Building2, Layers, Users2, Clock,
} from 'lucide-react';
import Carte from '../components/common/Carte';
import BadgeRole from '../components/common/BadgeRole';
import BadgeStatut from '../components/common/BadgeStatut';
import Bouton from '../components/common/Bouton';
import { ChampMotDePasse } from '../components/common/Champs';
import { serviceAuth } from '../api/auth';
import { serviceNotifications } from '../api/notifications';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import { ApiError } from '../api/client';
import { formaterDate, nomComplet, initiales } from '../utils/formats';
import { MOT_DE_PASSE_FORT } from './Inscription';

const schema = z
  .object({
    ancienMotDePasse: z.string().min(1, 'Saisissez votre mot de passe actuel.'),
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

export default function Profil() {
  const { t, langue } = useI18n();
  const { profil, deconnexion } = useAuth();
  const navigate = useNavigate();
  const { notifier } = useToast();

  // Avertissements reçus : visibles via les notifications AVERTISSEMENT
  // (l'endpoint /utilisateurs/{id}/avertissements est réservé à l'admin)
  const avertissements = useQuery({
    queryKey: ['notifications', 'avertissements'],
    queryFn: () => serviceNotifications.lister({ page: 1, taillePage: 50 }),
    select: (rep) => (rep.donnees ?? []).filter((n) => n.type === 'AVERTISSEMENT'),
  });

  const formulaire = useForm({
    resolver: zodResolver(schema),
    defaultValues: { ancienMotDePasse: '', nouveauMotDePasse: '', confirmation: '' },
  });

  const changerMotDePasse = async (valeurs) => {
    try {
      await serviceAuth.changerMotDePasse({
        ancienMotDePasse: valeurs.ancienMotDePasse,
        nouveauMotDePasse: valeurs.nouveauMotDePasse,
      });
      notifier({ type: 'succes', message: t('profil.motDePasseChange') });
      formulaire.reset();
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.erreurs?.nouveauMotDePasse) {
          formulaire.setError('nouveauMotDePasse', { message: e.erreurs.nouveauMotDePasse[0] });
        }
        notifier({ type: 'erreur', message: e.message });
      }
    }
  };

  if (!profil) return null;

  return (
    <div className="animer-monter mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink">{t('profil.titre')}</h1>

      {/* Carte identité */}
      <Carte className="overflow-hidden">
        <div className="flex items-center gap-4 bg-primary px-6 py-6 text-on-primary">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-on-primary/15 text-xl font-bold">
            {initiales(profil.nom, profil.prenom)}
          </span>
          <div className="min-w-0">
            <p className="text-lg font-bold">{nomComplet(profil)}</p>
            <p className="text-sm text-on-primary/75">{profil.matricule}</p>
          </div>
          <span className="ml-auto">
            <span className="rounded-full bg-on-primary/15 px-3 py-1.5 text-xs font-bold">
              {t('roles.' + profil.role.toLowerCase())}
            </span>
          </span>
        </div>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 p-6 sm:grid-cols-2">
          <Ligne icone={Mail} libelle={t('profil.email')} valeur={profil.email} />
          <Ligne icone={Hash} libelle={t('profil.matricule')} valeur={profil.matricule} />
          <Ligne icone={CalendarDays} libelle={t('profil.inscription')} valeur={formaterDate(profil.dateCreation, langue)} />
          <Ligne
            icone={GraduationCap}
            libelle={t('profil.promotion')}
            valeur={profil.promotion
              ? `${t('structure.niveau')} ${profil.promotion.niveau} · ${profil.promotion.anneeAcademique}`
              : '—'}
          />
          <Ligne icone={Layers} libelle={t('structure.filiere')} valeur={profil.promotion?.filiere?.nom} />
          <Ligne icone={Building2} libelle={t('structure.departement')} valeur={profil.promotion?.filiere?.departement?.nom} />
        </dl>
        <div className="border-t border-line px-6 py-3.5">
          <div className="flex items-center gap-2">
            <span className="text-sm text-ink-muted">{t('profil.statutCompte')}</span>
            <BadgeStatut statut={profil.statutCompte} libelle={t('statuts.' + profil.statutCompte)} />
          </div>
        </div>
      </Carte>

      {/* Changement de mot de passe */}
      <Carte className="p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
          <KeyRound size={15} aria-hidden="true" />
          {t('profil.changerMotDePasse')}
        </h2>
        <FormProvider {...formulaire}>
        <form onSubmit={formulaire.handleSubmit(changerMotDePasse)} noValidate className="max-w-md space-y-4">
          <ChampMotDePasse label={t('profil.ancienMotDePasse')} nom="ancienMotDePasse" obligatoire autoComplete="current-password" />
          <ChampMotDePasse label={t('profil.nouveauMotDePasse')} nom="nouveauMotDePasse" obligatoire autoComplete="new-password" aide={t('inscription.motDePasseAide')} />
          <ChampMotDePasse label={t('inscription.confirmation')} nom="confirmation" obligatoire autoComplete="new-password" />
          <Bouton type="submit" charge={formulaire.formState.isSubmitting}>{t('profil.boutonMotDePasse')}</Bouton>
        </form>
        </FormProvider>
      </Carte>

      {/* Avertissements */}
      <Carte className="p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-ink-muted">
          <ShieldAlert size={15} aria-hidden="true" />
          {t('profil.avertissements')}
        </h2>
        {(avertissements.data ?? []).length === 0 ? (
          <p className="rounded-lg bg-surface-alt px-4 py-3 text-sm text-ink-muted">{t('profil.aucunAvertissement')}</p>
        ) : (
          <ul className="space-y-2.5">
            {(avertissements.data ?? []).map((a) => (
              <li key={a.id} className="rounded-lg border border-suspended/30 bg-suspended-bg px-4 py-3">
                <p className="text-sm leading-relaxed text-ink-soft">{a.contenu}</p>
                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
                  <Clock size={12} aria-hidden="true" />
                  {formaterDate(a.dateEnvoi, langue)}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-muted">{t('profil.avertissementNote')}</p>
      </Carte>

      {/* Déconnexion */}
      <div className="flex justify-end">
        <Bouton variante="danger" icone={LogOut} onClick={() => { deconnexion(); navigate('/connexion'); }}>
          {t('actions.deconnexion')}
        </Bouton>
      </div>
    </div>
  );
}

function Ligne({ icone: Icone, libelle, valeur }) {
  return (
    <div className="flex items-start gap-3">
      <Icone size={16} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden="true" />
      <div className="min-w-0">
        <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{libelle}</dt>
        <dd className="mt-0.5 truncate text-sm font-medium text-ink">{valeur || '—'}</dd>
      </div>
    </div>
  );
}
