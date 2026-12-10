// Carte — surface de référence du design system : bordure fine,
// ombre discrète, coin doux (12 px). Survivol : légère élévation.
import { cx } from '../../utils/cx';

export default function Carte({ className, interactive = false, children, ...props }) {
  return (
    <div
      className={cx(
        'rounded-xl border border-line bg-surface shadow-card',
        interactive &&
          'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pop cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
