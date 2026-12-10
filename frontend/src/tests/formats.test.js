// Tests unitaires des utilitaires de formatage (contrat D18 : heure
// de Douala, tailles, libellés bilingues, compte à rebours 48 h).
import { describe, it, expect } from 'vitest';
import {
  formaterDate, formaterDateTime, formaterTaille, libelleStatut,
  dureeRestante, initiales, extensionDe, construireParams, nomComplet,
  TAILLE_MAX_OCTETS,
} from '../utils/formats';

describe('formaterTaille', () => {
  it('affiche les octets et les Ko', () => {
    expect(formaterTaille(0)).toBe('0 o');
    expect(formaterTaille(512)).toBe('512 o');
    expect(formaterTaille(512000)).toBe('500 Ko');
  });
  it('affiche les Mo avec une décimale sous 10', () => {
    expect(formaterTaille(2400000)).toBe('2,3 Mo');
    expect(formaterTaille(12 * 1024 * 1024)).toBe('12 Mo');
  });
});

describe('libelleStatut (bilingue)', () => {
  it('traduit les statuts du contrat', () => {
    expect(libelleStatut('EN_ATTENTE', 'fr')).toBe('En attente');
    expect(libelleStatut('EN_ATTENTE', 'en')).toBe('Pending');
    expect(libelleStatut('VALIDE', 'en')).toBe('Approved');
    expect(libelleStatut('INCONNU', 'fr')).toBe('INCONNU');
  });
});

describe('dureeRestante (fenêtre 48 h)', () => {
  it('signale une échéance passée', () => {
    const passe = dureeRestante('2026-01-01T00:00:00Z', new Date('2026-01-02T00:00:00Z'));
    expect(passe.expire).toBe(true);
  });
  it('calcule heures et minutes restantes', () => {
    const reste = dureeRestante('2026-01-02T16:30:00Z', new Date('2026-01-02T10:00:00Z'));
    expect(reste.expire).toBe(false);
    expect(reste.texte).toBe('6 h 30 min');
  });
});

describe('initiales et nomComplet', () => {
  it('extrait les initiales prenom-nom', () => {
    expect(initiales('MEKONTSO', 'MEBAEL')).toBe('MM');
    expect(initiales('', '')).toBe('?');
  });
  it('assemble le nom complet', () => {
    expect(nomComplet({ nom: 'NDONGO', prenom: 'SIMON' })).toBe('SIMON NDONGO');
    expect(nomComplet(null)).toBe('—');
  });
});

describe('extensionDe', () => {
  it('retourne l\'extension en minuscules', () => {
    expect(extensionDe('rapport.FINAL.PDF')).toBe('pdf');
    expect(extensionDe('sans-extension')).toBe('');
  });
});

describe('construireParams', () => {
  it('supprime les valeurs vides et sentinelles', () => {
    expect(construireParams({ a: 1, b: '', c: null, d: 'tous', e: undefined })).toEqual({ a: 1 });
  });
});

describe('dates (D18 : Africa/Douala)', () => {
  it('formate une date ISO en heure de Douala', () => {
    // 10:00 UTC = 11:00 à Douala
    expect(formaterDateTime('2026-12-09T10:00:00Z', 'fr')).toContain('11:00');
    expect(formaterDate('2026-12-09T10:00:00Z', 'fr')).toContain('déc');
  });
});

describe('constante de contrat', () => {
  it('limite de fichier 18 Mo (B2)', () => {
    expect(TAILLE_MAX_OCTETS).toBe(18 * 1024 * 1024);
  });
});
