// SMS cez mobil: otvorí aplikáciu na správy s pripraveným textom. Automatické posielanie
// bez mobilu bude cez SMS bránu na serveri, keď ju pálenica bude mať.
import { datumSlovom } from '../ui/common';
import type { NastaveniaApp, Termin } from './db';

export function vyplnSablonu(sablona: string, n: NastaveniaApp, t?: Partial<Termin>) {
  const den = t?.datum ? datumSlovom(t.datum).toLowerCase() : '';
  return sablona
    .replace(/\{den\}/g, den)
    .replace(/\{cas\}/g, t?.cas ?? '')
    .replace(/\{palenica\}/g, n.firma.prevadzka || n.firma.nazov)
    .replace(/\{telefon\}/g, n.firma.telefon ? 'Tel. ' + n.firma.telefon : '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function smsOdkaz(telefon: string, text: string) {
  const cislo = telefon.replace(/[^0-9+]/g, '').replace(/^0(?=9)/, '+421');
  return `sms:${cislo}?body=${encodeURIComponent(text)}`;
}

export function textPripomienky(n: NastaveniaApp, t: Partial<Termin>) {
  return vyplnSablonu(n.sms?.pripomienka ?? '', n, t);
}
export function textHotovo(n: NastaveniaApp) {
  return vyplnSablonu(n.sms?.hotovo ?? '', n);
}
