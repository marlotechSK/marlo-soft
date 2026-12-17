// Ukážkové údaje na predvedenie aplikácie. Ukladajú sa iba do tohto zariadenia (nejdú na server)
// a všetky majú id so začiatkom "ukazka-", takže sa dajú jedným klikom zmazať.
import { db, dnes, jeUkazka, getMeta, nacitajNastavenia, setMeta, teraz, type Domacnost, type Palenie, type Pestovatel, type Platba, type Termin, type Zakazka } from './db';
import { litreAlkoholu, prepocetNa20, rozdelLimit, sadzbyKDatumu, vypocitajCenu, vyrobneObdobie, zaokruhli } from './calc';
const isoDatum = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const PREDPONA = 'ukazka-';

const LUDIA: [string, string, string, string, string, string, string][] = [
  // meno, priezvisko, ulica, číslo, obec, PSČ, telefón
  ['Jozef', 'Kováč', 'Hlavná', '12', 'Močenok', '951 31', '0905 123 456'],
  ['Mária', 'Nováková', 'Školská', '4', 'Močenok', '951 31', '0907 222 314'],
  ['Štefan', 'Horváth', 'Záhradná', '27', 'Horná Kráľová', '951 32', '0915 840 120'],
  ['Ján', 'Varga', 'Poľná', '8', 'Sládkovičovo', '925 21', '0903 554 781'],
  ['Anna', 'Tóthová', 'Ružová', '15', 'Šaľa', '927 01', ''],
  ['Peter', 'Baláž', 'Mlynská', '3', 'Vinohrady nad Váhom', '925 55', '0949 310 662'],
  ['Milan', 'Szabó', 'Dlhá', '41', 'Trnovec nad Váhom', '925 71', '0908 731 905'],
  ['Ladislav', 'Molnár', 'Vinohradská', '6', 'Močenok', '951 31', '0911 418 227'],
  ['Eva', 'Lukáčová', 'Cintorínska', '19', 'Pata', '920 53', '0904 990 113'],
  ['František', 'Gábor', 'Kostolná', '2', 'Diakovce', '925 81', '0917 603 348'],
  ['Pavol', 'Šimko', 'Lipová', '33', 'Nitra', '949 01', '0902 145 776'],
  ['Viera', 'Hudecová', 'Jarná', '9', 'Močenok', '951 31', '0918 260 501'],
];

const OVOCIE = ['Slivky', 'Hrušky', 'Jablká', 'Slivky', 'Marhule', 'Zmes', 'Slivky', 'Čerešne'];

/** Jednoduchý generátor pseudonáhodných čísel, aby ukážka vyzerala vždy rovnako. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

const pred = (dni: number) => {
  const d = new Date();
  d.setDate(d.getDate() - dni);
  return isoDatum(d);
};

export async function maUkazku(): Promise<boolean> {
  return (await db.pestovatelia.where('id').startsWith(PREDPONA).count()) > 0;
}

export async function vlozUkazku(): Promise<void> {
  await zmazUkazku();
  const nast = await nacitajNastavenia();
  const r = rng(7);
  const obsluha = await getMeta<string>('pouzivatel', 'obsluha');
  const kotly = nast.kotly.length ? nast.kotly : [1];
  const t = teraz();

  const domacnosti: Domacnost[] = [];
  const pestovatelia: Pestovatel[] = LUDIA.map(([meno, priezvisko, ulica, cisloDomu, obec, psc, telefon], i) => {
    const d: Domacnost = { id: `${PREDPONA}dom-${i}`, upd: t, adresa: `${ulica} ${cisloDomu}, ${obec}` };
    domacnosti.push(d);
    const rok = 1946 + Math.floor(r() * 40);
    return {
      id: `${PREDPONA}pest-${i}`,
      upd: t,
      meno,
      priezvisko,
      ulica,
      cisloDomu,
      obec,
      psc,
      okres: obec === 'Nitra' ? 'Nitra' : 'Šaľa',
      kraj: 'Nitriansky',
      datumNarodenia: `${rok}-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`,
      cisloOP: 'E' + 'ABCDKLM'[i % 7] + String(100000 + Math.floor(r() * 899999)),
      telefon: telefon || undefined,
      smsSuhlas: !!telefon,
      domacnostId: d.id,
    };
  });

  // Pálenia za posledných 6 týždňov, po jednom až dvoch denne.
  const palenia: Palenie[] = [];
  const platby: Platba[] = [];
  const pocitadlo: Record<number, number> = {};
  const cisla: Record<number, number> = {};
  const vyrobene: Record<string, number> = {};
  for (const k of kotly) pocitadlo[k] = 1200 + k * 340;
  let n = 0;
  for (let den = 42; den >= 0; den--) {
    const datum = pred(den);
    if (new Date(datum + 'T12:00:00').getDay() === 0) continue; // v nedeľu sa nepáli
    const kolko = den === 0 ? 2 : r() < 0.35 ? 2 : r() < 0.8 ? 1 : 0;
    for (let j = 0; j < kolko; j++) {
      const pi = Math.floor(r() * pestovatelia.length);
      const p = pestovatelia[pi];
      const kotol = kotly[n % kotly.length];
      const kvasL = 60 + Math.round(r() * 14) * 10;
      const litre = zaokruhli(kvasL * (0.11 + r() * 0.05), 1);
      const lieh = zaokruhli(48 + r() * 8, 1);
      const tep = Math.round((12 + r() * 8) * 2) / 2;
      const lieh20 = prepocetNa20(lieh, tep) ?? lieh;
      const la = litreAlkoholu(litre, lieh20);
      const obd = vyrobneObdobie(datum);
      const kluc = p.domacnostId + obd.kod;
      const uz = vyrobene[kluc] ?? 0;
      const lim = rozdelLimit(la, uz);
      vyrobene[kluc] = uz + la;
      const sadzby = sadzbyKDatumu(nast.sadzby, datum) ?? nast.sadzby[0];
      const drevo = r() < 0.3;
      const rozpis = vypocitajCenu({ la, znizena: lim.znizena, plna: lim.plna, sadzby, cennik: nast.cennik, drevo });
      const predPoc = pocitadlo[kotol];
      pocitadlo[kotol] = zaokruhli(predPoc + litre, 1);
      cisla[kotol] = (cisla[kotol] ?? 0) + 1;
      const rok = Number(datum.slice(0, 4));
      const id = `${PREDPONA}pal-${n}`;
      const cas = `${String(7 + j * 4 + Math.floor(r() * 2)).padStart(2, '0')}:${r() < 0.5 ? '00' : '30'}`;
      palenia.push({
        id,
        upd: t,
        cislo: `K${kotol}-${rok}-${String(cisla[kotol]).padStart(4, '0')}`,
        kotol,
        datum,
        cas,
        obdobie: obd.kod,
        pestovatelId: p.id,
        domacnostId: p.domacnostId,
        menoPestovatela: `${p.meno} ${p.priezvisko}`,
        ovocie: OVOCIE[Math.floor(r() * OVOCIE.length)],
        kvasL,
        pocitadloPred: predPoc,
        pocitadloPo: pocitadlo[kotol],
        litre,
        liehNamerany: lieh,
        teplota: tep,
        lieh20,
        la,
        uzVyrobeneLA: uz,
        inePaleniceLA: 0,
        znizena: lim.znizena,
        plna: lim.plna,
        sadzby,
        cennik: nast.cennik,
        zlavaPct: 0,
        drevo,
        odpad: false,
        rozpis,
        stav: 'uzavrete',
        zariadenie: 'ukazka',
        obsluha,
      });
      // Väčšina zaplatila hneď, pár dokladov ostane nezaplatených (vidno ich v Pokladni).
      if (n % 6 !== 4) {
        const sposob = r() < 0.7 ? 'hotovost' : r() < 0.6 ? 'karta' : 'prevod';
        platby.push({ id: `${PREDPONA}pl-${n}`, upd: t, datum, cas, suma: rozpis.spolu, sposob, palenieId: id, popis: `Pálenie ${p.meno} ${p.priezvisko}`, obsluha, zariadenie: 'ukazka' });
      }
      n++;
    }
  }

  // Termíny: dnes a ďalší týždeň.
  const terminy: Termin[] = [];
  const casy = ['07:00', '09:30', '12:00', '14:30', '17:00'];
  for (let den = 0; den < 8; den++) {
    const d = new Date();
    d.setDate(d.getDate() + den);
    if (d.getDay() === 0) continue;
    const datum = isoDatum(d);
    const kolko = den === 0 ? 4 : 2 + Math.floor(r() * 3);
    for (let j = 0; j < kolko; j++) {
      const p = pestovatelia[(den * 3 + j * 5) % pestovatelia.length];
      const web = j % 3 === 1;
      terminy.push({
        id: `${PREDPONA}ter-${den}-${j}`,
        upd: t,
        datum,
        cas: casy[j % casy.length],
        kotol: kotly[j % kotly.length],
        pestovatelId: p.id,
        meno: `${p.priezvisko} ${p.meno}`,
        telefon: p.telefon,
        ovocie: OVOCIE[(den + j) % OVOCIE.length],
        kvasL: 80 + ((den + j) % 6) * 20,
        zdroj: web ? 'web' : 'telefon',
        stav: 'caka',
        smsPripomienka: p.telefon ? (den <= 1 ? 'poslana' : 'naplanovana') : 'vypnuta',
      });
    }
  }

  // Zákazky: kvas prijatý na uskladnenie.
  const zakazky: Zakazka[] = [
    {
      id: `${PREDPONA}zak-1`, upd: t, cislo: `Z-${dnes().slice(0, 4)}-9001`, datumPrijatia: pred(3), pestovatelId: pestovatelia[3].id,
      menoPestovatela: `${pestovatelia[3].meno} ${pestovatelia[3].priezvisko}`,
      kvasy: [{ id: 'k1', ovocie: 'Slivky', litre: 120, nadoba: '1 sud 120 l' }, { id: 'k2', ovocie: 'Hrušky', litre: 60, nadoba: '2 kanistre' }],
      kotol: kotly[0], planDatum: pred(-2), stav: 'caka', obsluha,
    },
    {
      id: `${PREDPONA}zak-2`, upd: t, cislo: `Z-${dnes().slice(0, 4)}-9002`, datumPrijatia: pred(2), pestovatelId: pestovatelia[6].id,
      menoPestovatela: `${pestovatelia[6].meno} ${pestovatelia[6].priezvisko}`,
      kvasy: [{ id: 'k1', ovocie: 'Jablká', litre: 150, nadoba: '1 sud 150 l' }],
      kotol: kotly[kotly.length - 1], planDatum: pred(-1), stav: 'caka', obsluha,
    },
  ];

  await db.transaction('rw', [db.domacnosti, db.pestovatelia, db.palenia, db.platby, db.terminy, db.zakazky], async () => {
    await db.domacnosti.bulkPut(domacnosti);
    await db.pestovatelia.bulkPut(pestovatelia);
    await db.palenia.bulkPut(palenia);
    await db.platby.bulkPut(platby);
    await db.terminy.bulkPut(terminy);
    await db.zakazky.bulkPut(zakazky);
  });
  // Počítadlá pokračujú za ukážkou, posledný doklad je k dispozícii na "Vytlačiť znova".
  if (palenia.length) await setMeta('posledny-doklad', palenia[palenia.length - 1].id);
  window.dispatchEvent(new Event('marlo-zmena'));
}

export async function zmazUkazku(): Promise<void> {
  const tabulky = [db.domacnosti, db.pestovatelia, db.palenia, db.platby, db.terminy, db.zakazky] as const;
  await db.transaction('rw', [...tabulky, db.outbox], async () => {
    // Ukážka a všetko, čo sa na ňu odvoláva (napr. skúšobné pálenie ukážkového pestovateľa).
    for (const tb of tabulky) await (tb as typeof db.palenia).filter((x) => jeUkazka(x)).delete();
    // Ak sa medzitým niečo s ukážkou zmenilo, na server to neposielať.
    await db.outbox.filter((o) => o.id.startsWith(PREDPONA)).delete();
  });
  const posl = await getMeta<string | null>('posledny-doklad', null);
  if (posl?.startsWith(PREDPONA)) await setMeta('posledny-doklad', null);
  window.dispatchEvent(new Event('marlo-zmena'));
}
