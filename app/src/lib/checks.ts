// Kontrola preklepov (bod 5). Hranice sú nastavenia, nie čísla natvrdo.
import { cislo } from './calc';

export interface HraniceKontrol {
  liehMin: number;
  liehMax: number;
  teplotaMin: number;
  teplotaMax: number;
  kvasMax: number; // litre kvasu na jedno pálenie
  destilatMax: number; // litre destilátu z počítadla na jedno pálenie
}

export const PREDVOLENE_HRANICE: HraniceKontrol = {
  liehMin: 30,
  liehMax: 85,
  teplotaMin: 0,
  teplotaMax: 30,
  kvasMax: 1000,
  destilatMax: 200,
};

export interface Upozornenie {
  pole: 'lieh' | 'teplota' | 'pocitadlo' | 'kvas' | 'destilat' | 'limit';
  nadpis: string;
  text: string;
  navrh?: number;
  navrhText?: string;
}

/** Ak je číslo zjavne zle o desatinnú čiarku, navrhne posun do rozsahu. */
export function navrhniPosun(x: number, min: number, max: number): number | undefined {
  for (const f of [10, 100, 0.1, 0.01]) {
    const y = Math.round(x * f * 100) / 100;
    if (y >= min && y <= max) return y;
  }
  return undefined;
}

export function skontrolujMeranie(
  v: { lieh: number; teplota: number; pocitadloPred: number | null; pocitadloPo: number; kvasL?: number },
  h: HraniceKontrol = PREDVOLENE_HRANICE,
): Upozornenie[] {
  const out: Upozornenie[] = [];
  if (Number.isFinite(v.lieh) && (v.lieh < h.liehMin || v.lieh > h.liehMax)) {
    const navrh = navrhniPosun(v.lieh, h.liehMin, h.liehMax);
    out.push({
      pole: 'lieh',
      nadpis: 'Skontrolujte, prosím, liehomer',
      text:
        `Zadali ste ${cislo(v.lieh, v.lieh % 1 === 0 ? 0 : 2)} %. Destilát má zvyčajne ${h.liehMin} až ${h.liehMax} %.` +
        (navrh != null ? ` Nemysleli ste ${cislo(navrh, 1)} %?` : ''),
      navrh,
      navrhText: navrh != null ? `Áno, opraviť na ${cislo(navrh, 1)} %` : undefined,
    });
  }
  if (Number.isFinite(v.teplota) && (v.teplota < h.teplotaMin || v.teplota > h.teplotaMax)) {
    const navrh = navrhniPosun(v.teplota, h.teplotaMin, h.teplotaMax);
    out.push({
      pole: 'teplota',
      nadpis: 'Skontrolujte, prosím, teplotu',
      text: `Zadali ste ${cislo(v.teplota, 1)} °C. Tabuľka prepočtu platí od ${h.teplotaMin} do ${h.teplotaMax} °C.`,
      navrh,
      navrhText: navrh != null ? `Áno, opraviť na ${cislo(navrh, 1)} °C` : undefined,
    });
  }
  if (v.pocitadloPred != null && Number.isFinite(v.pocitadloPo)) {
    if (v.pocitadloPo < v.pocitadloPred) {
      out.push({
        pole: 'pocitadlo',
        nadpis: 'Počítadlo ukazuje menej než naposledy',
        text: `Naposledy bolo ${cislo(v.pocitadloPred, 1)} l, teraz ste zadali ${cislo(v.pocitadloPo, 1)} l. Počítadlo by malo stále pribúdať.`,
      });
    } else if (v.pocitadloPo - v.pocitadloPred > h.destilatMax) {
      out.push({
        pole: 'destilat',
        nadpis: 'Nezvyčajne veľa destilátu',
        text: `Vychádza ${cislo(v.pocitadloPo - v.pocitadloPred, 1)} litrov destilátu z jedného pálenia. Skontrolujte stav počítadla.`,
      });
    }
  }
  if (v.kvasL != null && v.kvasL > h.kvasMax) {
    out.push({
      pole: 'kvas',
      nadpis: 'Nezvyčajne veľa kvasu',
      text: `Zadali ste ${cislo(v.kvasL, 0)} litrov kvasu. Je to správne?`,
    });
  }
  return out;
}
