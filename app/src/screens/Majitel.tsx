// Colný úrad (bod 6), Prehľady (bod 10), Záloha a obnova (bod 9).
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowCounterClockwise,
  CalendarDots,
  CheckCircle,
  Clock,
  CloudArrowUp,
  FileText,
  FileXls,
  Lock,
  Printer,
  TrendDown,
  TrendUp,
  Warning,
} from '@phosphor-icons/react';
import { db, dnes, nazovKotla, teraz, uloz, type Hlasenie, type Palenie } from '../lib/db';
import { cislo, eur, vyrobneObdobie } from '../lib/calc';
import { exportDoExcelu, exportHlasenia, obnovZoZalohy, stiahniZalohu, zalohujLokalne } from '../lib/backup';
import { datumKratko, Dialog, Dovod, MESIACE, Topbar, useNastavenia, useSync } from '../ui/common';

const platne = (p: Palenie) => !p.del && p.stav !== 'stornovane';

// =================== Colný úrad ===================
export function ColnyUrad() {
  const nav = useNavigate();
  const nast = useNastavenia();
  const s = useSync();
  const d = new Date();
  const predvoleny = d.getDate() <= 15 ? new Date(d.getFullYear(), d.getMonth() - 1, 1) : d;
  const [mesiac, setMesiac] = useState(`${predvoleny.getFullYear()}-${String(predvoleny.getMonth() + 1).padStart(2, '0')}`);
  const [tlac, setTlac] = useState(false);
  const palenia = useLiveQuery(async () => (await db.palenia.where('datum').startsWith(mesiac).toArray()).filter((p) => !p.del), [mesiac], []);
  const hlasenie = useLiveQuery(() => db.hlasenia.get(mesiac), [mesiac]);
  const predosle = useLiveQuery(async () => (await db.hlasenia.toArray()).filter((h) => h.uzavrete && h.id !== mesiac).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 4), [mesiac], []);
  const ok = palenia.filter(platne);
  const sum = (f: (p: Palenie) => number) => ok.reduce((a, p) => a + f(p), 0);
  const chyby = palenia.filter((p) => platne(p) && (!p.pestovatelId || !p.la || p.la <= 0));
  const [r, m] = mesiac.split('-').map(Number);
  const nazovMesiaca = `${MESIACE[m - 1]} ${r}`;
  const uzavrete = !!hlasenie?.uzavrete;

  const uzavriet = async () => {
    const h: Hlasenie = { id: mesiac, upd: teraz(), uzavrete: true, datumUzavretia: dnes(), pripravene: hlasenie?.pripravene };
    await uloz('hlasenia', h, { akcia: 'uzavretý mesiac', popis: `Hlásenie ${nazovMesiaca} uzavreté` });
  };
  const pripravit = async () => {
    await uloz('hlasenia', { id: mesiac, upd: teraz(), uzavrete: uzavrete, datumUzavretia: hlasenie?.datumUzavretia, pripravene: dnes() } as Hlasenie);
    setTlac(true);
    setTimeout(() => window.print(), 300);
  };

  if (s && s.rola === 'obsluha') return <><Topbar title="Colný úrad" /><main className="obsah"><div className="oznam warn">Hlásenie pripravuje majiteľ alebo účtovníčka.</div></main></>;

  return (
    <>
      <Topbar title="Colný úrad" />
      <main className="obsah">
        <div className="between netlacit">
          <div>
            <h1>Mesačné hlásenie: {nazovMesiaca}</h1>
            <p className="muted">Všetko sa vyplní samo z pálení. Stačí skontrolovať a pripraviť.</p>
          </div>
          <div className="vstup">
            <CalendarDots size={28} weight="duotone" />
            <input type="month" className="malo" value={mesiac} onChange={(e) => e.target.value && setMesiac(e.target.value)} />
          </div>
        </div>
        <div className="row netlacit">
          <div className="card grow stack">
            <h2>Súhrn za mesiac</h2>
            <div className="grid2">
              <div className="udaj"><div className="n">Počet pálení</div><div className="h">{ok.length}</div></div>
              <div className="udaj"><div className="n">Čistý alkohol</div><div className="h">{cislo(sum((p) => p.la), 1)} l a.</div></div>
              <div className="udaj"><div className="n">Znížená sadzba</div><div className="h">{cislo(sum((p) => p.znizena), 1)} l a.</div></div>
              <div className="udaj"><div className="n">Plná sadzba</div><div className="h">{cislo(sum((p) => p.plna), 1)} l a.</div></div>
            </div>
            <div className="udaj acc"><div className="n">Spotrebná daň spolu</div><div className="h" style={{ fontSize: '2.4rem' }}>{eur(sum((p) => p.rozpis.danSpolu))}</div></div>
          </div>
          <div className="stack" style={{ width: 440 }}>
            <div className="card stack">
              <h2>Kontrola pred odoslaním</h2>
              <Kontrola ok={palenia.length > 0} text={palenia.length > 0 ? `Pálení v mesiaci: ${palenia.length}` : 'V mesiaci nie je žiadne pálenie'} />
              <Kontrola ok={chyby.length === 0} text={chyby.length === 0 ? 'Žiadne chyby v údajoch' : `Chyby v ${chyby.length} páleniach`} />
              {chyby.map((p) => (
                <button key={p.id} className="btn small" onClick={() => nav('/doklad/' + p.id)}>
                  Otvoriť {p.cislo}
                </button>
              ))}
              <Kontrola ok={palenia.filter((p) => p.stav === 'stornovane').length === 0} warn text={`Stornované doklady: ${palenia.filter((p) => p.stav === 'stornovane').length}`} />
              {!ok.length && <Dovod text="V tomto mesiaci nie je žiadny platný doklad, nie je čo hlásiť." />}
              <button className="btn acc big wide" onClick={pripravit} disabled={!ok.length}>
                <FileText size={30} weight="duotone" /> Pripraviť hlásenie
              </button>
              <button className="btn wide" onClick={() => exportHlasenia(mesiac, nazovMesiaca, nast.firma)} disabled={!ok.length}>
                <FileXls size={26} weight="duotone" /> Stiahnuť do Excelu
              </button>
              {uzavrete ? (
                <span className="chip ok"><Lock size={22} weight="duotone" /> Mesiac uzavretý {hlasenie?.datumUzavretia && datumKratko(hlasenie.datumUzavretia)}</span>
              ) : (
                <button className="btn wide" onClick={uzavriet} disabled={!ok.length}>
                  <Lock size={26} weight="duotone" /> Uzavrieť mesiac
                </button>
              )}
              <p className="muted small">Pripraví súhrn a zoznam pálení na tlač, do PDF alebo do Excelu. Hlásenie potom podáte na portáli finančnej správy.</p>
            </div>
            {predosle.length > 0 && (
              <div className="card flush">
                {predosle.map((h) => (
                  <div className="riadok" key={h.id}>
                    <b className="grow">{MESIACE[Number(h.id.slice(5)) - 1]} {h.id.slice(0, 4)}</b>
                    <span className="chip ok"><CheckCircle size={22} weight="duotone" /> uzavreté</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        {(
          <div className="doklad" style={{ display: tlac ? undefined : 'none' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <div>
                <b>{nast.firma.nazov}</b>
                <br />
                {nast.firma.adresa}
                <br />
                {nast.firma.ico && <>IČO: {nast.firma.ico} </>}
                {nast.firma.cisloPovolenia && <>Povolenie: {nast.firma.cisloPovolenia}</>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <h1>Mesačný súhrn pestovateľského pálenia</h1>
                <b>{nazovMesiaca}</b>
              </div>
            </div>
            <table>
              <tbody>
                <tr><th>Počet pálení</th><td className="cis">{ok.length}</td></tr>
                <tr><th>Vyrobené l a. spolu</th><td className="cis">{cislo(sum((p) => p.la))}</td></tr>
                <tr><th>z toho znížená sadzba</th><td className="cis">{cislo(sum((p) => p.znizena))}</td></tr>
                <tr><th>z toho plná sadzba</th><td className="cis">{cislo(sum((p) => p.plna))}</td></tr>
                <tr><th>Spotrebná daň znížená / plná</th><td className="cis">{eur(sum((p) => p.rozpis.danZnizena))} / {eur(sum((p) => p.rozpis.danPlna))}</td></tr>
                <tr><th>Spotrebná daň spolu</th><td className="cis"><b>{eur(sum((p) => p.rozpis.danSpolu))}</b></td></tr>
              </tbody>
            </table>
            <table>
              <thead>
                <tr><th>Doklad</th><th>Dátum</th><th>Pestovateľ</th><th>Ovocie</th><th>Litre</th><th>% 20 °C</th><th>l a.</th><th>znížená</th><th>plná</th><th>Daň €</th></tr>
              </thead>
              <tbody>
                {palenia.sort((a, b) => a.cislo.localeCompare(b.cislo)).map((p) => (
                  <tr key={p.id} style={{ textDecoration: p.stav === 'stornovane' ? 'line-through' : undefined }}>
                    <td>{p.cislo}</td><td>{datumKratko(p.datum)}</td><td>{p.menoPestovatela}</td><td>{p.ovocie}</td>
                    <td className="cis">{cislo(p.litre, 1)}</td><td className="cis">{cislo(p.lieh20, 1)}</td><td className="cis">{cislo(p.la)}</td>
                    <td className="cis">{cislo(p.znizena)}</td><td className="cis">{cislo(p.plna)}</td><td className="cis">{cislo(p.rozpis.danSpolu)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ marginTop: 12 }}>Vyhotovené {datumKratko(dnes())}.</p>
            <div className="podpisy"><div>Vyhotovil</div><div>Pečiatka a podpis</div></div>
          </div>
        )}
        {tlac && (
          <div className="netlacit row">
            <button className="btn" onClick={() => window.print()}><Printer size={26} /> Vytlačiť znova</button>
            <button className="btn" onClick={() => setTlac(false)}>Skryť náhľad</button>
          </div>
        )}
      </main>
    </>
  );
}

function Kontrola({ ok, text, warn }: { ok: boolean; text: string; warn?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: '1.15rem', fontWeight: 500 }}>
      {ok ? <CheckCircle size={28} weight="duotone" color="var(--ok)" /> : <Warning size={28} weight="duotone" color={warn ? 'var(--warn)' : 'var(--err)'} />}
      {text}
    </div>
  );
}

// =================== Prehľady ===================
export function Prehlady() {
  const vsetky = useLiveQuery(() => db.palenia.filter(platne).toArray(), [], []);
  const obdobia = useMemo(() => [...new Set(vsetky.map((p) => p.obdobie).concat(vyrobneObdobie(new Date()).kod))].sort().reverse(), [vsetky]);
  const [obd, setObd] = useState(vyrobneObdobie(new Date()).kod);
  const nast = useNastavenia();
  const rok = Number(obd.slice(0, 4));
  const minuleKod = `${rok - 1}/${String(rok).slice(2)}`;
  // porovnanie k rovnakému dňu sezóny
  const dnesMD = dnes().slice(5);
  const kRovnakemuDnu = (p: Palenie) => {
    const md = p.datum.slice(5);
    const posun = (x: string) => (x >= '07-01' ? x : '13' + x.slice(2));
    return posun(md) <= posun(dnesMD);
  };
  const tato = vsetky.filter((p) => p.obdobie === obd);
  const minula = vsetky.filter((p) => p.obdobie === minuleKod && (obd !== vyrobneObdobie(new Date()).kod || kRovnakemuDnu(p)));
  const trzby = tato.reduce((s, p) => s + p.rozpis.spolu, 0);
  const trzbyMin = minula.reduce((s, p) => s + p.rozpis.spolu, 0);
  const la = tato.reduce((s, p) => s + p.la, 0);
  const kvas = tato.reduce((s, p) => s + (p.kvasL || 0), 0);
  const mesiace = [7, 8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6].map((m) => {
    const y = m >= 7 ? rok : rok + 1;
    const k = `${y}-${String(m).padStart(2, '0')}`;
    return { m, k, suma: tato.filter((p) => p.datum.startsWith(k)).reduce((s, p) => s + p.rozpis.spolu, 0) };
  });
  const maxM = Math.max(1, ...mesiace.map((x) => x.suma));
  const naj = mesiace.reduce((a, b) => (b.suma > a.suma ? b : a), mesiace[0]);
  const ovocie = Object.entries(
    tato.reduce<Record<string, { la: number; kvas: number }>>((a, p) => {
      const o = (a[p.ovocie] ??= { la: 0, kvas: 0 });
      o.la += p.la;
      o.kvas += p.kvasL || 0;
      return a;
    }, {}),
  )
    .filter(([, v]) => v.kvas > 0)
    .map(([k, v]) => ({ k, v: (v.la / v.kvas) * 100 }))
    .sort((a, b) => b.v - a.v);
  const maxO = Math.max(1, ...ovocie.map((o) => o.v));
  const kotly = nast.kotly.map((k) => ({ k, n: tato.filter((p) => p.kotol === k).length }));
  // Prehľad podľa kotlov: všetky kotly, na ktorých sa v sezóne pálilo, aj vyradené.
  const podlaKotlov = [...new Set([...nast.kotly, ...tato.map((p) => p.kotol)])]
    .sort((a, b) => a - b)
    .map((k) => {
      const z = tato.filter((p) => p.kotol === k);
      const sum = (f: (p: (typeof z)[number]) => number) => z.reduce((s, p) => s + f(p), 0);
      const kv = sum((p) => p.kvasL || 0);
      return { k, n: z.length, kvas: kv, litre: sum((p) => p.litre), la: sum((p) => p.la), trzby: sum((p) => p.rozpis.spolu), vyt: kv > 0 ? (sum((p) => p.la) / kv) * 100 : null };
    });
  const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
  const zmena = pct(trzby, trzbyMin);
  const zmenaN = tato.length - minula.length;

  return (
    <>
      <Topbar title="Prehľady" />
      <main className="obsah">
        <div className="between">
          <div>
            <h1>Sezóna {obd}</h1>
            <p className="muted">Od 1. júla, porovnané s rovnakým obdobím sezóny {minuleKod}</p>
          </div>
          <div className="row">
            <div className="vstup">
              <select value={obd} onChange={(e) => setObd(e.target.value)}>
                {obdobia.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
            <button className="btn" onClick={() => exportDoExcelu()}>
              <FileXls size={28} weight="duotone" /> Do Excelu
            </button>
          </div>
        </div>
        <div className="grid4">
          <div className="card stack" style={{ gap: 4 }}>
            <span className="muted">Tržby</span>
            <b style={{ fontSize: '2rem' }}>{eur(trzby)}</b>
            {zmena != null && (
              <span className={'chip ' + (zmena >= 0 ? 'ok' : 'warn')}>
                {zmena >= 0 ? <TrendUp size={20} /> : <TrendDown size={20} />} {zmena >= 0 ? '+' : ''}
                {zmena} % oproti {minuleKod}
              </span>
            )}
          </div>
          <div className="card stack" style={{ gap: 4 }}>
            <span className="muted">Pálení</span>
            <b style={{ fontSize: '2rem' }}>{tato.length}</b>
            <span className={'chip ' + (zmenaN >= 0 ? 'ok' : 'warn')}>
              {zmenaN >= 0 ? '+' : ''}
              {zmenaN} oproti {minuleKod}
            </span>
          </div>
          <div className="card stack" style={{ gap: 4 }}>
            <span className="muted">Pálení podľa kotla</span>
            <b style={{ fontSize: '2rem' }}>{kotly.map((k) => k.n).join(' / ')}</b>
            <span className="muted small">{kotly.map((k) => nazovKotla(nast, k.k)).join(' / ')}</span>
          </div>
          <div className="card stack" style={{ gap: 4 }}>
            <span className="muted">Priemerná výťažnosť</span>
            <b style={{ fontSize: '2rem' }}>{kvas > 0 ? cislo((la / kvas) * 100, 1) : '–'} l a.</b>
            <span className="muted small">zo 100 litrov kvasu</span>
          </div>
        </div>
        <div className="row">
          <div className="card grow stack">
            <h2>Tržby po mesiacoch</h2>
            <div className="graf" role="img" aria-label="Tržby po mesiacoch">
              {mesiace.map((x) => (
                <div className="stlpec" key={x.k} title={`${MESIACE[x.m - 1]}: ${eur(x.suma)}`}>
                  {(x === naj || x.k === dnes().slice(0, 7)) && x.suma > 0 && (
                    <span className="hod" style={{ bottom: `calc(${(x.suma / maxM) * 100}% + 4px)` }}>
                      {cislo(x.suma, 0)} €
                    </span>
                  )}
                  <div className="bar" style={{ height: `${(x.suma / maxM) * 100}%` }} />
                </div>
              ))}
            </div>
            <div className="graf-popisy">
              {mesiace.map((x) => (
                <span key={x.k}>{MESIACE[x.m - 1].slice(0, 3)}</span>
              ))}
            </div>
            <table className="tab small" style={{ display: 'none' }}>
              <tbody>
                {mesiace.map((x) => (
                  <tr key={x.k}>
                    <td>{MESIACE[x.m - 1]}</td>
                    <td className="cis">{eur(x.suma)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card stack" style={{ width: 440 }}>
            <h2>Výťažnosť podľa ovocia</h2>
            <span className="muted">litre čistého alkoholu zo 100 l kvasu</span>
            {ovocie.length === 0 && <span className="muted">Zatiaľ bez údajov.</span>}
            {ovocie.map((o) => (
              <div key={o.k} className="stack" style={{ gap: 6 }}>
                <div className="between">
                  <b>{o.k}</b>
                  <b>{cislo(o.v, 1)} l a.</b>
                </div>
                <div className="lista">
                  <div style={{ width: (o.v / maxO) * 100 + '%' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="card stack">
          <h2>Podľa kotlov</h2>
          <table className="tab">
            <thead>
              <tr>
                <th>Kotol</th>
                <th className="cis">Pálení</th>
                <th className="cis">Kvas</th>
                <th className="cis">Destilát</th>
                <th className="cis">l a.</th>
                <th className="cis">Výťažnosť</th>
                <th className="cis">Tržby</th>
              </tr>
            </thead>
            <tbody>
              {podlaKotlov.map((k) => (
                <tr key={k.k}>
                  <td>
                    <b>{nazovKotla(nast, k.k)}</b>
                  </td>
                  <td className="cis">{k.n}</td>
                  <td className="cis">{cislo(k.kvas, 0)} l</td>
                  <td className="cis">{cislo(k.litre, 1)} l</td>
                  <td className="cis">{cislo(k.la)}</td>
                  <td className="cis">{k.vyt != null ? `${cislo(k.vyt, 1)} l a. / 100 l` : '–'}</td>
                  <td className="cis">{eur(k.trzby)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}

// =================== Záloha ===================
export function Zaloha() {
  const zalohy = useLiveQuery(() => db.zalohy.orderBy('cas').reverse().limit(10).toArray(), [], []);
  const s = useSync();
  const subor = useRef<HTMLInputElement>(null);
  const [oznam, setOznam] = useState<{ t: 'ok' | 'err'; s: string } | null>(null);
  const [obnovit, setObnovit] = useState<{ nazov: string; data: string } | null>(null);
  const posledna = zalohy[0];
  const majitel = !s || s.rola === 'majitel';
  const hotovo = (t: string) => setOznam({ t: 'ok', s: t });
  return (
    <>
      <Topbar title="Záloha a obnova" />
      <main className="obsah">
        <div className="oznam ok" style={{ padding: '24px 28px' }}>
          <CheckCircle size={56} weight="duotone" />
          <div>
            <h2 style={{ color: 'var(--ok)' }}>Údaje sú v bezpečí</h2>
            <span>
              {posledna ? `Posledná záloha ${new Date(posledna.cas).toLocaleString('sk-SK')}. ` : 'Prvá záloha sa urobí sama. '}
              Automaticky sa zálohuje raz denne.{s?.rezim === 'server' ? ' Údaje sú aj na serveri.' : ''}
            </span>
          </div>
        </div>
        {oznam && <div className={'oznam ' + oznam.t}>{oznam.s}</div>}
        <div className="grid3">
          <button
            className="volba hlavna"
            onClick={async () => {
              const z = await zalohujLokalne('ručná');
              await stiahniZalohu(z.data);
              hotovo('Záloha je uložená v zariadení a stiahnutá ako súbor. Uložte si ho napríklad na USB kľúč.');
            }}
          >
            <CloudArrowUp className="ikona" size={72} weight="duotone" />
            <div>
              <b>Zálohovať teraz</b>
              <span>Uloží všetko a stiahne súbor</span>
            </div>
          </button>
          <button className="volba" onClick={() => (majitel ? subor.current?.click() : setOznam({ t: 'err', s: 'Obnovu môže urobiť iba majiteľ.' }))}>
            <ArrowCounterClockwise className="ikona" size={72} weight="duotone" />
            <div>
              <b>Obnoviť zo súboru</b>
              <span>Vráti údaje zo stiahnutej zálohy</span>
            </div>
          </button>
          <button className="volba" onClick={() => exportDoExcelu().then(() => hotovo('Excel je stiahnutý.'))}>
            <FileXls className="ikona" size={72} weight="duotone" />
            <div>
              <b>Export do Excelu</b>
              <span>Pestovatelia, pálenia a doklady</span>
            </div>
          </button>
        </div>
        <input
          ref={subor}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setObnovit({ nazov: f.name, data: await f.text() });
            e.target.value = '';
          }}
        />
        <div className="card flush">
          {zalohy.length === 0 && <div className="prazdne">Zatiaľ žiadna záloha.</div>}
          {zalohy.map((z) => (
            <div className="riadok" key={z.id}>
              <Clock size={30} weight="duotone" color="var(--muted)" />
              <div className="grow">
                <b style={{ fontSize: '1.2rem' }}>{new Date(z.cas).toLocaleString('sk-SK')}</b>
                <div className="muted">
                  {z.typ}, {cislo(z.velkost / 1024 / 1024, 2)} MB
                </div>
              </div>
              <button className="btn small" onClick={() => stiahniZalohu(z.data)}>
                Stiahnuť
              </button>
              {majitel && (
                <button className="btn small" onClick={() => setObnovit({ nazov: new Date(z.cas).toLocaleString('sk-SK'), data: z.data })}>
                  <ArrowCounterClockwise size={22} /> Obnoviť
                </button>
              )}
            </div>
          ))}
        </div>
      </main>
      {obnovit && (
        <Dialog nadpis="Obnoviť údaje zo zálohy?">
          <p>
            Údaje sa vrátia do stavu zo zálohy <b>{obnovit.nazov}</b>. Čo pribudlo potom, sa stratí. Súčasný stav sa pred obnovou sám zazálohuje, takže sa k nemu
            dá vrátiť.
          </p>
          {s?.rezim === 'server' && <p className="muted">Obnova sa po pripojení prenesie aj na server a ostatné zariadenia.</p>}
          <button
            className="btn prim big wide"
            onClick={async () => {
              try {
                await obnovZoZalohy(obnovit.data);
                setObnovit(null);
                hotovo('Údaje sú obnovené.');
              } catch (e) {
                setObnovit(null);
                setOznam({ t: 'err', s: (e as Error).message });
              }
            }}
          >
            Áno, obnoviť
          </button>
          <button className="btn wide" onClick={() => setObnovit(null)}>
            Nie, nechať tak
          </button>
        </Dialog>
      )}
    </>
  );
}
