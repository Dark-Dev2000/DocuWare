// Débounce : stabilise une valeur (recherche 300 ms — exigence front).
import { useState, useEffect } from 'react';

export function useDebounce(valeur, delaiMs = 300) {
  const [valeurRetardee, setValeurRetardee] = useState(valeur);

  useEffect(() => {
    const t = setTimeout(() => setValeurRetardee(valeur), delaiMs);
    return () => clearTimeout(t);
  }, [valeur, delaiMs]);

  return valeurRetardee;
}
