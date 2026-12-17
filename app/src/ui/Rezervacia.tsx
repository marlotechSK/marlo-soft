// Online rezervácia: zapnutie, odkaz pre pestovateľov, QR kód a plagát na dvere.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { ArrowSquareOut, ChatText, Copy, Globe, Printer } from '@phosphor-icons/react';
import { ulozNastavenie, type NastaveniaApp } from '../lib/db';
import { odkazRezervacie } from '../lib/sync';
import { DNI, useNastavenia, useSync } from './common';

/** Text sa uloží, až keď pole opustíte (nie po každom písmene). */
function TextPole({ value, onSave, rows, placeholder }: { value: string; onSave: (v: string) => void; rows: number; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <textarea className="hlas-text" rows={rows} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />;
}
function CisloPole({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [v, setV] = useState(String(value));
  useEffect(() => setV(String(value)), [value]);
  return <input className="malo" inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => Number(v) !== value && onSave(Number(v))} />;
}

function useOdkaz() {
  const s = useSync();
  const [odkaz, setOdkaz] = useState<string | null>(null);
  useEffect(() => {
    odkazRezervacie().then(setOdkaz);
  }, [s?.posledna, s?.rezim]);
  return odkaz;
}

function useQR(text: string | null) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    if (!text) return setSvg('');
    QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1d1b18', light: '#ffffff' } }).then(setSvg);
  }, [text]);
  return svg;
}

export function OnlineRezervacia() {
  const nast = useNastavenia();
  const s = useSync();
  const odkaz = useOdkaz();
  const qr = useQR(odkaz);
  const [skopirovane, setSkopirovane] = useState(false);
  const [plagat, setPlagat] = useState(false);
  const rez = nast.rezervacia;
  const majitel = s?.rola === 'majitel';
  const nastav = (z: Partial<NastaveniaApp['rezervacia']>) => ulozNastavenie('rezervacia', { ...rez, ...z });

  useEffect(() => {
    if (!plagat) return;
    const t = setTimeout(() => window.print(), 300);
    const po = () => setPlagat(false);
    window.addEventListener('afterprint', po);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', po);
    };
  }, [plagat]);

  return (
    <div className="card stack">
      <h3 className="nadpis-ikona">
        <Globe size={34} weight="duotone" /> Online rezervácia
      </h3>
      {s?.rezim !== 'server' ? (
        <>
          <p className="muted">Pestovatelia si sami vyberú voľný deň, čas a kotol na webe a termín sa hneď objaví tu so štítkom Z webu.</p>
          <div className="oznam warn">Funguje pri práci so serverom. Pripojíte sa v Nastaveniach.</div>
        </>
      ) : (
        <>
          <label className="prepinac">
            <span>
              <b>{rez.zapnuta ? 'Zapnutá' : 'Vypnutá'}</b>
              <br />
              <span className="muted small">{rez.zapnuta ? 'Pestovatelia si môžu rezervovať termín cez web.' : 'Zapnite a dajte pestovateľom odkaz alebo QR kód.'}</span>
            </span>
            <input type="checkbox" disabled={!majitel} checked={rez.zapnuta} onChange={(e) => nastav({ zapnuta: e.target.checked })} />
          </label>
          {rez.zapnuta && odkaz && (
            <>
              <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} aria-label="QR kód na rezerváciu" />
              <div className="odkaz">{odkaz}</div>
              <div className="grid2">
                <button
                  className="btn small"
                  onClick={async () => {
                    await navigator.clipboard?.writeText(odkaz);
                    setSkopirovane(true);
                    setTimeout(() => setSkopirovane(false), 2000);
                  }}
                >
                  <Copy size={22} /> {skopirovane ? 'Skopírované' : 'Kopírovať'}
                </button>
                <a className="btn small" href={odkaz} target="_blank" rel="noreferrer">
                  <ArrowSquareOut size={22} /> Otvoriť
                </a>
              </div>
              <button className="btn wide" onClick={() => setPlagat(true)}>
                <Printer size={26} weight="duotone" /> Vytlačiť plagát s QR kódom
              </button>
              {majitel && (
                <details>
                  <summary className="muted">Ďalšie nastavenia</summary>
                  <div className="stack" style={{ marginTop: 12 }}>
                    <label className="pole">
                      Koľko dní dopredu
                      <div className="vstup">
                        <CisloPole value={rez.dniDopredu} onSave={(v) => nastav({ dniDopredu: Math.max(1, Math.min(120, v || 1)) })} />
                        <span className="jednotka">dní</span>
                      </div>
                    </label>
                    <div className="pole">
                      Zatvorené dni
                      <div className="dni-volba">
                        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                          const zatv = rez.zatvoreneDni.includes(d);
                          return (
                            <button key={d} className={'btn small' + (zatv ? ' prim' : '')} onClick={() => nastav({ zatvoreneDni: zatv ? rez.zatvoreneDni.filter((x) => x !== d) : [...rez.zatvoreneDni, d] })}>
                              {DNI[d]}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <label className="pole">
                      Oznam pre pestovateľov
                      <TextPole rows={2} value={rez.text} placeholder="napr. Kvas prineste v uzavretých nádobách." onSave={(v) => nastav({ text: v })} />
                    </label>
                    <p className="muted small">
                      Časy sa ponúkajú od {nast.terminy.od} do {nast.terminy.do} po {nast.terminy.dlzkaMin} minútach na každom kotle.
                    </p>
                  </div>
                </details>
              )}
            </>
          )}
          {rez.zapnuta && !odkaz && <div className="oznam warn">Odkaz sa zobrazí po najbližšej synchronizácii so serverom.</div>}
        </>
      )}
      {plagat && odkaz && createPortal(
        <div className="plagat">
          <h1>Objednajte sa na pálenie</h1>
          <p className="plagat-firma">{nast.firma.prevadzka || nast.firma.nazov}</p>
          <div className="plagat-qr" dangerouslySetInnerHTML={{ __html: qr }} />
          <p>Naskenujte QR kód mobilom a vyberte si voľný deň, čas a kotol.</p>
          <p className="plagat-odkaz">{odkaz}</p>
          {nast.firma.telefon && <p>Alebo volajte: <b>{nast.firma.telefon}</b></p>}
        </div>,
        document.body,
      )}
    </div>
  );
}

export function SmsKarta() {
  const nast = useNastavenia();
  const s = useSync();
  const majitel = s?.rola === 'majitel';
  return (
    <div className="card stack">
      <h3 className="nadpis-ikona">
        <ChatText size={34} weight="duotone" /> SMS pestovateľom
      </h3>
      <p className="muted">
        Pri termíne stlačte <b>SMS</b> a v mobile sa otvorí správa s pripraveným textom. Stačí ju odoslať. Automatické posielanie bez mobilu zapneme, keď bude pálenica mať SMS bránu.
      </p>
      {majitel && (
        <details>
          <summary className="muted">Upraviť texty správ</summary>
          <div className="stack" style={{ marginTop: 12 }}>
            <label className="pole">
              Pripomienka deň vopred
              <TextPole rows={3} value={nast.sms.pripomienka} onSave={(v) => ulozNastavenie('sms', { ...nast.sms, pripomienka: v })} />
            </label>
            <label className="pole">
              Destilát je hotový
              <TextPole rows={3} value={nast.sms.hotovo} onSave={(v) => ulozNastavenie('sms', { ...nast.sms, hotovo: v })} />
            </label>
            <p className="muted small">Doplní sa samo: {'{den}'}, {'{cas}'}, {'{palenica}'}, {'{telefon}'}</p>
          </div>
        </details>
      )}
    </div>
  );
}
