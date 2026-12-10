// =============================================================
// Internationalisation FR / EN — DocuWare
// Solution légère maison (aucune dépendance superflue) : deux
// dictionnaires imbriqués, persistance du choix, repli sur le
// français. Le français est la langue de référence du contrat API
// : les messages renvoyés par le serveur restent tels qu'ils sont
// reçus (data), seule l'interface est traduite.
// =============================================================
import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { dicoFr } from './fr';
import { dicoEn } from './en';

export const LANGUES = [
  { code: 'fr', libelle: 'Français' },
  { code: 'en', libelle: 'English' },
];

const CLE_STOCKAGE = 'docuware.langue';
const Dictionnaires = { fr: dicoFr, en: dicoEn };
const I18nContext = createContext(null);

function langueInitiale() {
  const enregistree = localStorage.getItem(CLE_STOCKAGE);
  if (enregistree === 'fr' || enregistree === 'en') return enregistree;
  const navigateur = (navigator.language || 'fr').toLowerCase();
  return navigateur.startsWith('en') ? 'en' : 'fr';
}

export function I18nProvider({ children }) {
  const [langue, setLangue] = useState(langueInitiale);

  useEffect(() => {
    document.documentElement.lang = langue;
    localStorage.setItem(CLE_STOCKAGE, langue);
  }, [langue]);

  const t = useCallback(
    (cle, variables) => {
      const chercher = (dico) =>
        cle.split('.').reduce((noeud, partie) => (noeud == null ? undefined : noeud[partie]), dico);
      let texte = chercher(Dictionnaires[langue]) ?? chercher(Dictionnaires.fr);
      if (texte == null) return cle;
      if (variables) {
        for (const [nom, valeur] of Object.entries(variables)) {
          texte = texte.replaceAll(`{${nom}}`, String(valeur));
        }
      }
      return texte;
    },
    [langue]
  );

  const changerLangue = useCallback((code) => {
    if (code === 'fr' || code === 'en') setLangue(code);
  }, []);

  const valeur = useMemo(() => ({ langue, changerLangue, t }), [langue, changerLangue, t]);
  return <I18nContext.Provider value={valeur}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n doit être utilisé dans I18nProvider');
  return ctx;
}
