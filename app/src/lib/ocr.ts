// Čítanie textu z fotky priamo v zariadení (bez internetu). Súbory čítačky sú v priečinku tesseract/.
import type { Worker } from 'tesseract.js';
import { citajMRZ, type UdajeOP } from './mrz';

let citac: Promise<Worker> | null = null;

function cesta(p: string) {
  return new URL(p, location.href.split('#')[0]).href;
}

export function pripravCitac() {
  if (!citac) {
    citac = (async () => {
      const { createWorker, OEM, PSM } = await import('tesseract.js');
      const w = await createWorker('ocrb', OEM.LSTM_ONLY, {
        workerPath: cesta('tesseract/worker.min.js'),
        corePath: cesta('tesseract/'),
        langPath: cesta('tesseract/lang'),
        gzip: false,
        workerBlobURL: false,
      });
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

/** Pripraví obrázok na čítanie: výrez, zväčšenie/zmenšenie na rozumnú šírku, odtiene sivej s vyšším kontrastom. */
export function pripravObraz(zdroj: CanvasImageSource, sw: number, sh: number, vyrez?: { x: number; y: number; w: number; h: number }) {
  const v = vyrez ?? { x: 0, y: 0, w: sw, h: sh };
  const sirka = Math.min(1600, Math.max(900, v.w));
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

/** Celá fotka: skúsi spodnú časť (tam je MRZ), potom celú, aj otočenú o 180°. */
export async function citajFotku(subor: File): Promise<UdajeOP | null> {
  const bmp = await createImageBitmap(subor);
  const { width: w, height: h } = bmp;
  const pokusy: HTMLCanvasElement[] = [];
  const vodorovne = w >= h;
  if (vodorovne) {
    pokusy.push(pripravObraz(bmp, w, h, { x: 0, y: Math.round(h * 0.55), w, h: Math.round(h * 0.45) }));
    pokusy.push(pripravObraz(bmp, w, h));
  } else {
    // Fotka na výšku: otočíme ju na šírku.
    const c = document.createElement('canvas');
    c.width = h;
    c.height = w;
    const ctx = c.getContext('2d')!;
    ctx.translate(h, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(bmp, 0, 0);
    pokusy.push(pripravObraz(c, h, w));
    pokusy.push(pripravObraz(bmp, w, h));
  }
  for (const p of pokusy) {
    const { udaje } = await citajOP(p);
    if (udaje) return udaje;
    const ot = otoc180(p);
    const r2 = await citajOP(ot);
    if (r2.udaje) return r2.udaje;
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
