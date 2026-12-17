import { useEffect, useState } from 'react';
import { Desktop, Moon, Plus, SignOut, Sun, Trash, UserPlus } from '@phosphor-icons/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, idZariadenia, PREDVOLENE, setMeta, ulozKotly, ulozNastavenie, zoznamKotlov, type Kotol, type NastaveniaApp } from '../lib/db';
import { cislo, citajCislo, type Sadzby } from '../lib/calc';
import { apiPouzivatelia, odhlas, serverUrl, synchronizuj } from '../lib/sync';
import { UkazkaKarta } from '../ui/Ukazka';
import { datumKratko, Dialog, Dovod, Topbar, useNastavenia, useSync } from '../ui/common';

export type Tema = 'svetly' | 'tmavy' | 'zariadenie';

export function pouziTemu(tema: Tema, pismo: number) {
  const tmava = tema === 'tmavy' || (tema === 'zariadenie' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.tema = tmava ? 'dark' : 'light';
  document.documentElement.dataset.pismo = String(pismo);
}

function Vzhlad() {
  const [tema, setTema] = useState<Tema>('svetly');
  const [pismo, setPismo] = useState(1);
  useEffect(() => {
    (async () => {
      setTema(await getMeta<Tema>('tema', 'svetly'));
      setPismo(await getMeta<number>('pismo', 1));
    })();
  }, []);
  const zmen = async (t: Tema, p: number) => {
    setTema(t);
    setPismo(p);
    await setMeta('tema', t);
    await setMeta('pismo', p);
    pouziTemu(t, p);
  };
  const volby: [Tema, string, string, typeof Sun][] = [
    ['svetly', 'Svetlý', 'Na denné svetlo', Sun],
    ['tmavy', 'Tmavý', 'Šetrí oči večer a pri slabom svetle', Moon],
    ['zariadenie', 'Podľa zariadenia', 'Prepne sa samo podľa telefónu alebo počítača', Desktop],
  ];
  return (
    <>
      <h2>Vzhľad</h2>
      <div className="grid3">
        {volby.map(([k, n, s, I]) => (
          <button key={k} className="volba" style={{ minHeight: 160, borderWidth: tema === k ? 3 : 1, borderColor: tema === k ? 'var(--acc)' : undefined }} onClick={() => zmen(k, pismo)}>
            <I className="ikona" size={56} weight="duotone" />
            <div>
              <b>{n}</b>
              <span>{s}</span>
            </div>
          </button>
        ))}
      </div>
      <h2>Veľkosť písma</h2>
      <div className="grid3">
        {[
          [1, 'Bežné', 24],
          [2, 'Väčšie', 32],
          [3, 'Najväčšie', 40],
        ].map(([p, n, v]) => (
          <button
            key={p}
            className="btn big"
            style={{ borderColor: pismo === p ? 'var(--acc)' : undefined, borderWidth: pismo === p ? 3 : 2, minHeight: 92 }}
            onClick={() => zmen(tema, p as number)}
          >
            <span style={{ fontSize: v as number }}>Aa</span> {n}
          </button>
        ))}
      </div>
    </>
  );
}

function Pole({ label, value, onChange, jednotka, type }: { label: string; value: string; onChange: (v: string) => void; jednotka?: string; type?: string }) {
  return (
    <label className="pole">
      {label}
      <div className="vstup">
        <input className="malo" type={type ?? 'text'} value={value} onChange={(e) => onChange(e.target.value)} />
        {jednotka && <span className="jednotka">{jednotka}</span>}
      </div>
    </label>
  );
}

function Firma({ nast, moze }: { nast: NastaveniaApp; moze: boolean }) {
  const [f, setF] = useState(nast.firma);
  const [p, setP] = useState(nast.podpora);
  const [ulozene, setUlozene] = useState(false);
  useEffect(() => setF(nast.firma), [nast.firma]);
  useEffect(() => setP(nast.podpora), [nast.podpora]);
  const polia: [keyof typeof f, string][] = [
    ['nazov', 'Obchodné meno'],
    ['prevadzka', 'Názov pálenice (zobrazuje sa hore)'],
    ['adresa', 'Adresa'],
    ['ico', 'IČO'],
    ['dic', 'DIČ'],
    ['icDph', 'IČ DPH'],
    ['cisloPovolenia', 'Číslo povolenia'],
    ['telefon', 'Telefón'],
    ['email', 'E-mail'],
    ['web', 'Web'],
  ];
  return (
    <div className="card stack">
      <h2>Údaje pálenice na dokladoch</h2>
      <fieldset disabled={!moze} style={{ border: 0, padding: 0, margin: 0 }} className="formular">
        {polia.map(([k, n]) => (
          <Pole key={k} label={n} value={f[k]} onChange={(v) => setF({ ...f, [k]: v })} />
        ))}
        <Pole label="Telefón na podporu (tlačidlo v Pomoci)" value={p.telefon} onChange={(v) => setP({ ...p, telefon: v })} />
        <Pole label="Kedy podpora odpovedá" value={p.hodiny} onChange={(v) => setP({ ...p, hodiny: v })} />
      </fieldset>
      {moze && (
        <button
          className="btn acc"
          onClick={async () => {
            await ulozNastavenie('firma', f);
            await ulozNastavenie('podpora', p);
            setUlozene(true);
            setTimeout(() => setUlozene(false), 2500);
          }}
        >
          {ulozene ? 'Uložené' : 'Uložiť údaje pálenice'}
        </button>
      )}
    </div>
  );
}

function Ceny({ nast, moze }: { nast: NastaveniaApp; moze: boolean }) {
  const [c, setC] = useState({
    cena: String(nast.cennik.cenaPaleniaZaLA),
    dph: String(nast.cennik.dphPct),
    drevo: String(nast.cennik.cenaDreva),
    odpad: String(nast.cennik.cenaOdpad),
    ovocie: nast.ovocie.join(', '),
  });
  const [nova, setNova] = useState<{ od: string; zn: string; pl: string }>({ od: '', zn: '', pl: '' });
  const [ulozene, setUlozene] = useState(false);
  useEffect(
    () =>
      setC({
        cena: String(nast.cennik.cenaPaleniaZaLA),
        dph: String(nast.cennik.dphPct),
        drevo: String(nast.cennik.cenaDreva),
        odpad: String(nast.cennik.cenaOdpad),
        ovocie: nast.ovocie.join(', '),
      }),
    [nast.cennik, nast.ovocie],
  );
  const sadzby = [...nast.sadzby].sort((a, b) => b.platnostOd.localeCompare(a.platnostOd));
  return (
    <div className="card stack">
      <h2>Ceny a sadzby {moze ? '' : '(mení iba majiteľ)'}</h2>
      <fieldset disabled={!moze} style={{ border: 0, padding: 0, margin: 0 }} className="stack">
        <div className="grid4">
          <Pole label="Pálenie (s DPH)" jednotka="€ / l a." value={c.cena} onChange={(v) => setC({ ...c, cena: v })} />
          <Pole label="DPH" jednotka="%" value={c.dph} onChange={(v) => setC({ ...c, dph: v })} />
          <Pole label="Drevo (s DPH)" jednotka="€" value={c.drevo} onChange={(v) => setC({ ...c, drevo: v })} />
          <Pole label="Odpad (s DPH)" jednotka="€" value={c.odpad} onChange={(v) => setC({ ...c, odpad: v })} />
        </div>
        <Pole label="Druhy ovocia (oddelené čiarkou)" value={c.ovocie} onChange={(v) => setC({ ...c, ovocie: v })} />
        {moze && (
          <button
            className="btn acc"
            onClick={async () => {
              await ulozNastavenie('cennik', {
                cenaPaleniaZaLA: citajCislo(c.cena) || 0,
                dphPct: citajCislo(c.dph) || 0,
                cenaDreva: citajCislo(c.drevo) || 0,
                cenaOdpad: citajCislo(c.odpad) || 0,
              });
              await ulozNastavenie('ovocie', c.ovocie.split(',').map((x) => x.trim()).filter(Boolean));
              setUlozene(true);
              setTimeout(() => setUlozene(false), 2500);
            }}
          >
            {ulozene ? 'Uložené' : 'Uložiť ceny'}
          </button>
        )}
        <h3>Sadzby spotrebnej dane</h3>
        <table className="tab">
          <thead>
            <tr>
              <th>Platí od</th>
              <th className="cis">Znížená (€ / hl a.)</th>
              <th className="cis">Plná (€ / hl a.)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {sadzby.map((s) => (
              <tr key={s.platnostOd}>
                <td>{datumKratko(s.platnostOd)}</td>
                <td className="cis">{cislo(s.znizenaZaHl)}</td>
                <td className="cis">{cislo(s.plnaZaHl)}</td>
                <td className="cis">
                  {moze && sadzby.length > 1 && (
                    <button className="btn small danger" onClick={() => ulozNastavenie('sadzby', nast.sadzby.filter((x) => x.platnostOd !== s.platnostOd))}>
                      <Trash size={20} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {moze && (
          <div className="row" style={{ alignItems: 'flex-end' }}>
            <Pole label="Nové sadzby platia od" type="date" value={nova.od} onChange={(v) => setNova({ ...nova, od: v })} />
            <Pole label="Znížená" jednotka="€ / hl a." value={nova.zn} onChange={(v) => setNova({ ...nova, zn: v })} />
            <Pole label="Plná" jednotka="€ / hl a." value={nova.pl} onChange={(v) => setNova({ ...nova, pl: v })} />
            <button
              className="btn"
              disabled={!nova.od || !(citajCislo(nova.zn) > 0) || !(citajCislo(nova.pl) > 0)}
              onClick={async () => {
                const s: Sadzby = { platnostOd: nova.od, znizenaZaHl: citajCislo(nova.zn), plnaZaHl: citajCislo(nova.pl) };
                await ulozNastavenie('sadzby', [...nast.sadzby.filter((x) => x.platnostOd !== s.platnostOd), s]);
                setNova({ od: '', zn: '', pl: '' });
              }}
            >
              Pridať
            </button>
          </div>
        )}
        <p className="muted small">Každé pálenie si pamätá sadzby a ceny, podľa ktorých bolo vypočítané. Zmena neprepočíta staré doklady.</p>
      </fieldset>
    </div>
  );
}

function Kotly({ nast, moze }: { nast: NastaveniaApp; moze: boolean }) {
  const vsetky = zoznamKotlov(nast);
  const [uprava, setUprava] = useState<{ k: Kotol; novy: boolean } | null>(null);
  const [objem, setObjem] = useState('');
  const pouzite = useLiveQuery(async () => {
    const m: Record<number, number> = {};
    await db.palenia.each((p) => {
      if (!p.del) m[p.kotol] = (m[p.kotol] ?? 0) + 1;
    });
    return m;
  }, [], {} as Record<number, number>);
  const otvor = (k: Kotol, novy: boolean) => {
    setUprava({ k: { ...k }, novy });
    setObjem(k.objemL ? String(k.objemL) : '');
  };
  const uloz = async () => {
    if (!uprava) return;
    const k = { ...uprava.k, nazov: uprava.k.nazov.trim() || `Kotol ${uprava.k.cislo}`, objemL: citajCislo(objem) || undefined };
    await ulozKotly([...vsetky.filter((x) => x.cislo !== k.cislo), k]);
    setUprava(null);
  };
  const aktivnych = vsetky.filter((k) => k.aktivny).length;
  return (
    <div className="card stack">
      <div className="between">
        <h2>Kotly {moze ? '' : '(mení iba majiteľ)'}</h2>
        {moze && (
          <button className="btn acc" onClick={() => otvor({ cislo: Math.max(0, ...vsetky.map((k) => k.cislo)) + 1, nazov: '', aktivny: true }, true)}>
            <Plus size={24} weight="bold" /> Pridať kotol
          </button>
        )}
      </div>
      <table className="tab">
        <thead>
          <tr>
            <th>Číslo</th>
            <th>Názov</th>
            <th className="cis">Objem</th>
            <th className="cis">Pálení</th>
            <th>Stav</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {vsetky.map((k) => (
            <tr key={k.cislo} style={k.aktivny ? undefined : { opacity: 0.55 }}>
              <td>{k.cislo}</td>
              <td>
                <b>{k.nazov}</b>
                {k.poznamka && <div className="muted small">{k.poznamka}</div>}
              </td>
              <td className="cis">{k.objemL ? `${cislo(k.objemL, 0)} l` : ''}</td>
              <td className="cis">{pouzite[k.cislo] ?? 0}</td>
              <td>{k.aktivny ? <span className="chip ok">V prevádzke</span> : <span className="chip">Vyradený</span>}</td>
              <td className="cis">
                {moze && (
                  <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
                    <button className="btn small" onClick={() => otvor(k, false)}>
                      Upraviť
                    </button>
                    {k.aktivny ? (
                      <button className="btn small" disabled={aktivnych <= 1} onClick={() => ulozKotly(vsetky.map((x) => (x.cislo === k.cislo ? { ...x, aktivny: false } : x)))}>
                        Vyradiť
                      </button>
                    ) : (
                      <button className="btn small" onClick={() => ulozKotly(vsetky.map((x) => (x.cislo === k.cislo ? { ...x, aktivny: true } : x)))}>
                        Vrátiť
                      </button>
                    )}
                    {!pouzite[k.cislo] && vsetky.length > 1 && (
                      <button className="btn small danger" title="Zmazať kotol" onClick={() => ulozKotly(vsetky.filter((x) => x.cislo !== k.cislo))}>
                        <Trash size={20} />
                      </button>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Pri pálení sa ponúkajú len kotly v prevádzke. Kotol, na ktorom sa už pálilo, sa nedá zmazať, iba vyradiť, aby ostal v dokladoch a hláseniach.</p>
      {uprava && (
        <Dialog nadpis={uprava.novy ? 'Nový kotol' : `Upraviť: ${uprava.k.nazov}`} varovanie={false}>
          <div className="grid2">
            <Pole
              label="Číslo kotla (na dokladoch)"
              value={String(uprava.k.cislo)}
              onChange={(v) => uprava.novy && setUprava({ ...uprava, k: { ...uprava.k, cislo: Math.max(1, Math.round(citajCislo(v) || 0)) } })}
            />
            <Pole label="Názov" value={uprava.k.nazov} onChange={(v) => setUprava({ ...uprava, k: { ...uprava.k, nazov: v } })} />
            <Pole label="Objem kotla" jednotka="l" value={objem} onChange={setObjem} />
            <Pole label="Poznámka" value={uprava.k.poznamka ?? ''} onChange={(v) => setUprava({ ...uprava, k: { ...uprava.k, poznamka: v } })} />
          </div>
          {uprava.novy && vsetky.some((x) => x.cislo === uprava.k.cislo) && <div className="oznam err">Kotol s týmto číslom už existuje.</div>}
          {uprava.novy && <p className="muted">Pri prvom pálení na novom kotle sa aplikácia opýta na stav jeho počítadla.</p>}
          <div className="between">
            <button className="btn" onClick={() => setUprava(null)}>
              Zrušiť
            </button>
            <Dovod text={uprava.novy && vsetky.some((x) => x.cislo === uprava.k.cislo) ? `Kotol číslo ${uprava.k.cislo} už existuje, zvoľte iné číslo.` : ''} />
            <button className="btn acc big" disabled={uprava.novy && vsetky.some((x) => x.cislo === uprava.k.cislo)} onClick={uloz}>
              Uložiť kotol
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Pouzivatelia() {
  const [d, setD] = useState<Awaited<ReturnType<typeof apiPouzivatelia>> | null>(null);
  const [chyba, setChyba] = useState('');
  const [novy, setNovy] = useState({ meno: '', heslo: '', rola: 'obsluha' });
  const nacitaj = (z?: Record<string, unknown>) =>
    apiPouzivatelia(z)
      .then((x) => {
        setD(x);
        setChyba('');
      })
      .catch((e) => setChyba(e.message));
  useEffect(() => {
    nacitaj();
  }, []);
  const ROLY: Record<string, string> = { majitel: 'Majiteľ', obsluha: 'Obsluha', uctovnicka: 'Účtovníčka', colnik: 'Colník (len čítanie)' };
  return (
    <div className="card stack">
      <h2>Používatelia a zariadenia</h2>
      {chyba && <div className="oznam warn">{chyba}</div>}
      {d && (
        <table className="tab">
          <tbody>
            {d.pouzivatelia.map((u) => (
              <tr key={u.id}>
                <td>
                  <b>{u.meno}</b>
                </td>
                <td>{ROLY[u.rola] ?? u.rola}</td>
                <td className="muted">
                  {d.zariadenia
                    .filter((z) => z.pouzivatel_id === u.id)
                    .map((z) => z.zariadenie)
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .join(', ')}
                </td>
                <td className="cis">
                  <button className="btn small" onClick={() => nacitaj({ id: u.id, aktivny: !u.aktivny })}>
                    {u.aktivny ? 'Vypnúť' : 'Zapnúť'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {d && (
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <Pole label="Meno" value={novy.meno} onChange={(v) => setNovy({ ...novy, meno: v })} />
          <Pole label="Heslo" type="password" value={novy.heslo} onChange={(v) => setNovy({ ...novy, heslo: v })} />
          <label className="pole">
            Rola
            <div className="vstup">
              <select value={novy.rola} onChange={(e) => setNovy({ ...novy, rola: e.target.value })}>
                {Object.entries(ROLY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </label>
          <button
            className="btn acc"
            onClick={async () => {
              await nacitaj(novy);
              setNovy({ meno: '', heslo: '', rola: 'obsluha' });
            }}
          >
            <UserPlus size={26} /> Pridať
          </button>
        </div>
      )}
    </div>
  );
}

export function Nastavenia() {
  const nast = useNastavenia();
  const s = useSync();
  const [info, setInfo] = useState({ zariadenie: '', server: '' });
  useEffect(() => {
    (async () => setInfo({ zariadenie: await idZariadenia(), server: await serverUrl() }))();
  }, []);
  const majitel = !s || s.rola === 'majitel';
  return (
    <>
      <Topbar title="Nastavenia" />
      <main className="obsah">
        <Vzhlad />
        <div className="card stack">
          <h2>Pripojenie</h2>
          <div className="grid2">
            <div>
              <span className="muted">Režim</span>
              <br />
              <b>{s?.rezim === 'server' ? `Server, prihlásený ${s.pouzivatel}` : 'Iba v tomto zariadení'}</b>
            </div>
            <div>
              <span className="muted">Zariadenie</span>
              <br />
              <b>{info.zariadenie}</b>
            </div>
            {s?.rezim === 'server' && (
              <div className="cely">
                <span className="muted">Server</span>
                <br />
                {info.server}
                {s.chyba && <div className="oznam warn">{s.chyba}</div>}
              </div>
            )}
          </div>
          <div className="row">
            {s?.rezim === 'server' && (
              <button className="btn" onClick={() => synchronizuj()}>
                Synchronizovať teraz
              </button>
            )}
            <button className="btn" onClick={() => odhlas()}>
              <SignOut size={26} /> {s?.rezim === 'server' ? 'Odhlásiť' : 'Pripojiť na server'}
            </button>
          </div>
        </div>
        {majitel && <UkazkaKarta />}
        {s?.rezim === 'server' && majitel && <Pouzivatelia />}
        <Kotly nast={nast} moze={majitel} />
        <Ceny nast={nast} moze={majitel} />
        <Firma nast={nast} moze={majitel} />
        <p className="muted small">Marlo-Soft 1.0. Predvolené hodnoty: DPH {PREDVOLENE.cennik.dphPct} %, sadzby 2026 podľa zákona o spotrebnej dani z liehu, pred ostrým spustením ich overte.</p>
      </main>
    </>
  );
}
