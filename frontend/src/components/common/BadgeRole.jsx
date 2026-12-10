// Badge de rôle — déduit de /auth/moi (jamais d'un formulaire, D19).
import { GraduationCap, BookOpen, ShieldCheck, Building2 } from 'lucide-react';
import { useI18n } from '../../i18n';

const MAP = {
  ETUDIANT: { icone: GraduationCap, cle: 'roles.etudiant' },
  ENSEIGNANT: { icone: BookOpen, cle: 'roles.enseignant' },
  MODERATEUR: { icone: ShieldCheck, cle: 'roles.moderateur' },
  ADMINISTRATEUR: { icone: Building2, cle: 'roles.administrateur' },
};

export default function BadgeRole({ role, className }) {
  const { t } = useI18n();
  const conf = MAP[role];
  if (!conf) return null;
  const Icone = conf.icone;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary ${className ?? ''}`}
    >
      <Icone size={13} aria-hidden="true" />
      {t(conf.cle)}
    </span>
  );
}
