import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Calculator, CalendarDots, CashRegister, ChartBar, ClipboardText, ClockCounterClockwise, CloudArrowUp, FileText, Fire, Globe, MagnifyingGlass, Package, Printer, Users } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { cislo, eur } from '../lib/calc';
import { UkazkaPruh } from '../ui/Ukazka';
import { db, dnes, getMeta, type Termin } from '../lib/db';
import { OverenieTerminu } from '../ui/OverenieTerminu';
import { datumSlovom, Topbar, useKlavesy } from '../ui/common';
import { useSync } from '../ui/common';

function Dlazdica({ to, ikona, nazov, popis }: { to: string; ikona: ReactNode; nazov: string; popis: string }) {
  return (
    <Link className="dlazdica" to={to}>
      <span className="dlazdica-ikona">{ikona}</span>
      <span className="dlazdica-text">
        <b>{nazov}</b>
        <span>{popis}</span>
      </span>
    </Link>
  );
}

/** Dnešné čísla na prvý pohľad. */
function DnesPrehlad() {
  const d = useLiveQuery(async () => {
    const pal = (await db.palenia.where('datum').equals(dnes()).toArray()).filter((p) => !p.del && p.stav !== 'stornovane');
    const pl = (await db.platby.where('datum').equals(dnes()).toArray()).filter((x) => !x.del);
    return {
      pocet: pal.length,
      la: pal.reduce((a, p) => a + p.la, 0),
      trzba: pl.reduce((a, x) => a + x.suma, 0),
    };
  }, [], { pocet: 0, la: 0, trzba: 0 });
  return (
    <div className="dnes">
      <div className="dnes-polozka"><span>Pálení dnes</span><b>{d.pocet}</b></div>
      <div className="dnes-polozka"><span>Čistý alkohol</span><b>{cislo(d.la, 1)} l a.</b></div>
      <div className="dnes-polozka"><span>V pokladni dnes</span><b>{eur(d.trzba)}</b></div>
    </div>
  );
}

export function Domov() {
  const nav = useNavigate();
  const [overit, setOverit] = useState<Termin | null>(null);
  const s = useSync();
  const cakaZakaziek = useLiveQuery(async () => (await db.zakazky.where('stav').anyOf('caka', 'hotova').toArray()).filter((z) => !z.del), [], []);
  const terminy = useLiveQuery(async () => (await db.terminy.where('datum').equals(dnes()).toArray()).filter((t) => !t.del && t.stav !== 'zrusene').sort((a, b) => a.cas.localeCompare(b.cas)), [], []);
  const vytlacitZnova = async () => {
    const id = await getMeta<string | null>('posledny-doklad', null);
    nav(id ? '/doklad/' + id : '/doklady');
  };
  useKlavesy({ '1': () => nav('/palenie/1'), '2': () => nav('/pestovatelia'), '3': vytlacitZnova, '4': () => nav('/den') });
  const hodina = new Date().getHours();
  const pozdrav = hodina < 10 ? 'Dobré ráno' : hodina < 18 ? 'Dobrý deň' : 'Dobrý večer';
  const majitel = s?.rola === 'majitel' || s?.rola === 'uctovnicka';
  return (
    <>
      <Topbar domov={false} />
      <main className="obsah">
        <UkazkaPruh />
        <div className="uvod">
          <div>
            <p className="muted uvod-datum">{datumSlovom(dnes())}</p>
            <h1>{pozdrav}. Čo idete robiť?</h1>
          </div>
          <DnesPrehlad />
        </div>
        <div className="volby">
          <Link to="/palenie/1" className="volba hlavna" onClick={() => sessionStorage.removeItem('palenie')}>
            <Fire className="ikona" size={84} weight="duotone" />
            <div>
              <b>Nové pálenie</b>
              <span>Zapísať a vytlačiť doklad</span>
            </div>
            <div className="cislo">1</div>
          </Link>
          <Link to="/pestovatelia" className="volba">
            <MagnifyingGlass className="ikona" size={84} weight="duotone" />
            <div>
              <b>Nájsť pestovateľa</b>
              <span>Podľa priezviska</span>
            </div>
            <div className="cislo">2</div>
          </Link>
          <button className="volba" onClick={vytlacitZnova}>
            <Printer className="ikona" size={84} weight="duotone" />
            <div>
              <b>Vytlačiť znova</b>
              <span>Posledný doklad</span>
            </div>
            <div className="cislo">3</div>
          </button>
          <Link to="/den" className="volba">
            <ClipboardText className="ikona" size={84} weight="duotone" />
            <div>
              <b>Prehľad za deň</b>
              <span>Pre účtovníčku a colníka</span>
            </div>
            <div className="cislo">4</div>
          </Link>
        </div>

        <div className="between">
          <h2>Dnes na rade</h2>
          <Link to="/terminy" className="btn small">
            <CalendarDots size={22} weight="duotone" /> Všetky termíny
          </Link>
        </div>
        <div className="card flush">
          {terminy.length === 0 && (
            <div className="prazdne">
              Na dnes nie je nikto objednaný. <Link to="/terminy">Otvoriť termíny</Link>
            </div>
          )}
          {terminy.map((t, i) => (
            <div className="riadok" key={t.id}>
              <div className="cas">{t.cas}</div>
              <div className="grow">
                <div className="meno">
                  {t.meno} {t.zdroj === 'web' && <span className="chip acc mini"><Globe size={18} weight="duotone" /> z webu</span>}
                </div>
                <div className="muted">
                  {[t.ovocie && t.ovocie.toLowerCase() + ' kvas', t.kvasL && t.kvasL + ' litrov', 'kotol ' + t.kotol, t.obec].filter(Boolean).join(', ')}
                </div>
              </div>
              {t.stav === 'hotovo' ? (
                <span className="chip ok">Hotovo</span>
              ) : i === terminy.findIndex((x) => x.stav === 'caka') ? (
                <button className="btn prim" onClick={() => setOverit(t)}>
                  <Fire size={28} weight="duotone" /> Začať pálenie
                </button>
              ) : (
                <span className="chip">Čaká</span>
              )}
            </div>
          ))}
        </div>

        {cakaZakaziek.length > 0 && (
          <Link to="/zakazky" className="card between" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <Package size={40} weight="duotone" />
              <span>
                <b style={{ fontSize: '1.3rem' }}>Prijaté kvasy</b>
                <br />
                <span className="muted">
                  {cakaZakaziek.filter((z) => z.stav === 'caka').length} čaká na pálenie, {cakaZakaziek.filter((z) => z.stav === 'hotova').length} na odovzdanie
                </span>
              </span>
            </span>
            <span className="btn prim">Otvoriť</span>
          </Link>
        )}

        <h2>Ďalšie možnosti</h2>
        <div className="dlazdice">
          <Dlazdica to="/zakazky" ikona={<Package size={32} weight="duotone" />} nazov="Zákazky" popis="Prijatý kvas na uskladnenie" />
          <Dlazdica to="/pokladna" ikona={<CashRegister size={32} weight="duotone" />} nazov="Pokladňa" popis="Platby a nezaplatené doklady" />
          <Dlazdica to="/terminy" ikona={<CalendarDots size={32} weight="duotone" />} nazov="Termíny" popis="Objednávky a online rezervácia" />
          <Dlazdica to="/pestovatelia" ikona={<Users size={32} weight="duotone" />} nazov="Pestovatelia" popis="Zoznam a limity domácností" />
          <Dlazdica to="/alcocalc" ikona={<Calculator size={32} weight="duotone" />} nazov="AlcoCalc" popis="Riedenie a prepočty liehu" />
          {majitel && <Dlazdica to="/colny-urad" ikona={<FileText size={32} weight="duotone" />} nazov="Colný úrad" popis="Mesačné hlásenie" />}
          {majitel && <Dlazdica to="/prehlady" ikona={<ChartBar size={32} weight="duotone" />} nazov="Prehľady" popis="Tržby, litre, kotly" />}
          {majitel && <Dlazdica to="/historia" ikona={<ClockCounterClockwise size={32} weight="duotone" />} nazov="História" popis="Kto čo kedy zmenil" />}
          <Dlazdica to="/zaloha" ikona={<CloudArrowUp size={32} weight="duotone" />} nazov="Záloha" popis="Záloha, obnova, Excel" />
        </div>
      </main>
      {overit && <OverenieTerminu termin={overit} onZavriet={() => setOverit(null)} />}
    </>
  );
}
