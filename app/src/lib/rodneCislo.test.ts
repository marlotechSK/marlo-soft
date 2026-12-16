import { describe, expect, it } from 'vitest';
import { chybaRC, datumZRC, jeRodneCislo, najdiRodneCislo } from './rodneCislo';

describe('rodné číslo', () => {
  it('kontrola deliteľnosti 11 a dátumu', () => {
    expect(jeRodneCislo('650218/0135')).toBe(true);
    expect(jeRodneCislo('650218/0136')).toBe(false);
    expect(jeRodneCislo('755218/0141')).toBe(true);
    expect(jeRodneCislo('651318/0135')).toBe(false); // mesiac 13
    expect(jeRodneCislo('520101/123')).toBe(true); // 9-miestne pred 1954
    expect(jeRodneCislo('650101/123')).toBe(false);
  });
  it('dátum a pohlavie', () => {
    expect(datumZRC('755218/0141')).toEqual({ datum: '1975-02-18', pohlavie: 'F' });
    expect(datumZRC('040101/0137')).toEqual({ datum: '2004-01-01', pohlavie: 'M' });
  });
  it('chyba pre formulár', () => {
    expect(chybaRC('')).toBe('');
    expect(chybaRC('650218/0135', '1965-02-18')).toBe('');
    expect(chybaRC('650218/0136')).toMatch(/deliteľné 11/);
    expect(chybaRC('650218/0135', '1965-02-19')).toMatch(/iný/);
    expect(chybaRC('12345')).toMatch(/10 číslic/);
  });
  it('nájde rodné číslo v prečítanom texte', () => {
    const text = 'Rodné číslo / Personal No.\n650218/0135\nRodné priezvisko\nTrvalý pobyt';
    expect(najdiRodneCislo(text)).toBe('650218/0135');
    expect(najdiRodneCislo(text, '1965-02-18', 'M')).toBe('650218/0135');
    // patrí inému dátumu narodenia
    expect(najdiRodneCislo(text, '1966-02-18', 'M')).toBe(null);
  });
  it('opraví zámeny písmen a jednu zle prečítanú číslicu', () => {
    expect(najdiRodneCislo('Rodne cislo 65O218 / O135', '1965-02-18', 'M')).toBe('650218/0135');
    expect(najdiRodneCislo('755218 / 0l41', '1975-02-18', 'F')).toBe('755218/0141');
    expect(najdiRodneCislo('6502181 0135')).toBe('650218/0135'); // lomka čítaná ako 1
    expect(najdiRodneCislo('650218/8135', '1965-02-18', 'M')).toBe('650218/0135'); // 0 čítaná ako 8
    expect(najdiRodneCislo('650218/0185', '1965-02-18', 'M')).toBe(null); // viac možných opráv: radšej nič
    expect(najdiRodneCislo('650213/0135', '1965-02-18', 'M')).toBe('650218/0135'); // zlý začiatok, doplní z dátumu
  });
});
