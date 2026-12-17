import { describe, expect, it } from 'vitest';
import { cislaSlovom, normalizuj, rozober, type KontextHlasu } from './hlas';

const K: KontextHlasu = {
  ovocie: ['Slivky', 'Hrušky', 'Jablká', 'Marhule', 'Čerešne', 'Broskyne', 'Zmes'],
  kotly: [
    { cislo: 1, nazov: 'Kotol 1' },
    { cislo: 2, nazov: 'Veľký' },
  ],
  pestovatelia: [
    { id: 'a', meno: 'Ján', priezvisko: 'Novák', obec: 'Pezinok' },
    { id: 'b', meno: 'Peter', priezvisko: 'Novák', obec: 'Modra' },
    { id: 'c', meno: 'Mária', priezvisko: 'Kováčová', obec: 'Senec' },
  ],
};

describe('čísla slovom', () => {
  it('skladá stovky, desiatky a jednotky', () => {
    expect(cislaSlovom('dvesto patdesiat litrov')).toBe('250 litrov');
    expect(cislaSlovom('dvestopatdesiat')).toBe('250');
    expect(cislaSlovom('tisic patsto tridsat')).toBe('1530');
    expect(cislaSlovom('dva tisic sto')).toBe('2100');
    expect(cislaSlovom('kotol dva')).toBe('kotol 2');
    expect(cislaSlovom('dvadsat jeden')).toBe('21');
  });
  it('desatinné čísla', () => {
    expect(normalizuj('päťdesiatdva celá štyri')).toBe('52.4');
    expect(normalizuj('52,4 %')).toBe('52.4 percent');
    expect(normalizuj('počítadlo 1 530')).toBe('pocitadlo 1530');
  });
});

describe('rozbor vety', () => {
  it('celé pálenie jednou vetou', () => {
    const v = rozober('Mária Kováčová páli slivky, 200 litrov kvasu na druhom kotli', K);
    expect(v.pestovatelia?.map((p) => p.id)).toEqual(['c']);
    expect(v.ovocie).toBe('Slivky');
    expect(v.kvasL).toBe(200);
    expect(v.kotol).toBe(2);
  });
  it('slovom a kotol číslom', () => {
    const v = rozober('hrušky dvesto päťdesiat litrov kotol jedna', K);
    expect(v).toMatchObject({ ovocie: 'Hrušky', kvasL: 250, kotol: 1 });
  });
  it('dvaja Nováci: meno rozhodne', () => {
    expect(rozober('Peter Novák jablká', K).pestovatelia?.map((p) => p.id)).toEqual(['b']);
    expect(rozober('Novákovi marhule', K).pestovatelia?.map((p) => p.id).sort()).toEqual(['a', 'b']);
  });
  it('meranie', () => {
    const v = rozober('počítadlo ukazuje 1530,5, liehomer 52,4 a teplota 18 stupňov', K);
    expect(v).toMatchObject({ pocitadloPo: 1530.5, lieh: 52.4, teplota: 18 });
  });
  it('stupne a percentá bez kľúčového slova', () => {
    expect(rozober('má to 52 stupňov pri 16 stupňoch', K)).toMatchObject({ lieh: 52, teplota: 16 });
    expect(rozober('48 percent, 21 °C', K)).toMatchObject({ lieh: 48, teplota: 21 });
  });
  it('úpravy na doklade', () => {
    expect(rozober('zľava 10 percent, drevo áno, bez odpadu', K)).toMatchObject({ zlavaPct: 10, drevo: true, odpad: false });
  });
  it('pálil aj inde', () => {
    expect(rozober('pálil aj inde 3,5 litra alkoholu, kvas 100 litrov, slivky', K)).toMatchObject({ inePaleniceLA: 3.5, kvasL: 100 });
  });
  it('kotol podľa názvu', () => {
    expect(rozober('veľký kotol, zmes 150 l', K)).toMatchObject({ kotol: 2, ovocie: 'Zmes', kvasL: 150 });
  });
  it('nový pestovateľ, ktorý nie je v zozname', () => {
    const v = rozober('Ján Kollár slivky 200 litrov kvasu kotol 2', K);
    expect(v.pestovatelia).toBeUndefined();
    expect(v.menoNove).toEqual({ meno: 'Ján', priezvisko: 'Kollár' });
    expect(v).toMatchObject({ ovocie: 'Slivky', kvasL: 200, kotol: 2 });
    expect(rozober('Slivky 200 litrov', K).menoNove).toBeUndefined();
    expect(rozober('Pán Kollár, hrušky', K).menoNove).toEqual({ meno: '', priezvisko: 'Kollár' });
  });
  it('podobné priezvisko s iným menom nevyberie', () => {
    const K2 = { ...K, pestovatelia: [...K.pestovatelia, { id: 'd', meno: 'Diana', priezvisko: 'Mikulcova', obec: 'Maňa' }] };
    const v = rozober('Lukáš Mikulec  správ nového pestovateľa  na mikulcová  ale Lukáš Mikulec', K2);
    expect(v.pestovatelia).toBeUndefined();
    expect(v.menoNove).toEqual({ meno: 'Lukáš', priezvisko: 'Mikulec' });
    expect(rozober('Lukáš Mikulec slivky', K2).pestovatelia).toBeUndefined();
    expect(rozober('Mikulcová slivky', K2).pestovatelia?.map((p) => p.id)).toEqual(['d']);
    expect(rozober('nový pestovateľ Ján Novák', K).menoNove).toEqual({ meno: 'Ján', priezvisko: 'Novák' });
  });
  it('nič nerozumel', () => {
    expect(rozober('dobrý deň', K)).toEqual({});
  });
});
