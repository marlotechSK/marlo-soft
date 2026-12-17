// Lokálna databáza v zariadení (IndexedDB cez Dexie). Všetko sa zapisuje najprv sem,
// zmena sa zároveň zaradí do fronty na odoslanie na server (outbox).
import Dexie, { type Table } from 'dexie';
import type { Cennik, Rozpis, Sadzby } from './calc';
import type { HraniceKontrol } from './checks';

export interface Zaznam {
  id: string;
  upd: string; // čas poslednej zmeny (ISO)
  del?: 0 | 1;
}

export interface Domacnost extends Zaznam {
  adresa: string; // ulica a číslo, obec
  poznamka?: string;
}

export interface Pestovatel extends Zaznam {
  titul?: string;
  meno: string;
  priezvisko: string;
  ulica: string;
  cisloDomu: string;
  obec: string;
  psc: string;
  okres?: string;
  kraj?: string;
  datumNarodenia?: string;
  cisloOP?: string;
  rodneCislo?: string; // 123456/7890
  telefon?: string;
  email?: string;
  poznamka?: string;
  smsSuhlas?: boolean;
  zakazany?: string; // dôvod, ak je na čiernej listine
  domacnostId: string;
}

export interface Palenie extends Zaznam {
  cislo: string; // číslo dokladu, napr. K1-2026-0001
  kotol: number;
  datum: string; // YYYY-MM-DD
  cas: string; // HH:MM
  obdobie: string; // 2026/27
  pestovatelId: string;
  domacnostId: string;
  menoPestovatela: string;
  ovocie: string;
  kvasL: number;
  pocitadloPred: number | null;
  pocitadloPo: number;
  litre: number;
  liehNamerany: number;
  teplota: number;
  lieh20: number;
  la: number;
  uzVyrobeneLA: number; // pred týmto pálením (aj iné pálenice)
  inePaleniceLA: number;
  znizena: number;
  plna: number;
  sadzby: Sadzby;
  cennik: Cennik;
  zlavaPct: number;
  drevo: boolean;
  odpad: boolean;
  rozpis: Rozpis;
  stav: 'uzavrete' | 'stornovane';
  stornoDovod?: string;
  zakazkaId?: string;
  kvasId?: string;
  potvrdeneUpozornenia?: string[];
  zariadenie: string;
  obsluha: string;
}

export interface KvasZakazky {
  id: string;
  ovocie: string;
  litre: number;
  nadoba?: string; // napr. 2 sudy 120 l
  palenieId?: string; // keď je vypálený
}

export type StavZakazky = 'caka' | 'hotova' | 'odovzdana' | 'zrusena';

/** Zákazka: prijatý kvas od pestovateľa, ktorý čaká na pálenie a potom na odovzdanie. */
export interface Zakazka extends Zaznam {
  cislo: string; // Z-2026-0001
  datumPrijatia: string;
  pestovatelId: string;
  menoPestovatela: string;
  kvasy: KvasZakazky[];
  kotol?: number;
  planDatum?: string;
  stav: StavZakazky;
  datumOdovzdania?: string;
  terminId?: string;
  poznamka?: string;
  obsluha: string;
}

export type SposobPlatby = 'hotovost' | 'karta' | 'prevod';

/** Pohyb v pokladni: platba za zákazku/pálenie alebo iný príjem či výdaj. */
export interface Platba extends Zaznam {
  datum: string;
  cas: string;
  suma: number; // kladná = príjem, záporná = výdaj
  sposob: SposobPlatby;
  zakazkaId?: string;
  palenieId?: string;
  popis: string;
  obsluha: string;
  zariadenie: string;
}

export interface Termin extends Zaznam {
  datum: string;
  cas: string;
  kotol: number;
  pestovatelId?: string;
  meno: string;
  telefon?: string;
  ovocie?: string;
  kvasL?: number;
  obec?: string;
  poznamka?: string;
  zdroj: 'telefon' | 'web';
  stav: 'caka' | 'hotovo' | 'zrusene';
  palenieId?: string;
  smsPripomienka?: 'naplanovana' | 'poslana' | 'chyba' | 'vypnuta';
  smsHotovo?: 'naplanovana' | 'poslana' | 'chyba' | 'vypnuta';
}

export interface Hlasenie extends Zaznam {
  // id = YYYY-MM
  uzavrete: boolean;
  datumUzavretia?: string;
  pripravene?: string;
}

export interface Nastavenie extends Zaznam {
  hodnota: unknown;
}

export interface Historia extends Zaznam {
  cas: string;
  tabulka: string;
  zaznamId: string;
  akcia: string;
  popis: string;
  kto: string;
}

export interface Outbox {
  seq?: number;
  tbl: string;
  id: string;
  data: Zaznam;
}

export interface Meta {
  k: string;
  v: unknown;
}

export interface Zaloha {
  id: string;
  cas: string;
  typ: 'automatická' | 'ručná' | 'pred obnovou';
  velkost: number;
  data: string;
}

export const SYNC_TABULKY = ['domacnosti', 'pestovatelia', 'palenia', 'terminy', 'hlasenia', 'nastavenia', 'historia', 'zakazky', 'platby'] as const;
export type SyncTabulka = (typeof SYNC_TABULKY)[number];

class MarloDB extends Dexie {
  domacnosti!: Table<Domacnost, string>;
  pestovatelia!: Table<Pestovatel, string>;
  palenia!: Table<Palenie, string>;
  terminy!: Table<Termin, string>;
  hlasenia!: Table<Hlasenie, string>;
  nastavenia!: Table<Nastavenie, string>;
  historia!: Table<Historia, string>;
  zakazky!: Table<Zakazka, string>;
  platby!: Table<Platba, string>;
  outbox!: Table<Outbox, number>;
  meta!: Table<Meta, string>;
  zalohy!: Table<Zaloha, string>;

  constructor() {
    super('marlo-soft');
    this.version(1).stores({
      domacnosti: 'id, adresa, upd',
      pestovatelia: 'id, priezvisko, domacnostId, cisloOP, upd',
      palenia: 'id, cislo, datum, kotol, pestovatelId, domacnostId, obdobie, [domacnostId+obdobie], upd',
      terminy: 'id, datum, [datum+cas], upd',
      hlasenia: 'id, upd',
      nastavenia: 'id, upd',
      historia: 'id, cas, zaznamId',
      outbox: '++seq, tbl',
      meta: 'k',
      zalohy: 'id, cas',
    });
    this.version(2).stores({
      zakazky: 'id, cislo, stav, pestovatelId, datumPrijatia, upd',
      platby: 'id, datum, zakazkaId, palenieId, upd',
      palenia: 'id, cislo, datum, kotol, pestovatelId, domacnostId, obdobie, [domacnostId+obdobie], zakazkaId, upd',
    });
  }
}

export const db = new MarloDB();

export const uuid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);

export const teraz = () => new Date().toISOString();
export const dnes = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const casTeraz = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export async function getMeta<T>(k: string, def: T): Promise<T> {
  const m = await db.meta.get(k);
  return m ? (m.v as T) : def;
}
export async function setMeta(k: string, v: unknown) {
  await db.meta.put({ k, v });
}

export async function idZariadenia(): Promise<string> {
  let id = await getMeta<string | null>('zariadenie', null);
  if (!id) {
    id = 'Z-' + uuid().slice(0, 8).toUpperCase();
    await setMeta('zariadenie', id);
  }
  return id;
}

export async function prihlaseny(): Promise<string> {
  return getMeta<string>('pouzivatel', 'obsluha');
}

/** Ukážkové údaje (a všetko, čo sa na ne odvoláva) zostávajú iba v tomto zariadení. */
export function jeUkazka(z: unknown): boolean {
  if (!z || typeof z !== 'object') return false;
  const r = z as Record<string, unknown>;
  return ['id', 'pestovatelId', 'palenieId', 'zakazkaId', 'terminId', 'domacnostId', 'zaznamId'].some(
    (k) => typeof r[k] === 'string' && (r[k] as string).startsWith('ukazka-'),
  );
}

/** Uloží záznam lokálne, zaradí ho do fronty na synchronizáciu a voliteľne zapíše do histórie. */
export async function uloz<T extends Zaznam>(tbl: SyncTabulka, zaznam: T, historia?: { akcia: string; popis: string }) {
  const rec = { ...zaznam, upd: teraz() } as T;
  const kto = await prihlaseny();
  const tabulky = [db.table(tbl), db.outbox, db.historia];
  await db.transaction('rw', tabulky, async () => {
    await db.table(tbl).put(rec);
    const ukazka = jeUkazka(rec);
    if (!ukazka) await db.outbox.add({ tbl, id: rec.id, data: rec });
    if (historia) {
      const h: Historia = {
        id: uuid(),
        upd: teraz(),
        cas: teraz(),
        tabulka: tbl,
        zaznamId: rec.id,
        akcia: historia.akcia,
        popis: historia.popis,
        kto,
      };
      await db.historia.put(h);
      if (!ukazka) await db.outbox.add({ tbl: 'historia', id: h.id, data: h });
    }
  });
  window.dispatchEvent(new Event('marlo-zmena'));
  return rec;
}

// ---------- Nastavenia ----------

export interface Firma {
  nazov: string;
  prevadzka: string;
  adresa: string;
  ico: string;
  dic: string;
  icDph: string;
  cisloPovolenia: string;
  telefon: string;
  email: string;
  web: string;
}

export interface Podpora {
  telefon: string;
  hodiny: string;
}

export interface Kotol {
  cislo: number;
  nazov: string;
  objemL?: number;
  aktivny: boolean;
  poznamka?: string;
}

export interface NastaveniaApp {
  firma: Firma;
  cennik: Cennik;
  sadzby: Sadzby[];
  kotly: number[]; // čísla kotlov v prevádzke (vyberajú sa pri pálení)
  kotlyDetail: Kotol[];
  hranice: HraniceKontrol;
  podpora: Podpora;
  ovocie: string[];
  terminy: { od: string; do: string; dlzkaMin: number };
  rezervacia: { zapnuta: boolean; dniDopredu: number; zatvoreneDni: number[]; text: string };
  sms: { pripomienka: string; hotovo: string };
}

export const PREDVOLENE: NastaveniaApp = {
  firma: {
    nazov: 'Pálenica Vzorová s.r.o.',
    prevadzka: 'Pálenica Vzorová',
    adresa: 'Hlavná 1, 951 31 Močenok',
    ico: '',
    dic: '',
    icDph: '',
    cisloPovolenia: '',
    telefon: '',
    email: '',
    web: '',
  },
  cennik: { cenaPaleniaZaLA: 5, dphPct: 23, cenaDreva: 0, cenaOdpad: 0 },
  sadzby: [{ platnostOd: '2026-01-01', znizenaZaHl: 745.2, plnaZaHl: 1490.4 }],
  kotly: [1, 2],
  kotlyDetail: [],
  hranice: { liehMin: 30, liehMax: 85, teplotaMin: 0, teplotaMax: 30, kvasMax: 1000, destilatMax: 200 },
  podpora: { telefon: '', hodiny: 'Pondelok až piatok 8:00 až 16:00' },
  ovocie: ['Slivky', 'Hrušky', 'Jablká', 'Marhule', 'Čerešne', 'Broskyne', 'Zmes'],
  terminy: { od: '07:00', do: '19:00', dlzkaMin: 150 },
  rezervacia: { zapnuta: false, dniDopredu: 30, zatvoreneDni: [0], text: '' },
  sms: {
    pripomienka: 'Dobrý deň, pripomíname termín pálenia {den} o {cas} v pálenici {palenica}. Ak nemôžete prísť, zavolajte {telefon}.',
    hotovo: 'Dobrý deň, váš destilát je hotový a môžete si ho vyzdvihnúť v pálenici {palenica}. {telefon}',
  },
};

export async function nacitajNastavenia(): Promise<NastaveniaApp> {
  const all = await db.nastavenia.toArray();
  const out: Record<string, unknown> = { ...PREDVOLENE };
  for (const n of all) if (!n.del) out[n.id] = n.hodnota;
  return out as unknown as NastaveniaApp;
}

/** Všetky kotly aj s názvami (aj staršie nastavenia, kde boli len čísla). */
export function zoznamKotlov(n: NastaveniaApp): Kotol[] {
  const det = [...(n.kotlyDetail ?? [])];
  for (const c of n.kotly) if (!det.some((k) => k.cislo === c)) det.push({ cislo: c, nazov: `Kotol ${c}`, aktivny: true });
  return det.sort((a, b) => a.cislo - b.cislo);
}

export function nazovKotla(n: NastaveniaApp, cislo: number) {
  return zoznamKotlov(n).find((k) => k.cislo === cislo)?.nazov || `Kotol ${cislo}`;
}

export async function ulozKotly(kotly: Kotol[]) {
  await ulozNastavenie('kotlyDetail', kotly);
  const aktivne = kotly.filter((k) => k.aktivny).map((k) => k.cislo);
  await ulozNastavenie('kotly', aktivne.length ? aktivne : [kotly[0]?.cislo ?? 1]);
}

export async function ulozNastavenie<K extends keyof NastaveniaApp>(k: K, hodnota: NastaveniaApp[K]) {
  await uloz('nastavenia', { id: k, hodnota, upd: teraz() } as Nastavenie, {
    akcia: 'zmena nastavení',
    popis: `Zmenené nastavenie: ${k}`,
  });
}

// ---------- Pomocné dotazy ----------

/** Koľko l a. už domácnosť vyrobila v danom období (bez stornovaných). */
export async function vyrobeneDomacnost(domacnostId: string, obdobie: string, okremId?: string): Promise<number> {
  const p = await db.palenia.where('[domacnostId+obdobie]').equals([domacnostId, obdobie]).toArray();
  return p.filter((x) => !x.del && x.stav !== 'stornovane' && x.id !== okremId).reduce((s, x) => s + x.la, 0);
}

/** Posledný stav počítadla na kotle. */
export async function poslednePocitadlo(kotol: number): Promise<number | null> {
  const p = await db.palenia.where('kotol').equals(kotol).toArray();
  const platne = p.filter((x) => !x.del).sort((a, b) => (a.datum + a.cas + a.upd).localeCompare(b.datum + b.cas + b.upd));
  const last = platne[platne.length - 1];
  return last ? last.pocitadloPo : await getMeta<number | null>('pocitadlo-start-' + kotol, null);
}

/** Ďalšie číslo dokladu pre kotol a rok. Predpona kotla zabráni zhode čísel z dvoch zariadení bez internetu. */
export async function dalsieCisloDokladu(kotol: number, rok: number): Promise<string> {
  const pref = `K${kotol}-${rok}-`;
  const p = await db.palenia.where('cislo').startsWith(pref).toArray();
  const max = p.reduce((m, x) => Math.max(m, Number(x.cislo.slice(pref.length)) || 0), 0);
  return pref + String(max + 1).padStart(4, '0');
}
