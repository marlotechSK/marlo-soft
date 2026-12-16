import { describe, expect, it } from 'vitest';
import {
  citajCislo,
  litreAlkoholu,
  litreZPocitadla,
  prepocetNa20,
  rozdelLimit,
  sadzbyKDatumu,
  vypocitajCenu,
  vyrobneObdobie,
} from './calc';
import { navrhniPosun, skontrolujMeranie } from './checks';

const S2026 = { platnostOd: '2026-01-01', znizenaZaHl: 745.2, plnaZaHl: 1490.4 };
const CEN = { cenaPaleniaZaLA: 5, dphPct: 20, cenaDreva: 10, cenaOdpad: 6 };

describe('prepočet na 20 °C (tabuľka zo starého programu)', () => {
  it('pri 20 °C sa hodnota nemení', () => {
    expect(prepocetNa20(52.4, 20)).toBe(52.4);
    expect(prepocetNa20(40, 20)).toBe(40);
  });
  it('52,4 % pri 16,5 °C = 53,68 %', () => {
    expect(prepocetNa20(52.4, 16.5)).toBe(53.68);
  });
  it('mimo tabuľky vráti null', () => {
    expect(prepocetNa20(52.4, 31)).toBeNull();
    expect(prepocetNa20(101, 20)).toBeNull();
    expect(prepocetNa20(NaN, 20)).toBeNull();
  });
});

describe('litre a počítadlo', () => {
  it('litre absolútneho alkoholu', () => {
    expect(litreAlkoholu(28, 53.68)).toBe(15.03);
    // príklad zo starej databázy: 50 l pri 18,2 % = 9,1 l a.
    expect(litreAlkoholu(50, 18.2)).toBe(9.1);
  });
  it('rozdiel počítadla', () => {
    expect(litreZPocitadla(18452.6, 18480.6)).toBe(28);
  });
});

describe('limit 43 l a. na domácnosť a obdobie', () => {
  it('prvé pálenie pod limit', () => {
    expect(rozdelLimit(15, 0)).toEqual({ znizena: 15, plna: 0, zostavaPo: 28 });
  });
  it('pálenie cez hranicu', () => {
    expect(rozdelLimit(15, 35)).toEqual({ znizena: 8, plna: 7, zostavaPo: 0 });
  });
  it('limit už vyčerpaný', () => {
    expect(rozdelLimit(10, 50)).toEqual({ znizena: 0, plna: 10, zostavaPo: 0 });
  });
  it('presne na limit', () => {
    expect(rozdelLimit(43, 0)).toEqual({ znizena: 43, plna: 0, zostavaPo: 0 });
  });
  // Starý program pri vstupe 10 l a. a 35 už vypálených účtoval 8 l a. zníženou a 2 l a. plnou sadzbou
  // (|35 + 10 - 43|), teda 10 l a. spolu – to sedí. Pri 5 l a. a 35 vypálených ale účtoval 8 + 3,
  // spolu 11 l a. namiesto 5. Tu je to opravené:
  it('oprava chyby starého programu', () => {
    expect(rozdelLimit(5, 35)).toEqual({ znizena: 5, plna: 0, zostavaPo: 3 });
  });
});

describe('cena', () => {
  it('bez zľavy, len znížená sadzba', () => {
    const r = vypocitajCenu({ la: 15.03, znizena: 15.03, plna: 0, sadzby: S2026, cennik: CEN });
    expect(r.danZnizena).toBe(112.0);
    expect(r.sluzba).toBe(75.15);
    expect(r.dph).toBe(12.53);
    expect(r.spolu).toBe(187.15);
  });
  it('so zľavou, drevom, odpadom a plnou sadzbou', () => {
    const r = vypocitajCenu({ la: 20, znizena: 8, plna: 12, sadzby: S2026, cennik: CEN, zlavaPct: 10, drevo: true, odpad: true });
    expect(r.danZnizena).toBe(59.62);
    expect(r.danPlna).toBe(178.85);
    expect(r.sluzba).toBe(100);
    expect(r.zlava).toBe(10);
    expect(r.sluzbySDph).toBe(106);
    expect(r.dph).toBe(17.67);
    expect(r.sluzbyBezDph).toBe(88.33);
    expect(r.spolu).toBe(344.47);
  });
});

describe('výrobné obdobie a sadzby', () => {
  it('jún patrí do predošlého obdobia, júl do nového', () => {
    expect(vyrobneObdobie('2026-06-30').kod).toBe('2025/26');
    expect(vyrobneObdobie('2026-07-01').kod).toBe('2026/27');
    expect(vyrobneObdobie('2026-12-16').od).toBe('2026-07-01');
  });
  it('vyberie sadzby platné k dátumu', () => {
    const z = [S2026, { platnostOd: '2020-01-01', znizenaZaHl: 540, plnaZaHl: 1080 }];
    expect(sadzbyKDatumu(z, '2025-05-01')?.znizenaZaHl).toBe(540);
    expect(sadzbyKDatumu(z, '2026-03-01')?.znizenaZaHl).toBe(745.2);
    expect(sadzbyKDatumu(z, '2019-01-01')).toBeNull();
  });
  it('číta čísla s čiarkou', () => {
    expect(citajCislo('18 480,6')).toBe(18480.6);
    expect(citajCislo('52.4')).toBe(52.4);
    expect(citajCislo('')).toBeNaN();
  });
});

describe('kontrola preklepov', () => {
  it('5,24 % navrhne 52,4 %', () => {
    expect(navrhniPosun(5.24, 30, 85)).toBe(52.4);
    const u = skontrolujMeranie({ lieh: 5.24, teplota: 16.5, pocitadloPred: 100, pocitadloPo: 120 });
    expect(u).toHaveLength(1);
    expect(u[0].pole).toBe('lieh');
    expect(u[0].navrh).toBe(52.4);
  });
  it('počítadlo nižšie než naposledy', () => {
    const u = skontrolujMeranie({ lieh: 52, teplota: 16, pocitadloPred: 18452.6, pocitadloPo: 1848.6 });
    expect(u.map((x) => x.pole)).toEqual(['pocitadlo']);
  });
  it('správne hodnoty prejdú', () => {
    expect(skontrolujMeranie({ lieh: 52.4, teplota: 16.5, pocitadloPred: 18452.6, pocitadloPo: 18480.6, kvasL: 300 })).toEqual([]);
  });
});

import { riedenie } from './calc';
describe('riedenie', () => {
  it('10 l 60 % na 50 % = 2 l vody, 12 l spolu', () => {
    expect(riedenie(10, 60, 50)).toEqual({ voda: 2, spolu: 12, la: 6 });
  });
  it('nedá sa riediť na vyššiu silu', () => {
    expect(riedenie(10, 40, 50)).toBeNull();
  });
});
