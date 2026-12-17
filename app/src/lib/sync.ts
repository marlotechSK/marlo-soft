// Synchronizácia so serverom. Zariadenie funguje stále lokálne; keď je internet, samo odošle
// frontu zmien a stiahne zmeny z ostatných zariadení.
import { db, getMeta, idZariadenia, setMeta, SYNC_TABULKY, type Zaznam } from './db';

export type Rezim = 'nenastavene' | 'lokalne' | 'server';

export interface StavSync {
  rezim: Rezim;
  cakajuce: number;
  odosiela: boolean;
  online: boolean;
  chyba?: string;
  posledna?: string;
  rola: string;
  pouzivatel: string;
}

let stav: StavSync = { rezim: 'nenastavene', cakajuce: 0, odosiela: false, online: navigator.onLine, rola: 'majitel', pouzivatel: '' };
const posluchaci = new Set<(s: StavSync) => void>();

export function odoberajStav(fn: (s: StavSync) => void) {
  posluchaci.add(fn);
  fn(stav);
  return () => {
    posluchaci.delete(fn);
  };
}
function nastav(z: Partial<StavSync>) {
  stav = { ...stav, ...z };
  posluchaci.forEach((f) => f(stav));
}
export const aktualnyStav = () => stav;

export function predvolenyServer(): string {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  return base + 'api/';
}

export async function serverUrl(): Promise<string> {
  return getMeta<string>('server', predvolenyServer());
}

async function api(akcia: string, body?: unknown, token?: string) {
  const url = (await serverUrl()).replace(/\/?$/, '/') + '?a=' + akcia;
  const r = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: { chyba?: string } & Record<string, unknown>;
  try {
    data = await r.json();
  } catch {
    throw new Error('Server neodpovedá správne. Skontrolujte adresu servera.');
  }
  if (!r.ok || data.chyba) {
    const e = new Error(data.chyba || 'Chyba servera ' + r.status) as Error & { kod?: number };
    e.kod = r.status;
    throw e;
  }
  return data;
}

/** Verejný odkaz na online rezerváciu tejto pálenice (iba pri práci so serverom). */
export async function odkazRezervacie(): Promise<string | null> {
  const kod = await getMeta<string | null>('palenicaKod', null);
  if (!kod) return null;
  let api = (await serverUrl()).replace(/\/?$/, '/');
  if (!/^https?:/.test(api)) api = 'https://palenica.marlotech.eu/api/'; // aplikácia pre Windows
  return new URL('../rezervacia/?p=' + kod, api).href;
}

export async function stavServera(url?: string): Promise<{ ok: boolean; nastavene: boolean }> {
  const u = (url ?? (await serverUrl())).replace(/\/?$/, '/') + '?a=stav';
  const r = await fetch(u);
  return r.json();
}

export async function prihlas(pouzivatel: string, heslo: string, server?: string) {
  if (server) await setMeta('server', server);
  const zariadenie = await idZariadenia();
  const d = (await api('login', { pouzivatel, heslo, zariadenie })) as { token: string; meno: string; rola: string; firma: string; kod?: string };
  await setMeta('token', d.token);
  if (d.kod) await setMeta('palenicaKod', d.kod);
  await setMeta('pouzivatel', d.meno);
  await setMeta('rola', d.rola);
  await setMeta('rezim', 'server');
  nastav({ rezim: 'server', rola: d.rola, pouzivatel: d.meno, chyba: undefined });
  await synchronizuj();
  return d;
}

export async function pouzivatLokalne(meno: string) {
  await setMeta('rezim', 'lokalne');
  await setMeta('pouzivatel', meno || 'obsluha');
  await setMeta('rola', 'majitel');
  nastav({ rezim: 'lokalne', rola: 'majitel', pouzivatel: meno || 'obsluha' });
}

export async function odhlas() {
  const token = await getMeta<string | null>('token', null);
  if (token) {
    try {
      await api('odhlasit', {}, token);
    } catch {
      /* bez internetu nevadí */
    }
  }
  await setMeta('token', null);
  await setMeta('rezim', 'nenastavene');
  nastav({ rezim: 'nenastavene' });
}

export async function apiPouzivatelia(zmena?: Record<string, unknown>) {
  const token = await getMeta<string | null>('token', null);
  if (!token) throw new Error('Používateľov môžete spravovať iba pri práci so serverom.');
  return api('pouzivatelia', zmena ?? undefined, token) as Promise<{
    pouzivatelia: { id: number; meno: string; rola: string; aktivny: number }[];
    zariadenia: { zariadenie: string; naposledy: string; pouzivatel_id: number }[];
  }>;
}

async function spocitajCakajuce() {
  nastav({ cakajuce: await db.outbox.count() });
}

let bezi = false;
export async function synchronizuj(): Promise<void> {
  await spocitajCakajuce();
  if (stav.rezim !== 'server' || bezi) return;
  const token = await getMeta<string | null>('token', null);
  if (!token) return;
  if (!navigator.onLine) {
    nastav({ online: false });
    return;
  }
  bezi = true;
  nastav({ odosiela: true });
  try {
    let dalsie = true;
    while (dalsie) {
      const fronta = await db.outbox.orderBy('seq').limit(300).toArray();
      const kurzor = await getMeta<number>('kurzor', 0);
      const d = (await api('sync', { kurzor, zmeny: fronta.map((f) => ({ tbl: f.tbl, id: f.id, data: f.data })) }, token)) as {
        kurzor: number;
        zmeny: { tbl: string; id: string; data: Zaznam }[];
        dalsie: boolean;
        rola: string;
        kod?: string;
      };
      const odoslane = fronta.map((f) => f.seq!);
      await db.transaction('rw', [db.outbox, db.meta, ...SYNC_TABULKY.map((t) => db.table(t))], async () => {
        await db.outbox.bulkDelete(odoslane);
        const cakajuce = new Set((await db.outbox.toArray()).map((o) => o.tbl + '|' + o.id));
        for (const z of d.zmeny) {
          if (!(SYNC_TABULKY as readonly string[]).includes(z.tbl)) continue;
          if (cakajuce.has(z.tbl + '|' + z.id)) continue; // lokálna zmena je novšia a ešte čaká
          const t = db.table(z.tbl);
          const lok = (await t.get(z.id)) as Zaznam | undefined;
          if (!lok || lok.upd <= z.data.upd) await t.put(z.data);
        }
        await db.meta.put({ k: 'kurzor', v: d.kurzor });
        await db.meta.put({ k: 'rola', v: d.rola });
        if (d.kod) await db.meta.put({ k: 'palenicaKod', v: d.kod });
      });
      dalsie = d.dalsie || ((await db.outbox.count()) > 0 && fronta.length === 300);
      nastav({ rola: d.rola });
    }
    nastav({ online: true, chyba: undefined, posledna: new Date().toISOString() });
    window.dispatchEvent(new Event('marlo-sync'));
  } catch (e) {
    const err = e as Error & { kod?: number };
    if (err.kod === 401) {
      await setMeta('token', null);
      nastav({ chyba: err.message, rezim: 'nenastavene' });
      await setMeta('rezim', 'nenastavene');
    } else {
      nastav({ chyba: err.message, online: navigator.onLine });
    }
  } finally {
    bezi = false;
    nastav({ odosiela: false });
    await spocitajCakajuce();
  }
}

let casovac: ReturnType<typeof setTimeout> | undefined;
export async function spustiSync() {
  const rezim = await getMeta<Rezim>('rezim', 'nenastavene');
  nastav({
    rezim,
    rola: await getMeta<string>('rola', 'majitel'),
    pouzivatel: await getMeta<string>('pouzivatel', ''),
  });
  await spocitajCakajuce();
  window.addEventListener('online', () => {
    nastav({ online: true });
    synchronizuj();
  });
  window.addEventListener('offline', () => nastav({ online: false }));
  window.addEventListener('marlo-zmena', () => {
    spocitajCakajuce();
    clearTimeout(casovac);
    casovac = setTimeout(synchronizuj, 1500);
  });
  setInterval(synchronizuj, 30000);
  synchronizuj();
}
