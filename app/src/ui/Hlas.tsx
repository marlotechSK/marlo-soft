// Hlasový asistent: klik na mikrofón, povedať čo sa páli, skontrolovať a potvrdiť.
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle, Microphone, MicrophoneSlash, X } from '@phosphor-icons/react';
import { db, zoznamKotlov } from '../lib/db';
import { cislo } from '../lib/calc';
import { jePrazdny, rozober, type KandidatPestovatel, type VysledokHlasu } from '../lib/hlas';
import { useNastavenia } from './common';

// Web Speech API nemá typy v TypeScripte.
interface SRVysledok {
  isFinal: boolean;
  0: { transcript: string };
}
interface SRUdalost {
  resultIndex: number;
  results: ArrayLike<SRVysledok>;
}
interface SR {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SRUdalost) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SRTrieda = new () => SR;

function triedaRozpoznavania(): SRTrieda | null {
  const w = window as unknown as { SpeechRecognition?: SRTrieda; webkitSpeechRecognition?: SRTrieda };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const CHYBY: Record<string, string> = {
  'not-allowed': 'Prehliadač nedovolil použiť mikrofón. Povoľte mikrofón pri adrese stránky (ikona zámku vľavo hore) a skúste znova.',
  'service-not-allowed': 'Prehliadač nedovolil použiť mikrofón. Povoľte mikrofón pri adrese stránky a skúste znova.',
  'no-speech': 'Nič som nepočul. Kliknite na Povedať znova a hovorte bližšie k mikrofónu.',
  'audio-capture': 'Nenašiel sa mikrofón. Pripojte ho alebo skontrolujte, či ho nepoužíva iný program.',
  network: 'Rozpoznávanie reči potrebuje internet. Teraz nie je pripojenie, údaje zadajte ručne.',
};

export interface Pouzit {
  v: VysledokHlasu;
  pestovatel?: KandidatPestovatel;
}

/** Tlačidlo do hornej lišty a okno asistenta. */
export function HlasTlacidlo({ onPouzit, napoveda, velke }: { onPouzit: (x: Pouzit) => void; napoveda: string; velke?: boolean }) {
  const [otvorene, setOtvorene] = useState(false);
  return (
    <>
      {velke ? (
        <button className="btn acc big" onClick={() => setOtvorene(true)} style={{ alignSelf: 'flex-start' }}>
          <Microphone size={34} weight="duotone" /> Povedať hlasom
        </button>
      ) : (
        <button className="btn acc" onClick={() => setOtvorene(true)} title="Povedzte, čo sa páli, a formulár sa vyplní sám">
          <Microphone size={28} weight="duotone" /> <span className="txt">Hovoriť</span>
        </button>
      )}
      {otvorene && (
        <HlasOkno
          napoveda={napoveda}
          onZavriet={() => setOtvorene(false)}
          onPouzit={(x) => {
            onPouzit(x);
            setOtvorene(false);
          }}
        />
      )}
    </>
  );
}

function HlasOkno({ onZavriet, onPouzit, napoveda }: { onZavriet: () => void; onPouzit: (x: Pouzit) => void; napoveda: string }) {
  const nast = useNastavenia();
  const Trieda = triedaRozpoznavania();
  const [pocuva, setPocuva] = useState(false);
  const [text, setText] = useState('');
  const [priebezne, setPriebezne] = useState('');
  const [chyba, setChyba] = useState(Trieda ? '' : 'Tento prehliadač nevie rozpoznávať reč. Použite Google Chrome alebo Microsoft Edge. Vetu môžete aj napísať do poľa nižšie.');
  const [vybrany, setVybrany] = useState<string | undefined>();
  const sr = useRef<SR | null>(null);
  const ticho = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [zoznam, setZoznam] = useState<KandidatPestovatel[]>([]);
  const medziRef = useRef('');
  useEffect(() => {
    db.pestovatelia
      .filter((p) => !p.del)
      .toArray()
      .then((x) => setZoznam(x.map((p) => ({ id: p.id, meno: p.meno, priezvisko: p.priezvisko, obec: p.obec, zakazany: p.zakazany }))));
  }, []);

  const kotly = useMemo(() => zoznamKotlov(nast).filter((k) => nast.kotly.includes(k.cislo)), [nast]);
  const cely = (text + ' ' + priebezne).trim();
  const v = useMemo<VysledokHlasu>(() => (cely ? rozober(cely, { ovocie: nast.ovocie, kotly, pestovatelia: zoznam }) : {}), [cely, nast.ovocie, zoznam, kotly]);
  const kotolNeznamy = v.kotol != null && !kotly.some((k) => k.cislo === v.kotol);
  const pest = v.pestovatelia?.length === 1 ? v.pestovatelia[0] : v.pestovatelia?.find((p) => p.id === vybrany);

  const stop = () => {
    if (ticho.current) clearTimeout(ticho.current);
    sr.current?.stop();
  };

  const start = () => {
    if (!Trieda) return;
    if (!navigator.onLine) {
      setChyba(CHYBY.network);
      return;
    }
    setChyba('');
    setText('');
    setPriebezne('');
    medziRef.current = '';
    setVybrany(undefined);
    const r = new Trieda();
    r.lang = 'sk-SK';
    r.continuous = true;
    r.interimResults = true;
    let hotove = '';
    const odpocet = (ms: number) => {
      if (ticho.current) clearTimeout(ticho.current);
      ticho.current = setTimeout(() => r.stop(), ms);
    };
    r.onresult = (e) => {
      let medzi = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) hotove = (hotove + ' ' + t).trim();
        else medzi += t;
      }
      medziRef.current = medzi;
      setText(hotove);
      setPriebezne(medzi);
      odpocet(3500); // po 3,5 s ticha prestane počúvať
    };
    r.onerror = (e) => {
      if (e.error !== 'aborted') setChyba(CHYBY[e.error] ?? 'Rozpoznávanie reči zlyhalo (' + e.error + '). Skúste znova alebo zadajte údaje ručne.');
    };
    r.onend = () => {
      if (ticho.current) clearTimeout(ticho.current);
      setPocuva(false);
      const zvysok = medziRef.current;
      medziRef.current = '';
      setPriebezne('');
      if (zvysok) setText((t) => (t + ' ' + zvysok).trim());
    };
    sr.current = r;
    try {
      r.start();
      setPocuva(true);
      odpocet(10000);
    } catch {
      setChyba('Mikrofón sa nepodarilo spustiť. Skúste znova.');
    }
  };

  useEffect(() => {
    start();
    return () => {
      if (ticho.current) clearTimeout(ticho.current);
      sr.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const riadky: [string, string][] = [];
  if (pest) riadky.push(['Pestovateľ', `${pest.meno} ${pest.priezvisko}${pest.obec ? ', ' + pest.obec : ''}`]);
  if (v.ovocie) riadky.push(['Čo sa páli', v.ovocie]);
  if (v.kvasL != null) riadky.push(['Kvas', `${cislo(v.kvasL, 1)} litrov`]);
  if (v.kotol != null && !kotolNeznamy) riadky.push(['Kotol', kotly.find((k) => k.cislo === v.kotol)?.nazov ?? `Kotol ${v.kotol}`]);
  if (v.inePaleniceLA != null) riadky.push(['Pálil aj inde', `${cislo(v.inePaleniceLA, 2)} l a.`]);
  if (v.pocitadloPo != null) riadky.push(['Počítadlo po pálení', `${cislo(v.pocitadloPo, 1)} litrov`]);
  if (v.lieh != null) riadky.push(['Liehomer', `${cislo(v.lieh, 1)} %`]);
  if (v.teplota != null) riadky.push(['Teplota', `${cislo(v.teplota, 1)} °C`]);
  if (v.zlavaPct != null) riadky.push(['Zľava', `${cislo(v.zlavaPct, 0)} %`]);
  if (v.drevo != null) riadky.push(['Drevo', v.drevo ? 'áno' : 'nie']);
  if (v.odpad != null) riadky.push(['Odpad', v.odpad ? 'áno' : 'nie']);

  const viac = (v.pestovatelia?.length ?? 0) > 1 && !pest;
  if (!pest && v.menoNove) riadky.unshift(['Pestovateľ (nový)', `${v.menoNove.meno} ${v.menoNove.priezvisko}`.trim()]);
  const mozePouzit = riadky.length > 0;

  return (
    <div className="scrim">
      <div className="dialog hlas" role="dialog" aria-label="Hlasové vyplnenie">
        <div className="between">
          <h2>Povedzte, čo sa páli</h2>
          <button className="btn small" onClick={onZavriet}>
            <X size={22} /> Zavrieť
          </button>
        </div>

        {pocuva ? (
          <button className="mikrofon pocuva" onClick={stop} aria-label="Prestať počúvať">
            <Microphone size={56} weight="duotone" />
            <span>Počúvam… (kliknite, keď skončíte)</span>
          </button>
        ) : (
          <button className="mikrofon" onClick={start} disabled={!Trieda} aria-label="Povedať znova">
            {Trieda ? <Microphone size={56} weight="duotone" /> : <MicrophoneSlash size={56} weight="duotone" />}
            <span>{text ? 'Povedať znova' : 'Začať hovoriť'}</span>
          </button>
        )}

        {!text && !priebezne && !chyba && <p className="muted">Napríklad: {napoveda}</p>}
        {chyba && <div className="oznam warn">{chyba}</div>}

        <label className="pole">
          Čo som počul <span className="muted small">(môžete opraviť aj ručne)</span>
          <textarea
            className="hlas-text"
            rows={2}
            value={text + (priebezne ? (text ? ' ' : '') + priebezne : '')}
            onChange={(e) => {
              setPriebezne('');
              medziRef.current = '';
              setText(e.target.value);
            }}
            placeholder="sem sa zapíše, čo poviete"
          />
        </label>

        {viac && (
          <div className="stack" style={{ gap: 8 }}>
            <b>Ktorý pestovateľ?</b>
            {v.pestovatelia!.map((p) => (
              <button key={p.id} className="btn wide" onClick={() => setVybrany(p.id)}>
                {p.meno} {p.priezvisko}
                {p.obec ? ', ' + p.obec : ''}
              </button>
            ))}
          </div>
        )}

        {riadky.length > 0 && (
          <div className="card flush">
            {riadky.map(([n, h]) => (
              <div className="riadok" key={n}>
                <div className="grow muted">{n}</div>
                <b>{h}</b>
              </div>
            ))}
          </div>
        )}
        {!pest && v.menoNove && (
          <div className="oznam warn">Tohto pestovateľa nemám v zozname. Po vyplnení ho pridáte ako nového, alebo ho vyhľadáte.</div>
        )}
        {viac && <div className="oznam warn">Kliknite vyššie, ktorý pestovateľ to je.</div>}
        {pest?.zakazany && <div className="oznam err">Tento pestovateľ nesmie páliť: {pest.zakazany}</div>}
        {kotolNeznamy && <div className="oznam warn">Kotol {v.kotol} nie je v prevádzke, kotol vyberte ručne.</div>}
        {text && !pocuva && jePrazdny(v) && <div className="oznam warn">Nerozumel som, čo mám vyplniť. Skúste to povedať inak, napríklad: {napoveda}</div>}

        <button className="btn acc big wide" disabled={!mozePouzit} onClick={() => {
            // ak ešte počúva, prestaneme a použijeme, čo už počul
            if (pocuva) {
              if (ticho.current) clearTimeout(ticho.current);
              sr.current?.abort();
            }
            onPouzit({ v: kotolNeznamy ? { ...v, kotol: undefined } : v, pestovatel: pest });
          }}>
          <CheckCircle size={30} weight="duotone" /> Áno, vyplniť
        </button>
        <p className="muted small">Skontrolujte údaje. Vyplnia sa až po kliknutí na Áno, vyplniť. Hlas rozpoznáva prehliadač, preto treba internet.</p>
      </div>
    </div>
  );
}
