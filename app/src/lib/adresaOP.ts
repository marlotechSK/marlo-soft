// Adresa trvalého pobytu prečítaná z občianskeho preukazu: nájde obec zo zoznamu obcí, ulicu a číslo domu.

export type Obec = [string, string, string, string]; // názov, PSČ, okres, kraj

export interface AdresaZOP {
  text: string; // ako ju čítačka prečítala (na kontrolu)
  obec: string;
  psc: string;
  okres?: string;
  kraj?: string;
  ulica: string;
  cisloDomu: string;
}

export const bezDiakritiky = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const norm = (s: string) =>
  bezDiakritiky(s)
    .replace(/\s*-\s*/g, '-')
    .replace(/\s*\/\s*/g, '/')
    .replace(/[^a-z0-9\-/]+/g, ' ')
    .trim();

const KONIEC = /(vydal|issued|authority|osobitn|remarks|miesto\s+narod|place\s+of|rodn\S*\s+(priezv|cisl)|<<)/i;

/** Z prečítaného textu vyberie riadky s trvalým pobytom. */
export function textAdresy(text: string): string | null {
  const riadky = text
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);
  const i = riadky.findIndex((r) => /pobyt|residence/i.test(bezDiakritiky(r)));
  if (i < 0) return null;
  const casti: string[] = [];
  // zvyšok riadku za nadpisom "Trvalý pobyt / Permanent residence"
  const povodny = riadky[i].replace(/^.*?(pobyt|residence)\s*[:/.,]*\s*/i, '').replace(/^\/?\s*permanent\s+residence\s*[:.,]*\s*/i, '');
  if (povodny.trim().length > 2) casti.push(povodny.trim());
  for (let j = i + 1; j < riadky.length && casti.length < 3; j++) {
    const r = riadky[j];
    if (KONIEC.test(bezDiakritiky(r))) break;
    if (/^\/?\s*permanent\s+residence\s*$/i.test(r)) continue;
    casti.push(r);
  }
  const t = casti
    .join(', ')
    .replace(/[|_~*"„“»«]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
  return t.length > 2 ? t : null;
}

/** Rozloží text adresy na obec, ulicu a číslo domu. Obec musí byť v zozname obcí. */
export function rozlozAdresu(text: string, obce: Obec[]): AdresaZOP | null {
  const n = ' ' + norm(text) + ' ';
  let najlepsia: Obec | null = null;
  let kde = -1;
  for (const o of obce) {
    const k = ' ' + norm(o[0]) + ' ';
    const i = n.indexOf(k);
    if (i >= 0 && (!najlepsia || o[0].length > najlepsia[0].length)) {
      najlepsia = o;
      kde = i;
    }
  }
  // PSČ v texte rozhodne medzi obcami s rovnakým názvom
  const pscText = text.match(/(?<!\d)(\d{3})\s?(\d{2})(?!\d)/);
  if (najlepsia && pscText) {
    const psc = `${pscText[1]} ${pscText[2]}`;
    const ina = obce.find((o) => o[0] === najlepsia![0] && o[1] === psc);
    if (ina) najlepsia = ina;
  }
  let zvysok = n;
  if (najlepsia) zvysok = n.slice(0, kde) + ' ' + n.slice(kde + norm(najlepsia[0]).length + 2);
  zvysok = zvysok
    .replace(/\bokr(es)?\b.*$/, ' ')
    .replace(/(?<!\d)\d{3}\s?\d{2}(?!\d)/, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // ulica a číslo: "hlavna 12/3" alebo len "245" (obec bez ulíc)
  const m = zvysok.match(/^(.*?)\s*(\d+[a-z]?(?:\s*\/\s*\d+[a-z]?)?)\b/);
  let ulica = '',
    cisloDomu = '';
  if (m) {
    cisloDomu = m[2].replace(/\s+/g, '').toUpperCase();
    ulica = povodnyText(text, m[1]);
  } else if (zvysok) ulica = povodnyText(text, zvysok);
  if (najlepsia && norm(ulica) === norm(najlepsia[0])) ulica = '';
  if (!najlepsia && !ulica && !cisloDomu) return null;
  return {
    text,
    obec: najlepsia?.[0] ?? '',
    psc: najlepsia?.[1] ?? '',
    okres: najlepsia?.[2],
    kraj: najlepsia?.[3],
    ulica,
    cisloDomu,
  };
}

/** Nájde v pôvodnom texte (s diakritikou) úsek, ktorý po normalizácii zodpovedá `hladane`. */
function povodnyText(text: string, hladane: string) {
  const h = hladane.trim();
  if (!h) return '';
  const slova = text.split(/[\s,]+/).filter(Boolean);
  for (let i = 0; i < slova.length; i++)
    for (let j = i + 1; j <= slova.length; j++) {
      const kus = slova.slice(i, j).join(' ');
      if (norm(kus) === h) return kus.replace(/[.,;:]+$/, '');
    }
  return h.replace(/(^|\s)\S/g, (x) => x.toUpperCase());
}

export function citajAdresu(text: string, obce: Obec[]) {
  const t = textAdresy(text);
  return t ? rozlozAdresu(t, obce) : null;
}

/** Najbližšia ulica z Registra adries (oprava preklepov a diakritiky po čítaní). */
export function najblizsiaUlica(ulice: string[], s: string): string | null {
  const t = norm(s);
  if (!t) return null;
  let naj: string | null = null,
    najV = Infinity;
  for (const u of ulice) {
    const v = vzdialenost(norm(u), t);
    if (v < najV) {
      najV = v;
      naj = u;
    }
  }
  return naj && najV <= Math.max(1, Math.floor(t.length / 4)) ? naj : null;
}

function vzdialenost(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let pred = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, pred + (a[i - 1] === b[j - 1] ? 0 : 1));
      pred = t;
    }
  }
  return d[b.length];
}
