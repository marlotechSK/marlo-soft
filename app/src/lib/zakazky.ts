// Zákazky (prijatý kvas) a pokladňa.
import { casTeraz, db, dnes, idZariadenia, prihlaseny, teraz, uloz, uuid, type Palenie, type Platba, type SposobPlatby, type StavZakazky, type Zakazka } from './db';
import { zaokruhli } from './calc';

export const STAVY: Record<StavZakazky, string> = {
  caka: 'Čaká na pálenie',
  hotova: 'Vypálené, čaká na odovzdanie',
  odovzdana: 'Odovzdané',
  zrusena: 'Zrušená',
};

export const SPOSOBY: Record<SposobPlatby, string> = { hotovost: 'Hotovosť', karta: 'Karta', prevod: 'Prevod' };

export async function dalsieCisloZakazky(rok = new Date().getFullYear()) {
  const pref = `Z-${rok}-`;
  const z = await db.zakazky.where('cislo').startsWith(pref).toArray();
  const max = z.reduce((m, x) => Math.max(m, Number(x.cislo.slice(pref.length)) || 0), 0);
  return pref + String(max + 1).padStart(4, '0');
}

/** Či sa už začalo páliť (aspoň jeden kvas vypálený). */
export const rozpalena = (z: Zakazka) => z.stav === 'caka' && z.kvasy.some((k) => k.palenieId);

export function textStavu(z: Zakazka) {
  if (rozpalena(z)) return `Pálí sa (${z.kvasy.filter((k) => k.palenieId).length} z ${z.kvasy.length})`;
  return STAVY[z.stav];
}

/** Po uložení pálenia: označí kvas ako vypálený a ak sú vypálené všetky, zákazka je hotová. */
export async function zapisPalenieDoZakazky(zakazkaId: string, kvasId: string, palenieId: string) {
  const z = await db.zakazky.get(zakazkaId);
  if (!z) return;
  const kvasy = z.kvasy.map((k) => (k.id === kvasId ? { ...k, palenieId } : k));
  const stav: StavZakazky = kvasy.every((k) => k.palenieId) && z.stav === 'caka' ? 'hotova' : z.stav;
  await uloz('zakazky', { ...z, kvasy, stav }, stav === 'hotova' && z.stav !== 'hotova' ? { akcia: 'zákazka vypálená', popis: `${z.cislo}, ${z.menoPestovatela}` } : undefined);
}

/** Po storne pálenia: kvas sa vráti medzi nevypálené. */
export async function odoberPalenieZoZakazky(p: Palenie) {
  if (!p.zakazkaId) return;
  const z = await db.zakazky.get(p.zakazkaId);
  if (!z) return;
  const kvasy = z.kvasy.map((k) => (k.palenieId === p.id ? { ...k, palenieId: undefined } : k));
  await uloz('zakazky', { ...z, kvasy, stav: z.stav === 'hotova' ? 'caka' : z.stav });
}

export interface StavUhrady {
  naUhradu: number;
  zaplatene: number;
  zostava: number;
}

export function stavUhrady(palenia: Palenie[], platby: Platba[]): StavUhrady {
  const naUhradu = zaokruhli(palenia.filter((p) => !p.del && p.stav !== 'stornovane').reduce((s, p) => s + p.rozpis.spolu, 0));
  const zaplatene = zaokruhli(platby.filter((x) => !x.del).reduce((s, x) => s + x.suma, 0));
  return { naUhradu, zaplatene, zostava: zaokruhli(naUhradu - zaplatene) };
}

export async function uhradaZakazky(z: Zakazka) {
  const pal = await db.palenia.where('zakazkaId').equals(z.id).toArray();
  const pl = await db.platby.where('zakazkaId').equals(z.id).toArray();
  return stavUhrady(pal, pl);
}

export async function uhradaPalenia(p: Palenie) {
  const pl = await db.platby.where('palenieId').equals(p.id).toArray();
  return stavUhrady([p], pl);
}

export async function zapisPlatbu(x: { suma: number; sposob: SposobPlatby; popis: string; zakazkaId?: string; palenieId?: string; datum?: string }) {
  const pl: Platba = {
    id: uuid(),
    upd: teraz(),
    datum: x.datum ?? dnes(),
    cas: casTeraz(),
    suma: zaokruhli(x.suma),
    sposob: x.sposob,
    zakazkaId: x.zakazkaId,
    palenieId: x.palenieId,
    popis: x.popis,
    obsluha: await prihlaseny(),
    zariadenie: await idZariadenia(),
  };
  const smer = pl.suma >= 0 ? 'príjem' : 'výdaj';
  return uloz('platby', pl, { akcia: `pokladňa: ${smer}`, popis: `${pl.popis}, ${pl.suma.toFixed(2)} €, ${SPOSOBY[pl.sposob]}` });
}
