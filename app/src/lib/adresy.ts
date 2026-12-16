// Adresy zo štátneho Registra adries (otvorené dáta MV SR), pripravené po obciach v priečinku adresy/.
// Načítavajú sa až keď treba a potom ostanú v zariadení (aj offline).

/** Ulica -> PSČ -> čísla domov ("súpisné/orientačné" alebo len súpisné). Prázdna ulica = obec bez ulíc. */
export type AdresyObce = Record<string, Record<string, string[]>>;

type Index = Record<string, [number, string[]][]>;
const POCET_BALIKOV = 50;

let index: Promise<Index> | null = null;
const baliky = new Map<number, Promise<Record<string, AdresyObce>>>();

const cesta = (p: string) => new URL('adresy/' + p, location.href.split('#')[0]).href;
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

async function nacitajIndex() {
  if (!index) {
    index = fetch(cesta('index.json')).then((r) => {
      if (!r.ok) throw new Error('adresy');
      return r.json() as Promise<Index>;
    });
    index.catch(() => (index = null));
  }
  const ix = await index;
  const out = new Map<string, [number, string[]][]>();
  for (const [k, v] of Object.entries(ix)) out.set(norm(k), v);
  return out;
}

let normIndex: Promise<Map<string, [number, string[]][]>> | null = null;

/** Nájde obec v registri; pri rovnakých názvoch rozhodne PSČ. */
export async function najdiObec(nazov: string, psc?: string): Promise<number | null> {
  if (!nazov.trim()) return null;
  normIndex ??= nacitajIndex();
  let ix: Map<string, [number, string[]][]>;
  try {
    ix = await normIndex;
  } catch {
    normIndex = null;
    return null;
  }
  const kandidati = ix.get(norm(nazov));
  if (!kandidati?.length) return null;
  if (kandidati.length === 1) return kandidati[0][0];
  const p = (psc ?? '').replace(/\s/g, '');
  return (kandidati.find((k) => k[1].includes(p)) ?? kandidati[0])[0];
}

export async function adresyObce(id: number): Promise<AdresyObce | null> {
  const b = id % POCET_BALIKOV;
  if (!baliky.has(b)) {
    const pr = fetch(cesta(`c${b}.json`)).then((r) => {
      if (!r.ok) throw new Error('adresy');
      return r.json();
    });
    baliky.set(b, pr);
    pr.catch(() => baliky.delete(b));
  }
  try {
    return (await baliky.get(b)!)[id] ?? null;
  } catch {
    return null;
  }
}

/** Formát PSČ ako v zozname obcí: 951 31. */
export const formatPsc = (p: string) => (p.length === 5 ? `${p.slice(0, 3)} ${p.slice(3)}` : p);

/** Čísla domov na ulici (zoradené) aj s PSČ. */
export function cislaNaUlici(a: AdresyObce, ulica: string): { cislo: string; psc: string }[] {
  const u = a[ulica];
  if (!u) return [];
  return Object.entries(u).flatMap(([psc, c]) => c.map((cislo) => ({ cislo, psc })));
}

/** Nájde PSČ pre zadané číslo (aj keď je zadané len súpisné alebo len orientačné). */
export function pscPreCislo(a: AdresyObce, ulica: string, cislo: string): string | null {
  const c = cislo.trim();
  if (!c) return null;
  const vsetky = cislaNaUlici(a, ulica);
  const presne = vsetky.find((x) => x.cislo === c) ?? vsetky.find((x) => x.cislo.split('/').includes(c));
  return presne?.psc || null;
}
