// Révélation au scroll — IntersectionObserver, animations
// transform/opacity uniquement (60 fps), respect de
// prefers-reduced-motion (le CSS désactive les transitions).
import { useEffect, useRef, useState } from 'react';
import { cx } from '../../utils/cx';

export default function Reveal({ children, delai = 0, className, as: Tag = 'div' }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (entree.isIntersecting) {
          setVisible(true);
          observateur.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={cx('reveal', visible && 'reveal-visible', className)}
      style={{ '--reveal-delai': `${delai}ms` }}
    >
      {children}
    </Tag>
  );
}
