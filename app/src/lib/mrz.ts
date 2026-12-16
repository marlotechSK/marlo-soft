import type { AdresaZOP } from './adresaOP';
// Čítanie strojovej zóny (MRZ) zo zadnej strany občianskeho preukazu (formát TD1: 3 riadky po 30 znakov).
// Kontrolné číslice odhalia chyby čítania, takže údaje berieme len vtedy, keď všetky sedia.

export interface UdajeOP {
  priezvisko: string;
  meno: string;
  cisloOP: string;
  datumNarodenia: string; // YYYY-MM-DD
  platnostDo: string; // YYYY-MM-DD
  pohlavie: 'M' | 'F' | '';
  stat: string;
  // Z textu zadnej strany (nie z MRZ), ak sa podarilo prečítať:
  rodneCislo?: string;
  adresa?: AdresaZOP;
}

const HODNOTA = (c: string) => (c === '<' ? 0 : c >= '0' && c <= '9' ? +c : c.charCodeAt(0) - 55);

export function kontrolnaCislica(s: string) {
  const vahy = [7, 3, 1];
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += HODNOTA(s[i]) * vahy[i % 3];
  return String(sum % 10);
}

const NA_CISLO: Record<string, string> = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', T: '1', Z: '2', S: '5', G: '6', B: '8' };
const NA_PISMENO: Record<string, string> = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '6': 'G', '8': 'B' };
const cisla = (s: string) => s.replace(/./g, (c) => NA_CISLO[c] ?? c);
const pismena = (s: string) => s.replace(/./g, (c) => NA_PISMENO[c] ?? c);

/** Upraví riadok z OCR: veľké písmená, bez medzier, '<' čítané ako K/« a pod., dĺžka 30. */
export function upravRiadok(r: string) {
  let s = r.toUpperCase().replace(/[\s.,'`"]/g, '').replace(/[«‹(\[{]/g, '<');
  s = s.replace(/[^A-Z0-9<]/g, '<');
  // K medzi znakmi '<' je takmer isto zle prečítaná výplň '<'.
  s = s.replace(/<[<K]+$/, (m) => '<'.repeat(m.length)).replace(/<[<K]*K[<K]*</g, (m) => '<'.repeat(m.length));
  if (s.length > 30) s = s.slice(0, 30);
  return s.padEnd(30, '<');
}

function rok(yy: string, buducnost: boolean) {
  const n = +yy;
  const teraz = new Date().getFullYear() % 100;
  if (buducnost) return 2000 + n;
  return (n > teraz ? 1900 : 2000) + n;
}
function datum(yymmdd: string, buducnost = false) {
  const r = rok(yymmdd.slice(0, 2), buducnost);
  return `${r}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
}

function velkePrve(s: string) {
  return s
    .toLowerCase()
    .split(/([ -])/)
    .map((x) => (x.length ? x[0].toUpperCase() + x.slice(1) : x))
    .join('');
}

// Číslice, ktoré si čítačka často pomýli (napr. 8 a 3).
const ZAMENY: Record<string, string[]> = { '0': ['8', '6', '9'], '1': ['7', '4'], '2': ['7'], '3': ['8', '9', '5'], '4': ['1'], '5': ['6', '3', '8'], '6': ['5', '8', '0'], '7': ['1', '2'], '8': ['3', '6', '0', '9', '5'], '9': ['8', '0', '3'] };

/** Varianty číselného poľa, ktoré sedia na kontrolnú číslicu: najprv bez zmeny, potom s jednou zámenou. */
function variantyCisla(pole: string, kontrola: string): string[] {
  const v = cisla(pole);
  if (kontrolnaCislica(v) === kontrola) return [v];
  const out: string[] = [];
  for (let i = 0; i < v.length; i++)
    for (const z of ZAMENY[v[i]] ?? []) {
      const x = v.slice(0, i) + z + v.slice(i + 1);
      if (kontrolnaCislica(x) === kontrola) out.push(x);
    }
  return out;
}

/** Číslo dokladu: skúsi pôvodné čítanie aj opravy zámen písmen a číslic, platí to, čo sedí na kontrolnú číslicu. */
function cisloDokladu(pole: string, kontrola: string) {
  const varianty = new Set<string>([pole, cisla(pole), pismena(pole.slice(0, 2)) + cisla(pole.slice(2)), pismena(pole.slice(0, 1)) + cisla(pole.slice(1))]);
  for (const v of varianty) if (kontrolnaCislica(v) === kontrola) return v;
  return null;
}

/** Zo všetkých riadkov textu nájde 3 riadky MRZ a prečíta ich. Vráti null, ak sa nedajú spoľahlivo prečítať. */
export function citajMRZ(text: string): UdajeOP | null {
  const riadky = text
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter((r) => r.replace(/\s/g, '').length >= 25)
    .map(upravRiadok);
  for (let i = 0; i + 2 < riadky.length; i++) {
    const v = citajTD1(riadky[i], riadky[i + 1], riadky[i + 2]);
    if (v) return v;
  }
  return null;
}

export function citajTD1(r1: string, r2: string, r3: string): UdajeOP | null {
  r1 = upravRiadok(r1);
  r2 = upravRiadok(r2);
  r3 = upravRiadok(r3);
  // 1. riadok začína typom dokladu: I, A alebo C (+ písmeno alebo <)
  const typ = pismena(r1.slice(0, 2));
  if (!/^[IAC][A-Z<]$/.test(typ)) return null;
  const stat = pismena(r1.slice(2, 5));
  const cDok = cisloDokladu(r1.slice(5, 14), cisla(r1[14]));
  if (!cDok) return null;
  const poh = r2[7] === 'M' ? 'M' : r2[7] === 'F' ? 'F' : '';
  // Opravy zámen prijmeme, len ak potom sedí aj celková kontrolná číslica.
  let nar = '',
    plat = '';
  hladaj: for (const n of variantyCisla(r2.slice(0, 6), cisla(r2[6])))
    for (const p of variantyCisla(r2.slice(8, 14), cisla(r2[14]))) {
      const spolu = cDok + cisla(r1[14]) + r1.slice(15, 30) + n + cisla(r2[6]) + p + cisla(r2[14]) + r2.slice(18, 29);
      if (kontrolnaCislica(spolu) === cisla(r2[29])) {
        nar = n;
        plat = p;
        break hladaj;
      }
    }
  if (!nar || !/^\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(nar)) return null;
  const meno = pismena(r3).replace(/<+$/, '');
  const [prie, krst = ''] = meno.split(/<<+/);
  if (!prie || !/^[A-Z<]+$/.test(prie)) return null;
  return {
    priezvisko: velkePrve(prie.replace(/</g, ' ').trim()),
    meno: velkePrve(krst.replace(/</g, ' ').trim()),
    cisloOP: cDok.replace(/</g, ''),
    datumNarodenia: datum(nar),
    platnostDo: datum(plat, true),
    pohlavie: poh,
    stat: stat.replace(/</g, ''),
  };
}

/** Pomocník pre testy a ukážky: zostaví platnú MRZ. */
export function zostavTD1(u: { cisloOP: string; nar: string; poh: string; plat: string; priezvisko: string; meno: string; stat?: string }) {
  const st = (u.stat ?? 'SVK').padEnd(3, '<');
  const dok = u.cisloOP.padEnd(9, '<');
  const r1 = ('ID' + st + dok + kontrolnaCislica(dok)).padEnd(30, '<');
  const r2a = u.nar + kontrolnaCislica(u.nar) + u.poh + u.plat + kontrolnaCislica(u.plat) + st;
  const r2b = r2a.padEnd(29, '<');
  const spolu = r1.slice(5, 30) + r2b.slice(0, 7) + r2b.slice(8, 15) + r2b.slice(18, 29);
  const r2 = r2b + kontrolnaCislica(spolu);
  const r3 = (u.priezvisko.toUpperCase() + '<<' + u.meno.toUpperCase().replace(/ /g, '<')).padEnd(30, '<').slice(0, 30);
  return [r1, r2, r3];
}
