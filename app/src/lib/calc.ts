// Výpočty Marlo-Soft. Čisté funkcie bez UI a databázy, pokryté testami (calc.test.ts).
import korekciaTab from '../data/korekcia.json';

const TAB = korekciaTab as (number | null)[][];

/** Zaokrúhli na n desatinných miest (obchodné zaokrúhlenie). */
export function zaokruhli(x: number, n = 2): number {
  const f = 10 ** n;
  return Math.round((x + Number.EPSILON) * f) / f;
}

/**
 * Prepočet nameranej liehovitosti na 20 °C podľa tabuľky zo starého programu
 * (riadky 0,0 až 100,0 % po 0,1; stĺpce 0 až 30 °C po 0,5).
 * Vráti null, ak sú hodnoty mimo tabuľky.
 */
export function prepocetNa20(nameranePct: number, teplota: number): number | null {
  if (!Number.isFinite(nameranePct) || !Number.isFinite(teplota)) return null;
  const r = Math.round(nameranePct * 10);
  const s = Math.round(teplota * 2);
  if (r < 0 || r > 1000 || s < 0 || s > 60) return null;
  const v = TAB[r]?.[s];
  return v == null ? null : v;
}

/** Litre absolútneho alkoholu = litre × objemové % / 100. */
export function litreAlkoholu(litre: number, pct20: number): number {
  return zaokruhli((litre * pct20) / 100, 2);
}

/** Litre destilátu z počítadla. */
export function litreZPocitadla(predtym: number, teraz: number): number {
  return zaokruhli(teraz - predtym, 1);
}

export const LIMIT_ZNIZENA_SADZBA = 43;

/**
 * Rozdelenie l a. na zníženú a plnú sadzbu.
 * uzVyrobene = koľko l a. už domácnosť v tomto výrobnom období vyrobila (aj v iných páleniciach).
 */
export function rozdelLimit(la: number, uzVyrobene: number, limit = LIMIT_ZNIZENA_SADZBA) {
  const zostava = Math.max(0, zaokruhli(limit - uzVyrobene, 2));
  const znizena = zaokruhli(Math.min(la, zostava), 2);
  const plna = zaokruhli(la - znizena, 2);
  return { znizena, plna, zostavaPo: zaokruhli(Math.max(0, zostava - znizena), 2) };
}

export interface Sadzby {
  platnostOd: string; // YYYY-MM-DD
  znizenaZaHl: number; // € za hl a.
  plnaZaHl: number; // € za hl a.
}

export interface Cennik {
  cenaPaleniaZaLA: number; // € za l a., vrátane DPH
  dphPct: number;
  cenaDreva: number; // € za pálenie, vrátane DPH
  cenaOdpad: number; // € za pálenie, vrátane DPH
}

export interface VstupCeny {
  la: number;
  znizena: number; // l a. so zníženou sadzbou
  plna: number; // l a. s plnou sadzbou
  sadzby: Sadzby;
  cennik: Cennik;
  zlavaPct?: number; // zľava zo služby pálenia
  drevo?: boolean;
  odpad?: boolean;
}

export interface Rozpis {
  danZnizena: number;
  danPlna: number;
  danSpolu: number;
  sluzba: number; // pálenie pred zľavou
  zlava: number;
  drevo: number;
  odpad: number;
  sluzbySDph: number; // pálenie po zľave + drevo + odpad
  dph: number; // DPH obsiahnutá v službách
  sluzbyBezDph: number;
  spolu: number; // na úhradu
}

/**
 * Cena: služby sú zadané s DPH (tak ich pálenice uvádzajú zákazníkom), DPH sa z nich vypočíta.
 * Spotrebná daň sa pripočíta bez DPH. Základ DPH má potvrdiť účtovníčka.
 */
export function vypocitajCenu(v: VstupCeny): Rozpis {
  const danZnizena = zaokruhli((v.znizena * v.sadzby.znizenaZaHl) / 100);
  const danPlna = zaokruhli((v.plna * v.sadzby.plnaZaHl) / 100);
  const sluzba = zaokruhli(v.la * v.cennik.cenaPaleniaZaLA);
  const zlava = zaokruhli((sluzba * (v.zlavaPct ?? 0)) / 100);
  const drevo = v.drevo ? v.cennik.cenaDreva : 0;
  const odpad = v.odpad ? v.cennik.cenaOdpad : 0;
  const sluzbySDph = zaokruhli(sluzba - zlava + drevo + odpad);
  const dph = zaokruhli((sluzbySDph * v.cennik.dphPct) / (100 + v.cennik.dphPct));
  const danSpolu = zaokruhli(danZnizena + danPlna);
  return {
    danZnizena,
    danPlna,
    danSpolu,
    sluzba,
    zlava,
    drevo,
    odpad,
    sluzbySDph,
    dph,
    sluzbyBezDph: zaokruhli(sluzbySDph - dph),
    spolu: zaokruhli(sluzbySDph + danSpolu),
  };
}

/** Výrobné obdobie pestovateľského pálenia: 1. júl až 30. jún. */
export function vyrobneObdobie(datum: string | Date) {
  const d = typeof datum === 'string' ? new Date(datum + (datum.length === 10 ? 'T12:00:00' : '')) : datum;
  const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
  return { kod: `${y}/${String(y + 1).slice(2)}`, od: `${y}-07-01`, do: `${y + 1}-06-30` };
}

/** Sadzby platné k dátumu (najnovšie s platnosťou od <= dátum). */
export function sadzbyKDatumu(zoznam: Sadzby[], datum: string): Sadzby | null {
  const vhodne = zoznam.filter((s) => s.platnostOd <= datum).sort((a, b) => b.platnostOd.localeCompare(a.platnostOd));
  return vhodne[0] ?? null;
}

/** Formátovanie po slovensky. */
export function cislo(x: number | null | undefined, des = 2): string {
  if (x == null || !Number.isFinite(x)) return '–';
  return x.toLocaleString('sk-SK', { minimumFractionDigits: des, maximumFractionDigits: des });
}
export function eur(x: number | null | undefined): string {
  return cislo(x, 2) + ' €';
}
/** Prečíta číslo zadané s čiarkou alebo bodkou a medzerami. */
export function citajCislo(s: string): number {
  const t = s.replace(/\s/g, '').replace(',', '.');
  if (t === '' || t === '.' ) return NaN;
  return Number(t);
}

/**
 * Riedenie destilátu vodou: koľko vody pridať, aby z `litre` pri `pctZ` % (pri 20 °C) bolo `pctNa` %.
 * Počíta sa zo zachovania alkoholu (l a.), bez objemovej kontrakcie. Skutočný objem po zmiešaní
 * je o niečo menší a výsledná sila mierne vyššia, preto sa vodu oplatí dolievať postupne a premerať.
 */
export function riedenie(litre: number, pctZ: number, pctNa: number) {
  if (!(litre > 0) || !(pctZ > 0) || !(pctNa > 0) || pctNa >= pctZ) return null;
  const spolu = (litre * pctZ) / pctNa;
  return { voda: zaokruhli(spolu - litre, 2), spolu: zaokruhli(spolu, 2), la: litreAlkoholu(litre, pctZ) };
}
