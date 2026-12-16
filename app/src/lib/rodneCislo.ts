// Rodné číslo: kontrola (deliteľnosť 11, platný dátum) a hľadanie v texte prečítanom z preukazu.

/** Len číslice (bez lomky a medzier). */
export const cifryRC = (s: string) => (s ?? '').replace(/\D/g, '');

/** Formát 123456/7890 (pri 9-miestnom 123456/789). */
export function formatRC(s: string) {
  const c = cifryRC(s);
  return c.length >= 9 ? `${c.slice(0, 6)}/${c.slice(6)}` : s.trim();
}

/** Dátum narodenia a pohlavie z rodného čísla, alebo null, ak dátum nedáva zmysel. */
export function datumZRC(s: string): { datum: string; pohlavie: 'M' | 'F' } | null {
  const c = cifryRC(s);
  if (c.length !== 9 && c.length !== 10) return null;
  const yy = +c.slice(0, 2);
  let mm = +c.slice(2, 4);
  const dd = +c.slice(4, 6);
  let pohlavie: 'M' | 'F' = 'M';
  if (mm > 50) {
    pohlavie = 'F';
    mm -= 50;
  }
  if (mm > 20) mm -= 20; // od roku 2004 možné +20 pri vyčerpaní čísel
  if (mm < 1 || mm > 12 || dd < 1) return null;
  let rok: number;
  if (c.length === 9) {
    if (yy >= 54) return null; // 9-miestne čísla sa prideľovali len do roku 1953
    rok = 1900 + yy;
  } else {
    const teraz = new Date().getFullYear() % 100;
    rok = yy <= teraz ? 2000 + yy : yy >= 54 ? 1900 + yy : 2000 + yy;
    if (rok > new Date().getFullYear()) rok -= 100;
  }
  const d = new Date(Date.UTC(rok, mm - 1, dd));
  if (d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd) return null;
  return { datum: `${rok}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`, pohlavie };
}

/** Je rodné číslo platné? 10-miestne musí byť deliteľné 11 (výnimka: zvyšok 10 a posledná 0), 9-miestne len pred rokom 1954. */
export function jeRodneCislo(s: string) {
  const c = cifryRC(s);
  if (!datumZRC(c)) return false;
  if (c.length === 9) return true;
  const zvysok = Number(BigInt(c) % 11n);
  if (zvysok === 0) return true;
  return Number(BigInt(c.slice(0, 9)) % 11n) === 10 && c[9] === '0';
}

/** Chyba v rodnom čísle pre formulár, alebo '' keď je v poriadku / prázdne. */
export function chybaRC(s: string | undefined, datumNarodenia?: string) {
  const c = cifryRC(s ?? '');
  if (!c) return '';
  if (c.length !== 9 && c.length !== 10) return 'Rodné číslo má mať 10 číslic (napr. 655218/1234).';
  if (!datumZRC(c)) return 'Rodné číslo nemá platný dátum narodenia na začiatku.';
  if (!jeRodneCislo(c)) return 'Rodné číslo nesedí na kontrolu (nie je deliteľné 11). Skontrolujte, či je dobre opísané.';
  const d = datumZRC(c)!.datum;
  if (datumNarodenia && datumNarodenia !== d) return `Rodné číslo patrí k dátumu narodenia ${d.split('-').reverse().join('. ')}, ale vyplnený dátum je iný.`;
  return '';
}

// Čo si čítačka často pomýli s číslicami.
const NA_CISLO: Record<string, string> = { O: '0', o: '0', Q: '0', D: '0', I: '1', l: '1', i: '1', '|': '1', '!': '1', Z: '2', z: '2', S: '5', s: '5', G: '6', b: '6', B: '8', g: '9', q: '9', T: '7' };
const ZAMENY: Record<string, string[]> = { '0': ['8', '6', '9'], '1': ['7', '4'], '2': ['7'], '3': ['8', '9', '5'], '4': ['1'], '5': ['6', '3', '8'], '6': ['5', '8', '0'], '7': ['1', '2'], '8': ['3', '6', '0', '9', '5'], '9': ['8', '0', '3'] };

/** Prefix rodného čísla (RRMMDD) podľa dátumu narodenia a pohlavia; ženy +50 k mesiacu. */
function prefixy(datum: string, poh?: string) {
  const [r, m, d] = datum.split('-');
  const yy = r.slice(2);
  const mm = +m;
  const out = new Set<string>();
  const pridaj = (x: number) => out.add(yy + String(x).padStart(2, '0') + d);
  if (poh !== 'F') {
    pridaj(mm);
    pridaj(mm + 20);
  }
  if (poh !== 'M') {
    pridaj(mm + 50);
    pridaj(mm + 70);
  }
  return [...out];
}

/**
 * Nájde rodné číslo v prečítanom texte. Ak poznáme dátum narodenia (z MRZ), berieme len číslo, ktoré k nemu patrí,
 * a pri jednej zle prečítanej číslici skúsime opravu, ktorá sedí na deliteľnosť 11 (len keď je jediná).
 */
export function najdiRodneCislo(text: string, datumNarodenia?: string, pohlavie?: string): string | null {
  // V slovách, ktoré sú prevažne číslice (napr. 65O218), zameníme podobné písmená za číslice.
  const riadky = text.split(/\r?\n/).map((r) =>
    r
      .split(/(\s+)/)
      .map((slovo) => {
        const cif = (slovo.match(/\d/g) ?? []).length;
        return cif >= 2 && cif * 2 >= slovo.replace(/[\/\\]/g, '').length ? slovo.replace(/[A-Za-z|!]/g, (ch) => NA_CISLO[ch] ?? ch) : slovo;
      })
      .join('')
      .replace(/(\d)\s+(?=\d)/g, '$1'),
  );
  const kandidati: string[] = [];
  for (const r of riadky) for (const m of r.matchAll(/(?<!\d)(\d{6})\s*[\/\\|]?\s*(\d{3,4})(?!\d)/g)) kandidati.push(m[1] + m[2]);
  // aj 11-ciferné čítanie, kde lomka bola prečítaná ako číslica
  for (const r of riadky) for (const m of r.matchAll(/(?<!\d)(\d{6})[17](\d{4})(?!\d)/g)) kandidati.push(m[1] + m[2]);
  const pref = datumNarodenia ? prefixy(datumNarodenia, pohlavie) : null;
  const sedi = (c: string) => jeRodneCislo(c) && (!pref || pref.includes(c.slice(0, 6)));
  const presne = kandidati.find((c) => c.length === 10 && sedi(c)) ?? kandidati.find((c) => c.length === 9 && sedi(c));
  if (presne) return formatRC(presne);
  if (!pref) return null;
  // Opravy: začiatok musí sedieť na dátum narodenia, v koncovke smie byť jedna zle prečítaná číslica.
  const opravy = new Set<string>();
  for (const k of kandidati) {
    if (k.length !== 10 || !pref.includes(k.slice(0, 6))) continue;
    for (let i = 6; i < 10; i++)
      for (const z of ZAMENY[k[i]] ?? []) {
        const x = k.slice(0, i) + z + k.slice(i + 1);
        if (jeRodneCislo(x)) opravy.add(x);
      }
  }
  // Začiatok zle prečítaný, ale koncovka je celá: doplníme ho z dátumu narodenia.
  for (const r of riadky)
    for (const m of r.matchAll(/(?<!\d)(\d{5,7})\s*[\/\\]\s*(\d{4})(?!\d)/g))
      for (const p of pref) if (jeRodneCislo(p + m[2]) && podobne(m[1], p)) opravy.add(p + m[2]);
  return opravy.size === 1 ? formatRC([...opravy][0]) : null;
}

function podobne(a: string, b: string) {
  if (a.length !== b.length) return false;
  let rozdiel = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) rozdiel++;
  return rozdiel <= 1;
}
