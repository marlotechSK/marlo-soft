// Záloha, obnova a export do Excelu (bod 9).
import writeXlsxFile from 'write-excel-file/browser';
import { db, dnes, setMeta, SYNC_TABULKY, teraz, uuid, type Palenie, type Pestovatel, type Zaznam } from './db';

const ZALOHY_DNI = 30;

export async function vsetkyUdaje() {
  const tabulky: Record<string, unknown[]> = {};
  for (const t of SYNC_TABULKY) tabulky[t] = await db.table(t).toArray();
  return { aplikacia: 'Marlo-Soft', verzia: 1, vytvorene: teraz(), tabulky };
}

export async function zalohujLokalne(typ: 'automatická' | 'ručná' | 'pred obnovou') {
  const data = JSON.stringify(await vsetkyUdaje());
  const z = { id: uuid(), cas: teraz(), typ, velkost: new Blob([data]).size, data };
  await db.zalohy.put(z);
  // ponechať zálohy za posledných 30 dní, vždy však aspoň 5 posledných
  const vsetky = await db.zalohy.orderBy('cas').reverse().toArray();
  const hranica = new Date(Date.now() - ZALOHY_DNI * 86400000).toISOString();
  const zmazat = vsetky.filter((x, i) => i >= 5 && x.cas < hranica).map((x) => x.id);
  if (zmazat.length) await db.zalohy.bulkDelete(zmazat);
  return z;
}

/** Automatická denná záloha: urobí sa pri prvom spustení dňa po 6:00 (alebo hneď, ak dnes ešte nebola). */
export async function automatickaZaloha() {
  const posledna = await db.zalohy.orderBy('cas').reverse().filter((z) => z.typ === 'automatická').first();
  const dnesStr = dnes();
  if (posledna && posledna.cas.slice(0, 10) === new Date().toISOString().slice(0, 10)) return null;
  const pocet = await db.pestovatelia.count();
  if (!pocet && !(await db.palenia.count())) return null;
  void dnesStr;
  return zalohujLokalne('automatická');
}

function stiahni(blob: Blob, nazov: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nazov;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

export async function stiahniZalohu(data?: string) {
  const obsah = data ?? JSON.stringify(await vsetkyUdaje());
  stiahni(new Blob([obsah], { type: 'application/json' }), `marlo-soft-zaloha-${dnes()}.json`);
}

/** Obnoví údaje zo zálohy. Pred obnovou sa automaticky uloží záloha súčasného stavu. */
export async function obnovZoZalohy(json: string) {
  const d = JSON.parse(json) as { aplikacia?: string; tabulky?: Record<string, Zaznam[]> };
  if (d.aplikacia !== 'Marlo-Soft' || !d.tabulky) throw new Error('Tento súbor nie je záloha Marlo-Soft.');
  await zalohujLokalne('pred obnovou');
  const cas = teraz();
  await db.transaction('rw', [db.outbox, ...SYNC_TABULKY.map((t) => db.table(t))], async () => {
    for (const t of SYNC_TABULKY) {
      const zaznamy = (d.tabulky![t] ?? []).map((z) => ({ ...z, upd: cas }));
      const tab = db.table(t);
      // čo v zálohe nie je, označí sa ako zmazané, aby sa to zmazalo aj na ostatných zariadeniach
      const ids = new Set(zaznamy.map((z) => z.id));
      const existujuce = (await tab.toArray()) as Zaznam[];
      const zmazane = existujuce.filter((z) => !ids.has(z.id)).map((z) => ({ ...z, del: 1 as const, upd: cas }));
      await tab.bulkPut([...zaznamy, ...zmazane]);
      await db.outbox.bulkAdd([...zaznamy, ...zmazane].map((z) => ({ tbl: t, id: z.id, data: z })));
    }
  });
  await setMeta('posledna-obnova', cas);
  window.dispatchEvent(new Event('marlo-zmena'));
}

export async function exportDoExcelu(nazov = `marlo-soft-export-${dnes()}.xlsx`) {
  const pest = (await db.pestovatelia.toArray()).filter((p) => !p.del) as Pestovatel[];
  const pal = (await db.palenia.toArray()).filter((p) => !p.del).sort((a, b) => a.cislo.localeCompare(b.cislo)) as Palenie[];
  const hl = (t: string) => ({ value: t, fontWeight: 'bold' as const });
  const pestRows = [
    ['Priezvisko', 'Meno', 'Titul', 'Ulica', 'Číslo', 'Obec', 'PSČ', 'Okres', 'Dátum narodenia', 'Číslo OP', 'Telefón', 'E-mail', 'Poznámka'].map(hl),
    ...pest.map((p) => [p.priezvisko, p.meno, p.titul ?? '', p.ulica, p.cisloDomu, p.obec, p.psc, p.okres ?? '', p.datumNarodenia ?? '', p.cisloOP ?? '', p.telefon ?? '', p.email ?? '', p.poznamka ?? '']),
  ];
  const palRows = [
    ['Doklad', 'Dátum', 'Kotol', 'Pestovateľ', 'Obdobie', 'Ovocie', 'Kvas (l)', 'Počítadlo pred', 'Počítadlo po', 'Litre', 'Liehomer %', 'Teplota °C', '% pri 20 °C', 'l a.', 'Znížená sadzba l a.', 'Plná sadzba l a.', 'Daň znížená €', 'Daň plná €', 'Služby s DPH €', 'DPH €', 'Spolu €', 'Stav'].map(hl),
    ...pal.map((p) => [
      p.cislo, p.datum, p.kotol, p.menoPestovatela, p.obdobie, p.ovocie, p.kvasL, p.pocitadloPred ?? '', p.pocitadloPo, p.litre,
      p.liehNamerany, p.teplota, p.lieh20, p.la, p.znizena, p.plna, p.rozpis.danZnizena, p.rozpis.danPlna, p.rozpis.sluzbySDph,
      p.rozpis.dph, p.rozpis.spolu, p.stav === 'stornovane' ? 'stornované' : 'uzavreté',
    ]),
  ];
  const blob = await writeXlsxFile([
    { sheet: 'Pálenia', data: palRows },
    { sheet: 'Pestovatelia', data: pestRows },
  ]).toBlob();
  stiahni(blob, nazov);
}

/** Mesačné hlásenie pre colný úrad do Excelu: súhrn a zoznam platných pálení. */
export async function exportHlasenia(mesiac: string, nazovMesiaca: string, firma: { nazov: string; adresa: string; ico: string; cisloPovolenia: string }) {
  const pal = (await db.palenia.where('datum').startsWith(mesiac).toArray())
    .filter((p) => !p.del && p.stav !== 'stornovane')
    .sort((a, b) => (a.datum + a.cislo).localeCompare(b.datum + b.cislo)) as Palenie[];
  const hl = (t: string) => ({ value: t, fontWeight: 'bold' as const });
  const sum = (f: (p: Palenie) => number) => Math.round(pal.reduce((a, p) => a + f(p), 0) * 100) / 100;
  const suhrn = [
    [hl('Mesačný súhrn pestovateľského pálenia'), ''],
    ['Obdobie', nazovMesiaca],
    ['Pálenica', firma.nazov],
    ['Adresa', firma.adresa],
    ['IČO', firma.ico],
    ['Číslo povolenia', firma.cisloPovolenia],
    ['', ''],
    [hl('Počet pálení'), pal.length],
    [hl('Destilát spolu (l)'), sum((p) => p.litre)],
    [hl('Čistý alkohol spolu (l a.)'), sum((p) => p.la)],
    [hl('Znížená sadzba (l a.)'), sum((p) => p.znizena)],
    [hl('Plná sadzba (l a.)'), sum((p) => p.plna)],
    [hl('Daň znížená (€)'), sum((p) => p.rozpis.danZnizena)],
    [hl('Daň plná (€)'), sum((p) => p.rozpis.danPlna)],
    [hl('Spotrebná daň spolu (€)'), sum((p) => p.rozpis.danSpolu)],
  ];
  const rows = [
    ['Doklad', 'Dátum', 'Kotol', 'Pestovateľ', 'Ovocie', 'Kvas (l)', 'Destilát (l)', '% pri 20 °C', 'l a.', 'Znížená l a.', 'Plná l a.', 'Daň €'].map(hl),
    ...pal.map((p) => [p.cislo, p.datum, p.kotol, p.menoPestovatela, p.ovocie, p.kvasL, p.litre, p.lieh20, p.la, p.znizena, p.plna, p.rozpis.danSpolu]),
  ];
  const blob = await writeXlsxFile([
    { sheet: 'Súhrn', data: suhrn, columns: [{ width: 32 }, { width: 40 }] },
    { sheet: 'Pálenia', data: rows },
  ]).toBlob();
  stiahni(blob, `hlasenie-${mesiac}.xlsx`);
}
