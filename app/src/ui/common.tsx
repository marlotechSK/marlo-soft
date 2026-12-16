import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowsClockwise,
  CheckCircle,
  CloudSlash,
  Gear,
  House,
  Lightbulb,
  Phone,
  PlayCircle,
  Question,
  Warning,
  X,
} from '@phosphor-icons/react';
import { nacitajNastavenia, PREDVOLENE, type NastaveniaApp } from '../lib/db';
import { odoberajStav, synchronizuj, type StavSync } from '../lib/sync';
import { pomocPre } from '../lib/pomoc';

export function useNastavenia(): NastaveniaApp {
  return useLiveQuery(nacitajNastavenia, [], PREDVOLENE) ?? PREDVOLENE;
}

export function useSync(): StavSync {
  const [s, setS] = useState<StavSync | null>(null);
  useEffect(() => odoberajStav(setS), []);
  return s!;
}

export function StavUlozenia() {
  const s = useSync();
  if (!s) return null;
  if (s.rezim !== 'server') {
    return (
      <span className="chip ok" title="Údaje sú uložené v tomto zariadení">
        <CheckCircle size={22} weight="duotone" /> <span className="txt">Uložené</span>
      </span>
    );
  }
  if (s.odosiela || (s.cakajuce > 0 && s.online && !s.chyba)) {
    return (
      <span className="chip">
        <ArrowsClockwise size={22} weight="duotone" /> <span className="txt">Ukladá sa…</span>
      </span>
    );
  }
  if (s.cakajuce > 0) {
    return (
      <button className="chip warn" onClick={() => synchronizuj()} title={s.chyba || 'Zmeny sa odošlú, keď bude internet'}>
        <CloudSlash size={22} weight="duotone" /> <span className="txt">Čaká na internet ({s.cakajuce})</span>
      </button>
    );
  }
  return (
    <span className="chip ok" title={s.posledna ? 'Naposledy synchronizované ' + new Date(s.posledna).toLocaleTimeString('sk-SK') : ''}>
      <CheckCircle size={22} weight="duotone" /> <span className="txt">Uložené</span>
    </span>
  );
}

// ---------- Pomoc ----------
const PomocCtx = createContext<{ otvor: () => void }>({ otvor: () => {} });
export const usePomoc = () => useContext(PomocCtx);

export function PomocProvider({ children }: { children: ReactNode }) {
  const [otvorene, setOtvorene] = useState(false);
  const loc = useLocation();
  const nast = useNastavenia();
  const p = pomocPre(loc.pathname);
  useEffect(() => setOtvorene(false), [loc.pathname]);
  return (
    <PomocCtx.Provider value={{ otvor: () => setOtvorene(true) }}>
      {children}
      {otvorene && (
        <>
          <div className="scrim" onClick={() => setOtvorene(false)} />
          <aside className="panel" role="dialog" aria-label="Pomoc">
            <div className="between">
              <h2 style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <Question size={36} weight="duotone" color="var(--acc)" /> Pomoc: {p.nadpis}
              </h2>
              <button className="btn small" onClick={() => setOtvorene(false)}>
                <X size={22} /> Zavrieť
              </button>
            </div>
            {p.kroky.map(([t, s], i) => (
              <div className="krokPomoci" key={i}>
                <div className="n">{i + 1}</div>
                <div className="stack" style={{ gap: 4 }}>
                  <b style={{ fontSize: '1.2rem' }}>{t}</b>
                  <span className="muted">{s}</span>
                </div>
              </div>
            ))}
            <button className="btn" disabled title="Videá pribudnú v ďalšej verzii">
              <PlayCircle size={28} weight="duotone" /> Krátke video (pripravujeme)
            </button>
            {p.tip && (
              <div style={{ display: 'flex', gap: 10 }} className="muted">
                <Lightbulb size={26} weight="duotone" color="var(--acc)" style={{ flex: 'none' }} /> {p.tip}
              </div>
            )}
            <div style={{ flex: 1 }} />
            {nast.podpora.telefon ? (
              <a className="btn acc big wide" href={'tel:' + nast.podpora.telefon.replace(/\s/g, '')}>
                <Phone size={32} weight="duotone" /> Zavolať podporu
              </a>
            ) : (
              <p className="muted">Číslo na podporu doplníte v Nastaveniach.</p>
            )}
            <p className="muted">
              {nast.podpora.telefon} {nast.podpora.hodiny}
            </p>
          </aside>
        </>
      )}
    </PomocCtx.Provider>
  );
}

// ---------- Horná lišta ----------
export function Topbar({ title, domov = true, children }: { title?: ReactNode; domov?: boolean; children?: ReactNode }) {
  const { otvor } = usePomoc();
  const nast = useNastavenia();
  return (
    <header className="topbar">
      <div className="l">
        {domov ? (
          <Link className="btn" to="/">
            <House size={28} weight="duotone" /> <span className="txt">Domov</span>
          </Link>
        ) : (
          <div className="brand">
            <b>Marlo-Soft</b>
            <span>{nast.firma.prevadzka}</span>
          </div>
        )}
        {title && <div className="title">{title}</div>}
      </div>
      <div className="r">
        {children}
        <StavUlozenia />
        <button className="btn" onClick={otvor}>
          <Question size={28} weight="duotone" /> <span className="txt">Pomoc</span>
        </button>
        <Link className="btn" to="/nastavenia">
          <Gear size={28} weight="duotone" /> <span className="txt">Nastavenia</span>
        </Link>
      </div>
    </header>
  );
}

// ---------- Dialóg ----------
export function Dialog({ nadpis, children, varovanie = true }: { nadpis: string; children: ReactNode; varovanie?: boolean }) {
  return (
    <div className="scrim">
      <div className="dialog" role="alertdialog" aria-label={nadpis}>
        {varovanie ? (
          <div className="hlavicka">
            <Warning size={40} weight="duotone" />
            <h2>{nadpis}</h2>
          </div>
        ) : (
          <h2>{nadpis}</h2>
        )}
        {children}
      </div>
    </div>
  );
}

export function useKlavesy(mapa: Record<string, () => void>, aktivne = true) {
  useEffect(() => {
    if (!aktivne) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const f = mapa[e.key];
      if (f) {
        e.preventDefault();
        f();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });
}

export function useSpat() {
  const nav = useNavigate();
  return () => nav(-1);
}

export const DNI = ['Ne', 'Po', 'Ut', 'St', 'Št', 'Pi', 'So'];
export const MESIACE = ['január', 'február', 'marec', 'apríl', 'máj', 'jún', 'júl', 'august', 'september', 'október', 'november', 'december'];
export function datumSlovom(iso: string) {
  const d = new Date(iso + 'T12:00:00');
  const dn = ['nedeľa', 'pondelok', 'utorok', 'streda', 'štvrtok', 'piatok', 'sobota'][d.getDay()];
  return `${dn[0].toUpperCase() + dn.slice(1)} ${d.getDate()}. ${['januára', 'februára', 'marca', 'apríla', 'mája', 'júna', 'júla', 'augusta', 'septembra', 'októbra', 'novembra', 'decembra'][d.getMonth()]} ${d.getFullYear()}`;
}
export function datumKratko(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${Number(d)}. ${Number(m)}. ${y}`;
}
export function isoDatum(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Krátky dôvod, prečo tlačidlo vedľa nejde stlačiť. */
export function Dovod({ text }: { text: string }) {
  if (!text) return <div className="grow" />;
  return (
    <div className="dovod" role="status">
      <Warning size={26} weight="duotone" />
      <span>{text}</span>
    </div>
  );
}
