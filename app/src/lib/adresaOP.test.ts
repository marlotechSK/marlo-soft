import { describe, expect, it } from 'vitest';
import { citajAdresu, najblizsiaUlica, rozlozAdresu, type Obec } from './adresaOP';
import obceJson from '../data/obce.json';

const obce = obceJson as Obec[];

describe('adresa z preukazu', () => {
  it('ulica, číslo a obec', () => {
    const a = rozlozAdresu('Hlavná 1234/5, Prešov', obce)!;
    expect(a.obec).toBe('Prešov');
    expect(a.ulica).toBe('Hlavná');
    expect(a.cisloDomu).toBe('1234/5');
    expect(a.psc).toMatch(/^0\d\d \d\d$/);
  });
  it('obec bez ulíc', () => {
    const a = rozlozAdresu('Abrahám 245', obce)!;
    expect(a.obec).toBe('Abrahám');
    expect(a.ulica).toBe('');
    expect(a.cisloDomu).toBe('245');
  });
  it('mestská časť a opačné poradie', () => {
    const a = rozlozAdresu('Košice - Barca, Pod Horou 12', obce)!;
    expect(a.obec).toBe('Košice - Barca');
    expect(a.ulica).toBe('Pod Horou');
    expect(a.cisloDomu).toBe('12');
  });
  it('nájde trvalý pobyt v celom texte zadnej strany', () => {
    const text = [
      'Rodné číslo / Personal No.',
      '650218/0135',
      'Trvalý pobyt / Permanent residence',
      'Hlavná 12, Abrahám',
      'Vydal / Issuing authority',
      'OR PZ Galanta',
      'IDSVKAB1234567<<<<<<<<<<<<<<<',
    ].join('\n');
    const a = citajAdresu(text, obce)!;
    expect(a.obec).toBe('Abrahám');
    expect(a.ulica).toBe('Hlavná');
    expect(a.cisloDomu).toBe('12');
  });
  it('bez adresy na preukaze vráti null', () => {
    expect(citajAdresu('Rodné číslo\n650218/0135\nVydal', obce)).toBe(null);
  });
  it('oprava ulice podľa registra', () => {
    expect(najblizsiaUlica(['Hlavná', 'Školská', 'Mierová'], 'Sko1ska')).toBe('Školská');
    expect(najblizsiaUlica(['Hlavná', 'Školská'], 'Úplne iná')).toBe(null);
  });
});
