import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bank, CheckCircle, CreditCard, FileXls, Fire, House, MagnifyingGlass, Money, Printer } from '@phosphor-icons/react';
import { db, dnes, uloz, type Palenie, type SposobPlatby } from '../lib/db';
import { cislo, citajCislo, eur } from '../lib/calc';
import { odoberPalenieZoZakazky, SPOSOBY, uhradaPalenia, uhradaZakazky, zapisPlatbu } from '../lib/zakazky';
import { exportDoExcelu } from '../lib/backup';
import { datumKratko, datumSlovom, Dialog, Topbar, useNastavenia } from '../ui/common';

export function DokladNaTlac({ p }: { p: Palenie }) {
  const nast = useNastavenia();
  const pest = useLiveQuery(() => db.pestovatelia.get(p.pestovatelId), [p.pestovatelId]);
  const f = nast.firma;
  const r = p.rozpis;
  return (
    <div className="doklad">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20 }}>
        <div>
          <b style={{ fontSize: '13pt' }}>{f.nazov}</b>
          <br />
          {f.adresa}
          <br />
          {f.ico && <>IČO: {f.ico} </>}
          {f.dic && <>DIČ: {f.dic} </>}
          {f.icDph && <>IČ DPH: {f.icDph}</>}
          {f.cisloPovolenia && (
            <>
              <br />
              Povolenie: {f.cisloPovolenia}
            </>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <h1>Doklad o pálení</h1>
          <b>č. {p.cislo}</b>
          <br />
          {datumKratko(p.datum)} {p.cas}, kotol {p.kotol}
        </div>
      </div>
      {p.stav === 'stornovane' && <h2 style={{ color: '#b3261e' }}>STORNOVANÉ: {p.stornoDovod}</h2>}
      <table>
        <tbody>
          <tr>
            <th style={{ width: '35%' }}>Pestovateľ</th>
            <td>{p.menoPestovatela}</td>
          </tr>
          {pest && (
            <>
              <tr>
                <th>Adresa</th>
                <td>
                  {pest.ulica} {pest.cisloDomu}, {pest.psc} {pest.obec}
                </td>
              </tr>
              <tr>
                <th>Dátum narodenia / číslo OP</th>
                <td>
                  {pest.datumNarodenia ? datumKratko(pest.datumNarodenia) : ''} {pest.cisloOP ? ' / ' + pest.cisloOP : ''}
                </td>
              </tr>
            </>
          )}
          <tr>
            <th>Ovocie, kvas</th>
            <td>
              {p.ovocie}, {cislo(p.kvasL, 0)} l
            </td>
          </tr>
          <tr>
            <th>Počítadlo pred / po</th>
            <td>
              {cislo(p.pocitadloPred ?? 0, 1)} / {cislo(p.pocitadloPo, 1)} l, destilát {cislo(p.litre, 1)} l
            </td>
          </tr>
          <tr>
            <th>Liehovitosť</th>
            <td>
              nameraná {cislo(p.liehNamerany, 1)} % pri {cislo(p.teplota, 1)} °C, pri 20 °C {cislo(p.lieh20, 2)} %
            </td>
          </tr>
          <tr>
            <th>Absolútny alkohol</th>
            <td>
              <b>{cislo(p.la)} l a.</b> (znížená sadzba {cislo(p.znizena)} l a., plná sadzba {cislo(p.plna)} l a.)
            </td>
          </tr>
          <tr>
            <th>Výrobné obdobie</th>
            <td>
              {p.obdobie}, domácnosť pred pálením {cislo(p.uzVyrobeneLA)} l a.
              {p.inePaleniceLA > 0 ? ` (z toho v iných páleniciach ${cislo(p.inePaleniceLA)} l a.)` : ''}
            </td>
          </tr>
        </tbody>
      </table>
      <table>
        <thead>
          <tr>
            <th>Položka</th>
            <th style={{ textAlign: 'right' }}>Suma</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              Spotrebná daň, znížená sadzba {cislo(p.znizena)} l a. × {eur(p.sadzby.znizenaZaHl)}/hl a.
            </td>
            <td className="cis">{eur(r.danZnizena)}</td>
          </tr>
          {p.plna > 0 && (
            <tr>
              <td>
                Spotrebná daň, plná sadzba {cislo(p.plna)} l a. × {eur(p.sadzby.plnaZaHl)}/hl a.
              </td>
              <td className="cis">{eur(r.danPlna)}</td>
            </tr>
          )}
          <tr>
            <td>
              Služba pálenia {cislo(p.la)} l a. × {eur(p.cennik.cenaPaleniaZaLA)}
            </td>
            <td className="cis">{eur(r.sluzba)}</td>
          </tr>
          {r.zlava > 0 && (
            <tr>
              <td>Zľava {cislo(p.zlavaPct, 0)} %</td>
              <td className="cis">−{eur(r.zlava)}</td>
            </tr>
          )}
          {p.drevo && (
            <tr>
              <td>Drevo</td>
              <td className="cis">{eur(r.drevo)}</td>
            </tr>
          )}
          {p.odpad && (
            <tr>
              <td>Odpad</td>
              <td className="cis">{eur(r.odpad)}</td>
            </tr>
          )}
          <tr>
            <td>
              Služby bez DPH {eur(r.sluzbyBezDph)}, DPH {cislo(p.cennik.dphPct, 0)} %
            </td>
            <td className="cis">{eur(r.dph)}</td>
          </tr>
          <tr>
            <th>Spolu na úhradu</th>
            <th style={{ textAlign: 'right', fontSize: '14pt' }}>{eur(r.spolu)}</th>
          </tr>
        </tbody>
      </table>
      <div className="podpisy">
        <div>Pestovateľ</div>
        <div>Za pálenicu: {p.obsluha}</div>
      </div>
    </div>
  );
}

/** Úhrada pálenia: stav a rýchle tlačidlá na prijatie platby. */
function Uhrada({ p }: { p: Palenie }) {
  const u = useLiveQuery(async () => {
    const vlastna = await uhradaPalenia(p);
    // Pálenie zo zákazky môže byť zaplatené aj naraz za celú zákazku.
    if (p.zakazkaId && vlastna.zostava > 0) {
      const z = await db.zakazky.get(p.zakazkaId);
      if (z && (await uhradaZakazky(z)).zostava <= 0) return { ...vlastna, zostava: 0, zaplatene: vlastna.naUhradu };
    }
    return vlastna;
  }, [p.id, p.upd]);
  const [vlastna, setVlastna] = useState<string | null>(null);
  if (!u) return null;
  const prijmi = (sposob: SposobPlatby, suma = u.zostava) =>
    zapisPlatbu({ suma, sposob, popis: `Doklad ${p.cislo}, ${p.menoPestovatela}`, palenieId: p.id, zakazkaId: p.zakazkaId });
  if (u.zostava <= 0)
    return (
      <div className="oznam ok netlacit">
        <CheckCircle size={30} weight="duotone" /> Zaplatené {eur(u.zaplatene)}.
      </div>
    );
  return (
    <div className="card stack netlacit">
      <div className="between">
        <h2>Platba</h2>
        <span>
          {u.zaplatene > 0 && <span className="muted">zaplatené {eur(u.zaplatene)}, </span>}
          zostáva <b style={{ fontSize: '1.6rem' }}>{eur(u.zostava)}</b>
        </span>
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn acc big" onClick={() => prijmi('hotovost')}>
          <Money size={30} weight="duotone" /> Zaplatil v hotovosti
        </button>
        <button className="btn big" onClick={() => prijmi('karta')}>
          <CreditCard size={30} weight="duotone" /> Kartou
        </button>
        <button className="btn big" onClick={() => prijmi('prevod')}>
          <Bank size={30} weight="duotone" /> Prevodom
        </button>
        <button className="btn big" onClick={() => setVlastna(String(u.zostava).replace('.', ','))}>
          Časť sumy
        </button>
      </div>
      <p className="muted small">Ak zaplatí neskôr, nechajte tak. Doklad ostane v Pokladni medzi nezaplatenými.</p>
      {vlastna != null && (
        <Dialog nadpis="Zaplatená časť sumy" varovanie={false}>
          <label className="pole">
            Suma
            <div className="vstup">
              <input autoFocus inputMode="decimal" value={vlastna} onChange={(e) => setVlastna(e.target.value)} />
              <span className="jednotka">€</span>
            </div>
          </label>
          <div className="row">
            {(['hotovost', 'karta', 'prevod'] as SposobPlatby[]).map((sp) => (
              <button
                key={sp}
                className="btn prim big grow"
                disabled={!(citajCislo(vlastna) > 0)}
                onClick={async () => {
                  await prijmi(sp, citajCislo(vlastna));
                  setVlastna(null);
                }}
              >
                {SPOSOBY[sp]}
              </button>
            ))}
          </div>
          <button className="btn wide" onClick={() => setVlastna(null)}>
            Zrušiť
          </button>
        </Dialog>
      )}
    </div>
  );
}

export function Doklad() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const p = useLiveQuery(() => db.palenia.get(id!), [id]);
  const [storno, setStorno] = useState(false);
  const [dovod, setDovod] = useState('');
  const novy = params.get('novy') === '1';
  useEffect(() => {
    if (p && params.get('tlac') === '1') {
      const t = setTimeout(() => window.print(), 400);
      nav('/doklad/' + p.id + (novy ? '?novy=1' : ''), { replace: true });
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id]);
  if (!p) return <Topbar title="Doklad" />;
  return (
    <div className="app">
      <Topbar title={'Doklad ' + p.cislo} />
      <main className="obsah">
        {novy && (
          <div className="oznam ok netlacit">
            <CheckCircle size={40} weight="duotone" />
            <div>
              <h2 style={{ color: 'var(--ok)' }}>Hotovo. Pálenie je uložené.</h2>
              Na úhradu {eur(p.rozpis.spolu)}.
            </div>
          </div>
        )}
        <div className="row netlacit">
          <button className="btn acc big" onClick={() => window.print()}>
            <Printer size={30} weight="duotone" /> Vytlačiť
          </button>
          {novy && (
            <button className="btn big" onClick={() => nav('/palenie/1', { replace: true })}>
              <Fire size={30} weight="duotone" /> Ďalšie pálenie
            </button>
          )}
          <button className="btn big" onClick={() => nav('/')}>
            <House size={30} weight="duotone" /> Domov
          </button>
          <div className="grow" />
          {p.stav !== 'stornovane' && (
            <button className="btn danger" onClick={() => setStorno(true)}>
              Stornovať
            </button>
          )}
        </div>
        {p.stav !== 'stornovane' && <Uhrada p={p} />}
        <DokladNaTlac p={p} />
      </main>
      {storno && (
        <Dialog nadpis="Stornovať doklad?">
          <p>Doklad {p.cislo} zostane v evidencii označený ako stornovaný. Správne pálenie potom zapíšete znova ako nové.</p>
          <label className="pole">
            Dôvod storna
            <div className="vstup">
              <input autoFocus className="malo" value={dovod} onChange={(e) => setDovod(e.target.value)} />
            </div>
          </label>
          <button
            className="btn prim big wide"
            disabled={!dovod.trim()}
            onClick={async () => {
              await uloz('palenia', { ...p, stav: 'stornovane', stornoDovod: dovod.trim() }, { akcia: 'storno', popis: `${p.cislo}: ${dovod.trim()}` });
              await odoberPalenieZoZakazky(p);
              setStorno(false);
            }}
          >
            Áno, stornovať
          </button>
          <button className="btn wide" onClick={() => setStorno(false)}>
            Nie, nechať tak
          </button>
        </Dialog>
      )}
    </div>
  );
}

export function ZoznamDokladov({ den }: { den?: boolean }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [datum, setDatum] = useState(dnes());
  const vsetky = useLiveQuery(() => db.palenia.orderBy('upd').reverse().filter((p) => !p.del).toArray(), [], []);
  const zoz = den
    ? vsetky.filter((p) => p.datum === datum)
    : vsetky.filter((p) => !q || (p.cislo + ' ' + p.menoPestovatela).toLowerCase().includes(q.toLowerCase())).slice(0, 100);
  const platne = zoz.filter((p) => p.stav !== 'stornovane');
  const sum = (f: (p: Palenie) => number) => platne.reduce((s, p) => s + f(p), 0);
  return (
    <>
      <Topbar title={den ? 'Prehľad za deň' : 'Vytlačiť znova'} />
      <main className="obsah">
        {den ? (
          <div className="between">
            <h2>{datumSlovom(datum)}</h2>
            <div className="row">
              <div className="vstup">
                <input type="date" className="malo" value={datum} onChange={(e) => setDatum(e.target.value || dnes())} />
              </div>
              <button className="btn" onClick={() => exportDoExcelu()}>
                <FileXls size={28} weight="duotone" /> Do Excelu
              </button>
              <button className="btn" onClick={() => window.print()}>
                <Printer size={28} weight="duotone" /> Vytlačiť
              </button>
            </div>
          </div>
        ) : (
          <div className="vstup aktivny">
            <MagnifyingGlass size={30} weight="duotone" />
            <input autoFocus placeholder="Číslo dokladu alebo meno" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
        {den && (
          <div className="grid4">
            <div className="udaj">
              <div className="n">Pálení</div>
              <div className="h">{platne.length}</div>
            </div>
            <div className="udaj">
              <div className="n">Absolútny alkohol</div>
              <div className="h">{cislo(sum((p) => p.la))} l a.</div>
            </div>
            <div className="udaj">
              <div className="n">Spotrebná daň</div>
              <div className="h">{eur(sum((p) => p.rozpis.danSpolu))}</div>
            </div>
            <div className="udaj acc">
              <div className="n">Tržba spolu</div>
              <div className="h">{eur(sum((p) => p.rozpis.spolu))}</div>
            </div>
          </div>
        )}
        <div className="card flush">
          <table className="tab">
            <thead>
              <tr>
                <th>Doklad</th>
                <th>{den ? 'Čas' : 'Dátum'}</th>
                <th>Pestovateľ</th>
                <th>Ovocie</th>
                <th className="cis">l a.</th>
                <th className="cis">Daň</th>
                <th className="cis">Spolu</th>
              </tr>
            </thead>
            <tbody>
              {zoz.map((p) => (
                <tr key={p.id} className="klik" onClick={() => nav('/doklad/' + p.id)}>
                  <td>
                    {p.cislo} {p.stav === 'stornovane' && <span className="chip err">storno</span>}
                  </td>
                  <td>{den ? p.cas : datumKratko(p.datum)}</td>
                  <td>{p.menoPestovatela}</td>
                  <td>{p.ovocie}</td>
                  <td className="cis">{cislo(p.la)}</td>
                  <td className="cis">{eur(p.rozpis.danSpolu)}</td>
                  <td className="cis">{eur(p.rozpis.spolu)}</td>
                </tr>
              ))}
              {zoz.length === 0 && (
                <tr>
                  <td colSpan={7} className="prazdne">
                    {den ? 'V tento deň sa nepálilo.' : 'Žiadne doklady.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
