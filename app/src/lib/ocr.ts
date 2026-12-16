// Čítanie textu z fotky priamo v zariadení (bez internetu). Súbory čítačky sú v priečinku tesseract/.
import type { Worker } from 'tesseract.js';
import { citajMRZ, type UdajeOP } from './mrz';
import { datumZRC, najdiRodneCislo } from './rodneCislo';
import { citajAdresu, type Obec } from './adresaOP';

let citac: Promise<Worker> | null = null;

function cesta(p: string) {
  return new URL(p, location.href.split('#')[0]).href;
}

const volby = () => ({
  workerPath: cesta('tesseract/worker.min.js'),
  corePath: cesta('tesseract/'),
  langPath: cesta('tesseract/lang'),
  gzip: false,
  workerBlobURL: false,
});

export function pripravCitac() {
  if (!citac) {
    citac = (async () => {
      const { createWorker, OEM, PSM } = await import('tesseract.js');
      const w = await createWorker('ocrb', OEM.LSTM_ONLY, volby());
      await w.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      });
      return w;
    })();
    citac.catch(() => (citac = null));
  }
  return citac;
}

// Druhá čítačka na bežný slovenský text (rodné číslo a adresa). Stiahne sa pri prvom skenovaní a ostane v zariadení.
let citacTextu: Promise<Worker> | null = null;
export function pripravCitacTextu() {
  if (!citacTextu) {
    citacTextu = (async () => {
      const { createWorker, OEM, PSM } = await import('tesseract.js');
      const w = await createWorker('slk', OEM.LSTM_ONLY, volby());
      await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '1' });
      return w;
    })();
    citacTextu.catch(() => (citacTextu = null));
  }
  return citacTextu;
}

let obce: Promise<Obec[]> | null = null;
const nacitajObce = () => (obce ??= import('../data/obce.json').then((m) => m.default as Obec[]));

/**
 * Z obrázka preukazu prečíta rodné číslo a adresu trvalého pobytu. Ak poznáme dátum narodenia z MRZ,
 * rodné číslo musí k nemu sedieť. Chyba čítania nevadí: vráti, čo sa podarilo.
 */
export async function citajRodneCisloAAdresu(obraz: HTMLCanvasElement, u?: Pick<UdajeOP, 'datumNarodenia' | 'pohlavie'>): Promise<Pick<UdajeOP, 'rodneCislo' | 'adresa'>> {
  try {
    const w = await pripravCitacTextu();
    const text = (await w.recognize(obraz)).data.text;
    const rodneCislo = najdiRodneCislo(text, u?.datumNarodenia || undefined, u?.pohlavie || undefined) ?? undefined;
    const adresa = citajAdresu(text, await nacitajObce()) ?? undefined;
    return { rodneCislo, adresa };
  } catch (e) {
    console.error('Čítanie rodného čísla a adresy:', e);
    return {};
  }
}

/** Pripraví obrázok na čítanie: výrez, zväčšenie/zmenšenie na rozumnú šírku, odtiene sivej s vyšším kontrastom. */
export function pripravObraz(zdroj: CanvasImageSource, sw: number, sh: number, vyrez?: { x: number; y: number; w: number; h: number }, maxSirka = 1600) {
  const v = vyrez ?? { x: 0, y: 0, w: sw, h: sh };
  const sirka = Math.min(maxSirka, Math.max(900, v.w));
  const vyska = Math.round((v.h / v.w) * sirka);
  const c = document.createElement('canvas');
  c.width = sirka;
  c.height = vyska;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(zdroj, v.x, v.y, v.w, v.h, 0, 0, sirka, vyska);
  const img = ctx.getImageData(0, 0, sirka, vyska);
  const d = img.data;
  let min = 255,
    max = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const rozsah = Math.max(1, max - min);
  for (let i = 0; i < d.length; i += 4) {
    const g = ((d[i] - min) / rozsah) * 255;
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export async function citajOP(obraz: HTMLCanvasElement): Promise<{ udaje: UdajeOP | null; text: string }> {
  const w = await pripravCitac();
  const r = await w.recognize(obraz);
  const text = r.data.text;
  return { udaje: citajMRZ(text), text };
}

/**
 * Celá fotka: hľadá MRZ v spodnej časti aj na celej fotke, rovno aj otočenej o 180° (fotka na výšku sa otočí na šírku).
 * Potom z tej istej fotky prečíta rodné číslo a adresu. Keď MRZ chýba (napr. iná strana preukazu),
 * skúsi aspoň rodné číslo a adresu.
 */
export async function citajFotku(subor: File): Promise<UdajeOP | null> {
  const bmp = await createImageBitmap(subor);
  const { width: w, height: h } = bmp;
  const povodna = document.createElement('canvas');
  povodna.width = w;
  povodna.height = h;
  povodna.getContext('2d')!.drawImage(bmp, 0, 0);
  const zaklady = [povodna];
  if (h > w) {
    // Fotka na výšku: preukaz môže byť na fotke aj otočený, skúsime ju otočiť na šírku.
    const c = document.createElement('canvas');
    c.width = h;
    c.height = w;
    const ctx = c.getContext('2d')!;
    ctx.translate(h, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(bmp, 0, 0);
    zaklady.push(c);
  }
  bmp.close?.();
  const otocene = zaklady.flatMap((z) => [z, otoc180(z)]);
  for (const plny of otocene) {
    const W = plny.width,
      H = plny.height;
    // Na šírku najprv spodná časť (tam je MRZ), potom celá fotka.
    const vyrezy = W >= H ? [{ x: 0, y: Math.round(H * 0.55), w: W, h: Math.round(H * 0.45) }, undefined] : [undefined];
    for (const vyrez of vyrezy) {
      const { udaje } = await citajOP(pripravObraz(plny, W, H, vyrez));
      if (udaje) {
        const navyse = await citajRodneCisloAAdresu(pripravObraz(plny, W, H, undefined, 2400), udaje);
        return { ...udaje, ...navyse };
      }
    }
  }
  // MRZ sa nenašla: skúsime aspoň rodné číslo a adresu.
  for (const plny of zaklady) {
    const navyse = await citajRodneCisloAAdresu(pripravObraz(plny, plny.width, plny.height, undefined, 2400));
    if (navyse.rodneCislo) return { priezvisko: '', meno: '', cisloOP: '', datumNarodenia: datumZRC(navyse.rodneCislo)?.datum ?? '', platnostDo: '', pohlavie: datumZRC(navyse.rodneCislo)?.pohlavie ?? '', stat: '', ...navyse };
  }
  return null;
}

function otoc180(src: HTMLCanvasElement) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width, c.height);
  ctx.rotate(Math.PI);
  ctx.drawImage(src, 0, 0);
  return c;
}
