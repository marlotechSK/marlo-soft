import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Calculator, CalendarDots, CashRegister, ChartBar, ClipboardText, ClockCounterClockwise, CloudArrowUp, FileText, Fire, MagnifyingGlass, Package, Printer, Users } from '@phosphor-icons/react';
import { useState } from 'react';
import { db, dnes, getMeta, type Termin } from '../lib/db';
import { OverenieTerminu } from '../ui/OverenieTerminu';
import { datumSlovom, Topbar, useKlavesy } from '../ui/common';
import { useSync } from '../ui/common';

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
        <h1>{pozdrav}. Čo idete robiť?</h1>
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
          <span className="muted">{datumSlovom(dnes())}</span>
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
                <div className="meno">{t.meno}</div>
                <div className="muted">
                  {[t.ovocie && t.ovocie.toLowerCase() + ' kvas', t.kvasL && t.kvasL + ' litrov', 'Kotol ' + t.kotol].filter(Boolean).join(', ')}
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

        <h2>Viac</h2>
        <div className="grid4">
          <Link className="btn big" to="/zakazky">
            <Package size={30} weight="duotone" /> Zákazky
          </Link>
          <Link className="btn big" to="/pokladna">
            <CashRegister size={30} weight="duotone" /> Pokladňa
          </Link>
          <Link className="btn big" to="/alcocalc">
            <Calculator size={30} weight="duotone" /> AlcoCalc
          </Link>
          <Link className="btn big" to="/terminy">
            <CalendarDots size={30} weight="duotone" /> Termíny
          </Link>
          <Link className="btn big" to="/pestovatelia">
            <Users size={30} weight="duotone" /> Pestovatelia
          </Link>
          {majitel && (
            <Link className="btn big" to="/colny-urad">
              <FileText size={30} weight="duotone" /> Colný úrad
            </Link>
          )}
          {majitel && (
            <Link className="btn big" to="/prehlady">
              <ChartBar size={30} weight="duotone" /> Prehľady
            </Link>
          )}
          {majitel && (
            <Link className="btn big" to="/historia">
              <ClockCounterClockwise size={30} weight="duotone" /> História
            </Link>
          )}
          <Link className="btn big" to="/zaloha">
            <CloudArrowUp size={30} weight="duotone" /> Záloha
          </Link>
        </div>
      </main>
      {overit && <OverenieTerminu termin={overit} onZavriet={() => setOverit(null)} />}
    </>
  );
}
