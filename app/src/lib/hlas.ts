// Hlasové vyplňovanie: rozbor povedanej vety na polia formulára pálenia.
// Beží celé v prehliadači (bez AI služby a bez kľúča), rozpoznávanie reči robí prehliadač.
import { bezDiakritiky } from './adresaOP';

export interface Kotolvolba {
  cislo: number;
  nazov: string;
}

export interface KandidatPestovatel {
  id: string;
  meno: string;
  priezvisko: string;
  obec?: string;
  zakazany?: string;
}

export interface KontextHlasu {
  ovocie: string[];
  kotly: Kotolvolba[];
  pestovatelia: KandidatPestovatel[];
}

export interface VysledokHlasu {
  pestovatelia?: KandidatPestovatel[]; // 1 = jasná zhoda, viac = treba vybrať
  menoNove?: { meno: string; priezvisko: string }; // povedané meno, ktoré nie je v zozname
  ovocie?: string;
  kvasL?: number;
  kotol?: number;
  inePaleniceLA?: number;
  pocitadloPo?: number;
  lieh?: number;
  teplota?: number;
  zlavaPct?: number;
  drevo?: boolean;
  odpad?: boolean;
}

// ---------- čísla slovom ----------
const JEDNOTKY: Record<string, number> = {
  nula: 0, jeden: 1, jedna: 1, jedno: 1, jednu: 1, jednom: 1, dva: 2, dve: 2, dvoch: 2, dvaja: 2, tri: 3, troch: 3, styri: 4, styroch: 4,
  pat: 5, sest: 6, sedem: 7, osem: 8, devat: 9, desat: 10, jedenast: 11, dvanast: 12, trinast: 13, strnast: 14, patnast: 15,
  sestnast: 16, sedemnast: 17, osemnast: 18, devatnast: 19, dvadsat: 20, tridsat: 30, styridsat: 40, patdesiat: 50,
  sestdesiat: 60, sedemdesiat: 70, osemdesiat: 80, devatdesiat: 90, sto: 100, dvesto: 200, tristo: 300, styristo: 400,
  patsto: 500, seststo: 600, sedemsto: 700, osemsto: 800, devatsto: 900, tisic: 1000, tisice: 1000,
};
const CASTI = Object.keys(JEDNOTKY).sort((a, b) => b.length - a.length);

/** Rozloží slovo ako "dvestopatdesiat" na [200, 50]; null, ak to nie je číslo. */
function slovoNaCasti(w: string): number[] | null {
  if (!w) return null;
  if (w in JEDNOTKY) return [JEDNOTKY[w]];
  for (const c of CASTI) {
    if (c.length > 2 && w.startsWith(c)) {
      const zvysok = slovoNaCasti(w.slice(c.length));
      if (zvysok) return [JEDNOTKY[c], ...zvysok];
    }
  }
  return null;
}

/** Rád čísla na skladanie: 1000, 100, 10, 1. */
const rad = (n: number) => (n >= 1000 ? 4 : n >= 100 ? 3 : n >= 20 ? 2 : n >= 10 ? 1.5 : 1);

/** Prevedie čísla napísané slovom na číslice: "dvesto pat desiat" -> "250". */
export function cislaSlovom(text: string): string {
  const slova = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let total = 0;
  let cur = 0;
  let posledny = 99; // rád posledného sčítaného čísla
  let mame = false;
  const zapis = () => {
    if (mame) out.push(String(total + cur));
    total = 0;
    cur = 0;
    posledny = 99;
    mame = false;
  };
  for (const w of slova) {
    const casti = slovoNaCasti(w);
    if (!casti) {
      zapis();
      out.push(w);
      continue;
    }
    for (const n of casti) {
      if (n === 1000) {
        total += (cur || 1) * 1000;
        cur = 0;
        posledny = 4;
        mame = true;
        continue;
      }
      const r = rad(n);
      // "dva tri" sú dve čísla, "dvesto pat" je jedno
      if (mame && r >= posledny && !(posledny === 4)) zapis();
      if (mame && posledny === 4 && r === 4) zapis();
      cur += n;
      posledny = r === 1.5 ? 1 : r;
      mame = true;
    }
  }
  zapis();
  return out.join(' ');
}

/** Upraví text: malé písmená, bez diakritiky, čísla ako číslice s desatinnou bodkou. */
export function normalizuj(text: string): string {
  let t = bezDiakritiky(text)
    .replace(/(\d)\s*%/g, '$1 percent ')
    .replace(/°\s*c?/g, ' stupnov ')
    .replace(/(\d)[.,](\d)/g, '$1#$2') // desatinné čísla si podržíme
    .replace(/(\d) (\d{3})(?!\d)/g, '$1$2') // "1 530" -> "1530"
    .replace(/[.,;:!?()]/g, ' ')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2');
  t = cislaSlovom(t);
  // "52 cela 5", "52 ciarka 5"
  t = t.replace(/(\d+) (?:cela|celych|cele|ciarka|koma|bodka) (\d+)/g, '$1#$2');
  t = t.replace(/(\d+) a pol\b/g, (_m, a) => `${a}#5`);
  return t.replace(/#/g, '.').replace(/\s+/g, ' ').trim();
}

// ---------- rozbor ----------
interface Tok {
  w: string;
  n?: number;
  pouzite?: boolean;
}

const RADOVE: [RegExp, number][] = [
  [/^prv/, 1],
  [/^druh/, 2],
  [/^tret/, 3],
  [/^stvrt/, 4],
  [/^piat/, 5],
  [/^siest/, 6],
];

const kmen = (s: string) => {
  const b = bezDiakritiky(s).replace(/[^a-z0-9]/g, '');
  return b.length <= 4 ? b : b.slice(0, Math.max(4, Math.min(5, b.length - 2)));
};

const NEGACIA = /^(bez|nie|nechce|nebude|nepotrebuje|ziadne|ziadny|nechcem)$/;

export function rozober(text: string, k: KontextHlasu): VysledokHlasu {
  const norm = normalizuj(text);
  const toks: Tok[] = norm.split(' ').filter(Boolean).map((w) => (/^\d+(\.\d+)?$/.test(w) ? { w, n: Number(w) } : { w }));
  const v: VysledokHlasu = {};
  const je = (i: number, re: RegExp) => i >= 0 && i < toks.length && re.test(toks[i].w);

  /** Prvé voľné číslo za kľúčovým slovom (do 4 slov), inak tesne pred ním. */
  const cisloPri = (i: number, dopredu = 4, dozadu = 3): number | undefined => {
    for (let j = i + 1; j <= i + dopredu && j < toks.length; j++) {
      if (toks[j].n != null && !toks[j].pouzite) {
        toks[j].pouzite = true;
        return toks[j].n;
      }
      if (KLUCOVE.test(toks[j].w)) break;
    }
    for (let j = i - 1; j >= i - dozadu && j >= 0; j--) {
      if (toks[j].n != null && !toks[j].pouzite) {
        toks[j].pouzite = true;
        return toks[j].n;
      }
      if (KLUCOVE.test(toks[j].w)) break;
    }
    return undefined;
  };

  const kde = (re: RegExp) => toks.findIndex((t) => re.test(t.w));
  const vsetky = (re: RegExp) => toks.map((t, i) => (re.test(t.w) ? i : -1)).filter((i) => i >= 0);

  // Najprv polia s jednoznačným kľúčovým slovom.
  for (const i of vsetky(/^pocitad/)) v.pocitadloPo ??= cisloPri(i, 6);
  for (const i of vsetky(/^(inde|inej|inu|ine|inych|ina)$/)) {
    // "palil aj inde 5 litrov alkoholu", "v inej palenici 3"
    const n = cisloPri(i, 5, 2);
    if (n != null) v.inePaleniceLA ??= n;
  }
  for (const i of vsetky(/^teplot/)) v.teplota ??= cisloPri(i);
  for (const i of vsetky(/^(liehomer|lieh|liehu|alkohol|alkoholu|grad|gradov|gradu)/)) v.lieh ??= cisloPri(i);
  for (const i of vsetky(/^zlav/)) v.zlavaPct ??= cisloPri(i);

  // percentá a stupne bez kľúčového slova
  for (const i of vsetky(/^(percent|percenta|percento|percentny|percentna)$/)) {
    const prev = toks[i - 1];
    if (prev?.n != null && !prev.pouzite) {
      const zlava = je(i + 1, /^zlav/) || je(i - 2, /^zlav/);
      prev.pouzite = true;
      if (zlava) v.zlavaPct ??= prev.n;
      else v.lieh ??= prev.n;
    }
  }
  for (const i of vsetky(/^(stupn|stupen|stupne|stupnov|stupna|celzia)/)) {
    const prev = toks[i - 1];
    if (prev?.n != null && !prev.pouzite) {
      prev.pouzite = true;
      // "52 stupnov" je lieh, "18 stupnov" je teplota destilátu
      if (prev.n > 30) v.lieh ??= prev.n;
      else v.teplota ??= prev.n;
    }
  }
  // kotol: "kotol 2", "na druhom kotli", "dvojka", názov kotla
  for (const i of vsetky(/^kot(ol|li|la|lom|le)$/)) {
    if (v.kotol != null) break;
    const pred = toks[i - 1];
    const r = pred && RADOVE.find(([re]) => re.test(pred.w));
    if (r) {
      v.kotol = r[1];
      continue;
    }
    // len číslo, ktoré je naozaj kotol (nie "kotol, 150 l")
    const platne = (n: number) => k.kotly.some((x) => x.cislo === n);
    const j = [i + 1, i - 1].find((j) => toks[j]?.n != null && !toks[j].pouzite && platne(toks[j].n!) && !je(j + 1, /^(l|litr|liter|litre|litrov|litra|percent)/));
    if (j != null) {
      toks[j].pouzite = true;
      v.kotol = toks[j].n;
    }
  }
  if (v.kotol == null) {
    const nt = bezDiakritiky(norm);
    const zhoda = k.kotly.find((x) => x.nazov && !/^kotol \d+$/i.test(x.nazov) && nt.includes(bezDiakritiky(x.nazov)));
    if (zhoda) v.kotol = zhoda.cislo;
  }

  // kvas: "200 litrov kvasu", "kvasu 200", "kvas 200 litrov"
  for (const i of vsetky(/^kvas/)) v.kvasL ??= cisloPri(i, 3, 3);

  // zvyšné "N litrov" bez kľúčového slova = kvas
  for (const i of vsetky(/^(litr|liter|litre|litrov|litra|l)$/)) {
    const prev = toks[i - 1];
    if (prev?.n != null && !prev.pouzite && v.kvasL == null) {
      prev.pouzite = true;
      v.kvasL = prev.n;
    }
  }

  // drevo a odpad (áno, ak nie je zápor)
  const anoNie = (re: RegExp): boolean | undefined => {
    const i = kde(re);
    if (i < 0) return undefined;
    if (je(i - 1, NEGACIA) || je(i - 2, NEGACIA) || je(i + 1, /^nie$/)) return false;
    return true;
  };
  v.drevo = anoNie(/^dre(vo|va|vom|ve)$/);
  v.odpad = anoNie(/^odpad/);
  if (v.drevo === undefined) delete v.drevo;
  if (v.odpad === undefined) delete v.odpad;

  // ovocie
  const slova = toks.map((t) => t.w);
  for (const o of k.ovocie) {
    const km = kmen(o);
    if (km.length >= 3 && slova.some((w) => w.startsWith(km))) {
      v.ovocie = o;
      break;
    }
  }

  // pestovateľ podľa priezviska (aj v inom páde: "Novákovi", "od Nováka")
  const povedane = povedaneMeno(text, k);
  const novyPovel = /\bnov\w* pestovatel/.test(norm);
  const kandidati = novyPovel
    ? []
    : k.pestovatelia
        .map((p) => {
          if (!slova.some((w) => zhodaMena(w, p.priezvisko))) return null;
          const menoSedi = slova.some((w) => zhodaMena(w, p.meno));
          // povedal iné krstné meno ("Lukáš Mikulec" nie je "Diana Mikulcová")
          if (povedane?.meno && !menoSedi) return null;
          let skore = 2;
          if (menoSedi) skore += 2;
          if (p.obec && slova.join(' ').includes(bezDiakritiky(p.obec))) skore += 1;
          return { p, skore };
        })
        .filter((x): x is { p: KandidatPestovatel; skore: number } => x != null)
        .sort((a, b) => b.skore - a.skore);
  if (kandidati.length) {
    const naj = kandidati[0].skore;
    const top = kandidati.filter((x) => x.skore === naj);
    v.pestovatelia = (top.length === 1 ? top : kandidati).slice(0, 6).map((x) => x.p);
  } else if (povedane) {
    v.menoNove = povedane;
  }

  return v;
}

const OSLOVENIA = /^(pan|pani|pestovatel|pestovatelka|pestovatela|pre|od|to|je|tu|sa|pali|bude|palit|palime|sprav|spravte|prav|pridaj|pridajte|zaloz|zalozte|novy|noveho|nova|novu|ale|nie|na)$/;

/** Je povedané slovo toto meno (aj v inom páde)? "Nováka" = Novák, "Mikulca" = Mikulec, ale "Mikulec" nie je Mikulcová. */
export function zhodaMena(slovo: string, meno: string): boolean {
  const w = bezDiakritiky(slovo);
  const m = bezDiakritiky(meno).replace(/[^a-z]/g, '');
  if (m.length < 3) return false;
  if (w === m) return true;
  const zaklad = m.slice(0, Math.max(3, m.length - 2));
  return w.startsWith(zaklad) && w.length <= m.length + 4 && w.length >= m.length - 2;
}

/** Meno z vety (slová s veľkým písmenom), keď sa nenašlo v zozname: "Ján Kollár páli slivky". */
export function povedaneMeno(text: string, k: KontextHlasu): { meno: string; priezvisko: string } | undefined {
  const slova = text.split(/[\s,.;:!?]+/).filter(Boolean);
  const ovocie = k.ovocie.map(kmen).filter((x) => x.length >= 3);
  const vhodne = (w: string) => {
    const b = bezDiakritiky(w);
    if (!/^\p{Lu}\p{Ll}+(-\p{Lu}\p{Ll}+)?$/u.test(w)) return false;
    if (KLUCOVE.test(b) || OSLOVENIA.test(b) || slovoNaCasti(b) || RADOVE.some(([re]) => re.test(b))) return false;
    if (ovocie.some((o) => b.startsWith(o))) return false;
    if (/^(litr|liter|percent|stupn|celzia|zlav|kvas|ano|nie|bez|aj|na|v|a)/.test(b)) return false;
    return true;
  };
  for (let i = 0; i < slova.length; i++) {
    if (!vhodne(slova[i])) continue;
    const run = [slova[i]];
    while (run.length < 3 && i + run.length < slova.length && vhodne(slova[i + run.length])) run.push(slova[i + run.length]);
    if (run.length === 1) return { meno: '', priezvisko: run[0] };
    return { meno: run.slice(0, -1).join(' '), priezvisko: run[run.length - 1] };
  }
  return undefined;
}

const KLUCOVE = /^(pocitad|teplot|liehomer|lieh|kvas|kot(ol|li|la)|zlav|drev|odpad|inde)/;

export function jePrazdny(v: VysledokHlasu) {
  return Object.keys(v).length === 0;
}
