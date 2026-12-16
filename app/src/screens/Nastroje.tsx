// AlcoCalc (prepočet na 20 °C, riedenie) a história zmien.
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { MagnifyingGlass } from '@phosphor-icons/react';
import { db, dnes } from '../lib/db';
import { cislo, citajCislo, eur, litreAlkoholu, prepocetNa20, riedenie, rozdelLimit, sadzbyKDatumu, vypocitajCenu } from '../lib/calc';
import { datumKratko, Topbar, useNastavenia } from '../ui/common';

function Vstup({ label, value, onChange, jednotka, placeholder }: { label: string; value: string; onChange: (v: string) => void; jednotka: string; placeholder?: string }) {
  return (
    <label className="pole">
      {label}
      <div className="vstup">
        <input inputMode="decimal" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        <span className="jednotka">{jednotka}</span>
      </div>
    </label>
  );
}

function Vysledok({ label, hodnota, velky }: { label: string; hodnota: string; velky?: boolean }) {
  return (
    <div className="card" style={{ background: 'var(--chip)', boxShadow: 'none' }}>
      <span className="muted small">{label}</span>
      <br />
      <b style={{ fontSize: velky ? '2.2rem' : '1.6rem' }}>{hodnota}</b>
    </div>
  );
}

export function AlcoCalc() {
  const nast = useNastavenia();
  const [lieh, setLieh] = useState('');
  const [tep, setTep] = useState('');
  const [litre, setLitre] = useState('');
  const [ciel, setCiel] = useState('');
  const [rLitre, setRLitre] = useState('');
  const [rPct, setRPct] = useState('');

  const v = useMemo(() => {
    const p20 = prepocetNa20(citajCislo(lieh), citajCislo(tep));
    const l = citajCislo(litre);
    const la = p20 != null && l > 0 ? litreAlkoholu(l, p20) : null;
    const sadzby = sadzbyKDatumu(nast.sadzby, dnes());
    const lim = la != null ? rozdelLimit(la, 0) : null;
    const cena = la != null && lim && sadzby ? vypocitajCenu({ la, znizena: lim.znizena, plna: lim.plna, sadzby, cennik: nast.cennik, zlavaPct: 0, drevo: false, odpad: false }) : null;
    return { p20, la, cena };
  }, [lieh, tep, litre, nast]);

  // Riedenie: ak nie sú zadané vlastné hodnoty, vezme výsledok prepočtu vľavo.
  const zdrojL = citajCislo(rLitre) > 0 ? citajCislo(rLitre) : citajCislo(litre);
  const zdrojP = citajCislo(rPct) > 0 ? citajCislo(rPct) : (v.p20 ?? NaN);
  const r = riedenie(zdrojL, zdrojP, citajCislo(ciel));
  const mimo = lieh !== '' && tep !== '' && v.p20 == null;

  return (
    <>
      <Topbar title="AlcoCalc a riedenie" />
      <main className="obsah">
        <div className="grid2" style={{ alignItems: 'start' }}>
          <div className="card stack">
            <h2>Prepočet na 20 °C</h2>
            <div className="grid2">
              <Vstup label="Liehomer ukazuje" jednotka="%" value={lieh} onChange={setLieh} placeholder="napr. 52,4" />
              <Vstup label="Teplota destilátu" jednotka="°C" value={tep} onChange={setTep} placeholder="napr. 16,5" />
              <Vstup label="Litre destilátu" jednotka="l" value={litre} onChange={setLitre} placeholder="napr. 10" />
            </div>
            {mimo && <div className="oznam warn">Hodnoty sú mimo tabuľky (0 až 100 %, 0 až 30 °C).</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
              <Vysledok label="Sila pri 20 °C" hodnota={v.p20 != null ? `${cislo(v.p20, 1)} %` : '–'} velky />
              <Vysledok label="Litre absolútneho alkoholu" hodnota={v.la != null ? `${cislo(v.la)} l a.` : '–'} />
              <Vysledok label="Daň + služba (znížená sadzba)" hodnota={v.cena ? eur(v.cena.spolu) : '–'} />
            </div>
            <p className="muted small">Rovnaká tabuľka ako pri pálení. Cena je orientačná, bez zohľadnenia limitu 43 l a. domácnosti.</p>
          </div>
          <div className="card stack">
            <h2>Riedenie vodou</h2>
            <Vstup label="Na koľko % riediť" jednotka="%" value={ciel} onChange={setCiel} placeholder="napr. 50" />
            <div className="grid2">
              <Vstup label="Litre (inak z prepočtu)" jednotka="l" value={rLitre} onChange={setRLitre} placeholder={litre || 'litre'} />
              <Vstup label="Sila pri 20 °C (inak z prepočtu)" jednotka="%" value={rPct} onChange={setRPct} placeholder={v.p20 != null ? cislo(v.p20, 1) : '%'} />
            </div>
            {r ? (
              <>
                <Vysledok label="Pridať vody" hodnota={`${cislo(r.voda)} l`} velky />
                <Vysledok label="Spolu po zriedení (približne)" hodnota={`${cislo(r.spolu)} l`} />
                <p className="muted small">
                  Po zmiešaní sa objem trochu zmenší, takže sila vyjde o kúsok vyššia. Dolievajte vodu postupne a nakoniec premerajte liehomerom.
                </p>
              </>
            ) : (
              <div className="oznam warn">
                {citajCislo(ciel) > 0 && zdrojP > 0 && citajCislo(ciel) >= zdrojP ? 'Cieľová sila musí byť nižšia ako súčasná.' : 'Zadajte cieľovú silu a vľavo urobte prepočet (alebo zadajte litre a silu sem).'}
              </div>
            )}
          </div>
        </div>
      </main>
    </>
  );
}

export function Historia() {
  const [q, setQ] = useState('');
  const [od, setOd] = useState('');
  const zaznamy = useLiveQuery(() => db.historia.orderBy('cas').reverse().limit(3000).toArray(), [], []);
  const t = q.trim().toLowerCase();
  const zoz = zaznamy.filter((h) => (!od || h.cas.slice(0, 10) >= od) && (!t || `${h.akcia} ${h.popis} ${h.kto}`.toLowerCase().includes(t))).slice(0, 300);
  return (
    <>
      <Topbar title="História zmien" />
      <main className="obsah">
        <div className="row">
          <div className="vstup grow">
            <MagnifyingGlass size={28} weight="duotone" />
            <input placeholder="Hľadať meno, doklad, kto to urobil" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <label className="pole" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            Od
            <div className="vstup">
              <input type="date" className="malo" value={od} onChange={(e) => setOd(e.target.value)} />
            </div>
          </label>
        </div>
        <div className="card flush">
          {zoz.length === 0 && <div className="prazdne">Nič sa nenašlo.</div>}
          {zoz.map((h) => (
            <div className="riadok" key={h.id}>
              <div style={{ width: 150 }} className="muted">
                {datumKratko(h.cas.slice(0, 10))} {new Date(h.cas).toLocaleTimeString('sk-SK', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div className="grow">
                <div className="meno">{h.akcia}</div>
                <div className="muted small">{h.popis}</div>
              </div>
              <span className="chip">{h.kto}</span>
            </div>
          ))}
        </div>
        <p className="muted small">Zobrazuje sa posledných 300 zmien podľa filtra. Záznamy sa nedajú upraviť ani zmazať.</p>
      </main>
    </>
  );
}
