// Zákazky: prijatie kvasu, čakanie na pálenie, odovzdanie, tlač žiadosti, štítku a protokolu.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Package as Barrel, ChatText, CheckCircle, Fire, HandCoins, IdentificationCard, MagnifyingGlass, Plus, Printer, Tag, Trash, UserPlus, X } from '@phosphor-icons/react';
import { db, dnes, nazovKotla, prihlaseny, teraz, uloz, uuid, type KvasZakazky, type Palenie, type Pestovatel, type SposobPlatby, type StavZakazky, type Zakazka } from '../lib/db';
import { cislo, citajCislo, eur } from '../lib/calc';
import { dalsieCisloZakazky, rozpalena, SPOSOBY, textStavu, uhradaZakazky, zapisPlatbu } from '../lib/zakazky';
import { datumKratko, Dialog, Dovod, Topbar, useNastavenia } from '../ui/common';
import { SkenOP } from '../ui/SkenOP';
import { smsOdkaz, textHotovo } from '../lib/sms';
import type { UdajeOP } from '../lib/mrz';
import { doplnUdajeZOP, FormularPestovatela, OznamZOP, hladajPestovatelov, najdiPodlaOP, normAdresa, type VysledokOP } from './Pestovatelia';

const sumaLitrov = (z: Zakazka) => z.kvasy.reduce((s, k) => s + k.litre, 0);
const popisKvasov = (z: Zakazka) => z.kvasy.map((k) => `${k.ovocie.toLowerCase()} ${cislo(k.litre, 0)} l`).join(', ');

// ---------- výber pestovateľa (hľadanie, sken OP, nový) ----------
export function VyberPestovatela({ onVyber }: { onVyber: (p: Pestovatel) => void }) {
  const [q, setQ] = useState('');
  const [novy, setNovy] = useState(false);
  const [sken, setSken] = useState(false);
  const [zOP, setZOP] = useState<VysledokOP | null>(null);
  const vsetci = useLiveQuery(() => db.pestovatelia.filter((p) => !p.del).toArray(), [], []);
  const zoz = q ? hladajPestovatelov(vsetci, q).slice(0, 8) : [];
  const poSkene = async (u: UdajeOP) => {
    setSken(false);
    const v = najdiPodlaOP(vsetci, u);
    if (v.najdeny) onVyber(await doplnUdajeZOP(v.najdeny, u));
    else {
      setZOP(v);
      setNovy(true);
    }
  };
  if (novy)
    return (
      <FormularPestovatela
        key={zOP?.predvyplnene.cisloOP ?? 'rucne'}
        predvyplnene={zOP?.predvyplnene}
        hore={
          zOP && <OznamZOP u={zOP.predvyplnene} />
        }
        onUlozene={onVyber}
        onZrusit={() => {
          setNovy(false);
          setZOP(null);
        }}
      />
    );
  return (
    <div className="stack">
      <div className="row">
        <div className="vstup grow aktivny">
          <MagnifyingGlass size={30} weight="duotone" />
          <input autoFocus placeholder="Napíšte priezvisko" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn big" onClick={() => setNovy(true)}>
          <UserPlus size={30} weight="duotone" /> Nový pestovateľ
        </button>
      </div>
      <button className="btn acc big" onClick={() => setSken(true)} style={{ alignSelf: 'flex-start' }}>
        <IdentificationCard size={34} weight="duotone" /> Skenovať občiansky preukaz
      </button>
      {sken && <SkenOP onNacitane={poSkene} onZrusit={() => setSken(false)} />}
      {zoz.length > 0 && (
        <div className="card flush">
          {zoz.map((p) => (
            <div className="riadok" key={p.id}>
              <div className="grow">
                <div className="meno">
                  {p.priezvisko} {p.meno}
                </div>
                <div className="muted">{normAdresa(p.ulica, p.cisloDomu, p.obec)}</div>
              </div>
              {p.zakazany && <span className="chip err">Nesmie páliť</span>}
              <button className="btn prim" disabled={!!p.zakazany} onClick={() => onVyber(p)}>
                Vybrať
              </button>
            </div>
          ))}
        </div>
      )}
      {q && zoz.length === 0 && <div className="prazdne">Nikto sa nenašiel. Kliknite na Nový pestovateľ alebo naskenujte preukaz.</div>}
    </div>
  );
}

// ---------- zoznam ----------
const ZALOZKY: { k: StavZakazky | 'vsetky'; n: string }[] = [
  { k: 'caka', n: 'Čaká na pálenie' },
  { k: 'hotova', n: 'Na odovzdanie' },
  { k: 'odovzdana', n: 'Odovzdané' },
  { k: 'vsetky', n: 'Všetky' },
];

export function ZoznamZakaziek() {
  const nav = useNavigate();
  const nast = useNastavenia();
  const [zal, setZal] = useState<StavZakazky | 'vsetky'>('caka');
  const [q, setQ] = useState('');
  const vsetky = useLiveQuery(() => db.zakazky.filter((z) => !z.del).toArray(), [], []);
  const pocty = Object.fromEntries(ZALOZKY.map((x) => [x.k, x.k === 'vsetky' ? vsetky.length : vsetky.filter((z) => z.stav === x.k).length]));
  const t = q.trim().toLowerCase();
  const zoz = vsetky
    .filter((z) => (zal === 'vsetky' || z.stav === zal) && (!t || (z.cislo + ' ' + z.menoPestovatela).toLowerCase().includes(t)))
    .sort((a, b) => (zal === 'caka' ? a.datumPrijatia.localeCompare(b.datumPrijatia) || a.cislo.localeCompare(b.cislo) : b.upd.localeCompare(a.upd)))
    .slice(0, 200);
  return (
    <>
      <Topbar title="Zákazky" />
      <main className="obsah">
        <div className="between">
          <div className="row" style={{ flexWrap: 'wrap', gap: 10 }}>
            {ZALOZKY.map((x) => (
              <button key={x.k} className={'btn ' + (zal === x.k ? 'prim' : '')} onClick={() => setZal(x.k)}>
                {x.n} <span className="chip">{pocty[x.k]}</span>
              </button>
            ))}
          </div>
          <button className="btn acc big" onClick={() => nav('/zakazky/nova')}>
            <Barrel size={30} weight="duotone" /> Prijať kvas
          </button>
        </div>
        <div className="vstup">
          <MagnifyingGlass size={28} weight="duotone" />
          <input placeholder="Hľadať meno alebo číslo zákazky" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="card flush">
          {zoz.length === 0 && <div className="prazdne">Tu nie je žiadna zákazka.</div>}
          {zoz.map((z) => (
            <div className="riadok" key={z.id} onClick={() => nav('/zakazka/' + z.id)} style={{ cursor: 'pointer' }}>
              <div style={{ width: 150 }}>
                <b>{z.cislo}</b>
                <div className="muted small">prijaté {datumKratko(z.datumPrijatia)}</div>
              </div>
              <div className="grow">
                <div className="meno">{z.menoPestovatela}</div>
                <div className="muted">
                  {popisKvasov(z)}
                  {z.kotol ? `, ${nazovKotla(nast, z.kotol)}` : ''}
                  {z.planDatum ? `, pálenie ${datumKratko(z.planDatum)}` : ''}
                </div>
              </div>
              <span className={'chip ' + (z.stav === 'hotova' ? 'ok' : rozpalena(z) ? 'acc' : z.stav === 'zrusena' ? 'err' : '')}>{textStavu(z)}</span>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}

// ---------- nová zákazka ----------
export function NovaZakazka() {
  const nav = useNavigate();
  const nast = useNastavenia();
  const [params] = useSearchParams();
  const [pest, setPest] = useState<Pestovatel | null>(null);
  const [kvasy, setKvasy] = useState<{ id: string; ovocie: string; litre: string; nadoba: string }[]>([{ id: uuid(), ovocie: '', litre: '', nadoba: '' }]);
  const [kotol, setKotol] = useState<number | undefined>(undefined);
  const [plan, setPlan] = useState('');
  const [poznamka, setPoznamka] = useState('');
  useEffect(() => {
    const pid = params.get('pestovatel');
    if (pid) db.pestovatelia.get(pid).then((p) => p && setPest(p));
  }, [params]);
  const platne = kvasy.filter((k) => k.ovocie && citajCislo(k.litre) > 0);
  const zmen = (i: number, z: Partial<(typeof kvasy)[number]>) => setKvasy(kvasy.map((k, j) => (j === i ? { ...k, ...z } : k)));
  const ulozit = async () => {
    if (!pest || !platne.length) return;
    const z: Zakazka = {
      id: uuid(),
      upd: teraz(),
      cislo: await dalsieCisloZakazky(),
      datumPrijatia: dnes(),
      pestovatelId: pest.id,
      menoPestovatela: `${pest.titul ? pest.titul + ' ' : ''}${pest.meno} ${pest.priezvisko}`,
      kvasy: platne.map((k): KvasZakazky => ({ id: k.id, ovocie: k.ovocie, litre: citajCislo(k.litre), nadoba: k.nadoba.trim() || undefined })),
      kotol,
      planDatum: plan || undefined,
      stav: 'caka',
      poznamka: poznamka.trim() || undefined,
      obsluha: await prihlaseny(),
    };
    await uloz('zakazky', z, { akcia: 'prijatý kvas', popis: `${z.cislo}, ${z.menoPestovatela}, ${popisKvasov(z)}` });
    nav('/zakazka/' + z.id + '?nova=1', { replace: true });
  };
  return (
    <>
      <Topbar title="Prijať kvas" />
      <main className="obsah" style={{ maxWidth: 1100 }}>
        <h2>1. Kto priniesol kvas?</h2>
        {!pest ? (
          <VyberPestovatela onVyber={setPest} />
        ) : (
          <div className="card between">
            <div>
              <div className="meno" style={{ fontSize: '1.5rem' }}>
                {pest.meno} {pest.priezvisko}
              </div>
              <div className="muted">{normAdresa(pest.ulica, pest.cisloDomu, pest.obec)}</div>
            </div>
            <button className="btn" onClick={() => setPest(null)}>
              Zmeniť
            </button>
          </div>
        )}
        {pest && (
          <>
            <h2>2. Aký kvas a koľko?</h2>
            <div className="card stack">
              {kvasy.map((k, i) => (
                <div key={k.id} className="stack" style={{ gap: 10, paddingBottom: 14, borderBottom: '1px solid var(--line)' }}>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    {nast.ovocie.map((o) => (
                      <button key={o} className={'btn small ' + (k.ovocie === o ? 'prim' : '')} onClick={() => zmen(i, { ovocie: o })}>
                        {o}
                      </button>
                    ))}
                  </div>
                  <div className="row" style={{ alignItems: 'flex-end' }}>
                    <label className="pole grow">
                      Litre kvasu
                      <div className="vstup">
                        <input inputMode="decimal" value={k.litre} onChange={(e) => zmen(i, { litre: e.target.value })} />
                        <span className="jednotka">litrov</span>
                      </div>
                    </label>
                    <label className="pole grow">
                      Nádoby (nepovinné)
                      <div className="vstup">
                        <input className="malo" placeholder="napr. 2 sudy modré" value={k.nadoba} onChange={(e) => zmen(i, { nadoba: e.target.value })} />
                      </div>
                    </label>
                    {kvasy.length > 1 && (
                      <button className="btn danger" title="Odobrať kvas" onClick={() => setKvasy(kvasy.filter((_, j) => j !== i))}>
                        <Trash size={24} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setKvasy([...kvasy, { id: uuid(), ovocie: '', litre: '', nadoba: '' }])}>
                <Plus size={24} weight="bold" /> Ďalší druh kvasu
              </button>
              <p className="muted small">Každý druh kvasu sa páli a účtuje samostatne, všetky ostávajú spolu v jednej zákazke.</p>
            </div>
            <h2>3. Kedy a na ktorom kotle? (nepovinné)</h2>
            <div className="card grid3">
              <label className="pole">
                Kotol
                <div className="vstup">
                  <select value={kotol ?? ''} onChange={(e) => setKotol(e.target.value ? Number(e.target.value) : undefined)}>
                    <option value="">Ktorýkoľvek</option>
                    {nast.kotly.map((k) => (
                      <option key={k} value={k}>
                        {nazovKotla(nast, k)}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
              <label className="pole">
                Plánované pálenie
                <div className="vstup">
                  <input type="date" className="malo" value={plan} onChange={(e) => setPlan(e.target.value)} />
                </div>
              </label>
              <label className="pole">
                Poznámka
                <div className="vstup">
                  <input className="malo" value={poznamka} onChange={(e) => setPoznamka(e.target.value)} />
                </div>
              </label>
            </div>
            <div className="between">
              <button className="btn" onClick={() => nav(-1)}>
                Zrušiť
              </button>
              <Dovod text={platne.length ? '' : 'Pridajte aspoň jeden kvas: vyberte ovocie a napíšte litre.'} />
              <button className="btn acc big" disabled={!platne.length} onClick={ulozit}>
                <CheckCircle size={30} weight="duotone" /> Prijať kvas ({cislo(platne.reduce((s, k) => s + citajCislo(k.litre), 0), 0)} l)
              </button>
            </div>
          </>
        )}
      </main>
    </>
  );
}

// ---------- detail ----------
type Tlac = 'ziadost' | 'stitok' | 'protokol';

export function DetailZakazky() {
  const { id } = useParams();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const nast = useNastavenia();
  const z = useLiveQuery(() => db.zakazky.get(id!), [id]);
  const pest = useLiveQuery(async () => (z ? ((await db.pestovatelia.get(z.pestovatelId)) ?? null) : null), [z?.pestovatelId]);
  const palenia = useLiveQuery(() => db.palenia.where('zakazkaId').equals(id!).toArray(), [id], [] as Palenie[]);
  const platby = useLiveQuery(() => db.platby.where('zakazkaId').equals(id!).toArray(), [id], []);
  const uhrada = useLiveQuery(async () => (z ? uhradaZakazky(z) : null), [z?.upd, palenia.length, platby.length, palenia.map((p) => p.upd).join()]);
  const [tlac, setTlac] = useState<Tlac | null>(null);
  const [odovzdat, setOdovzdat] = useState(false);
  const [zrusit, setZrusit] = useState(false);
  const [novyKvas, setNovyKvas] = useState<{ ovocie: string; litre: string } | null>(null);
  const nova = params.get('nova') === '1';

  useEffect(() => {
    if (!tlac) return;
    const t = setTimeout(() => {
      window.print();
      setTlac(null);
    }, 300);
    return () => clearTimeout(t);
  }, [tlac]);

  if (!z) return <Topbar title="Zákazka" />;
  const platnePalenia = palenia.filter((p) => !p.del && p.stav !== 'stornovane');
  const zostava = uhrada?.zostava ?? 0;
  const prijmi = (sposob: SposobPlatby) => zapisPlatbu({ suma: zostava, sposob, popis: `Zákazka ${z.cislo}, ${z.menoPestovatela}`, zakazkaId: z.id });

  return (
    <div className="app">
      <Topbar title={`${z.cislo}, ${z.menoPestovatela}`} />
      <main className="obsah netlacit">
        {nova && (
          <div className="oznam ok">
            <CheckCircle size={36} weight="duotone" />
            <div>
              <b>Kvas je prijatý.</b> Vytlačte žiadosť na podpis a štítok na sudy.
            </div>
          </div>
        )}
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button className="btn big" onClick={() => setTlac('ziadost')}>
            <Printer size={28} weight="duotone" /> Žiadosť o pálenie
          </button>
          <button className="btn big" onClick={() => setTlac('stitok')}>
            <Tag size={28} weight="duotone" /> Štítok
          </button>
          {(z.stav === 'hotova' || z.stav === 'odovzdana') && (
            <button className="btn big" onClick={() => setTlac('protokol')}>
              <Printer size={28} weight="duotone" /> Odovzdávací protokol
            </button>
          )}
          <div className="grow" />
          <span className={'chip ' + (z.stav === 'hotova' ? 'ok' : z.stav === 'zrusena' ? 'err' : 'acc')} style={{ fontSize: '1.2rem' }}>
            {textStavu(z)}
          </span>
        </div>

        <div className="row" style={{ alignItems: 'stretch' }}>
          <div className="card grow stack">
            <h2>Kvasy</h2>
            <table className="tab">
              <thead>
                <tr>
                  <th>Kvas</th>
                  <th className="cis">Litre</th>
                  <th>Pálenie</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {z.kvasy.map((k) => {
                  const p = palenia.find((x) => x.id === k.palenieId);
                  return (
                    <tr key={k.id}>
                      <td>
                        <b>{k.ovocie}</b>
                        {k.nadoba && <div className="muted small">{k.nadoba}</div>}
                      </td>
                      <td className="cis">{cislo(k.litre, 0)} l</td>
                      <td>
                        {p ? (
                          <Link to={'/doklad/' + p.id}>
                            {p.cislo}: {cislo(p.litre, 1)} l, {cislo(p.lieh20, 1)} %, {cislo(p.la)} l a.
                          </Link>
                        ) : (
                          <span className="muted">ešte nie</span>
                        )}
                      </td>
                      <td className="cis">
                        {!p && z.stav === 'caka' && (
                          <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
                            <button className="btn prim" onClick={() => nav(`/palenie/1?zakazka=${z.id}&kvas=${k.id}`)}>
                              <Fire size={26} weight="duotone" /> Páliť
                            </button>
                            {z.kvasy.length > 1 && (
                              <button className="btn small danger" title="Odobrať kvas" onClick={() => uloz('zakazky', { ...z, kvasy: z.kvasy.filter((x) => x.id !== k.id) })}>
                                <X size={20} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {z.stav === 'caka' && (
              <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setNovyKvas({ ovocie: nast.ovocie[0] ?? '', litre: '' })}>
                <Plus size={22} weight="bold" /> Pridať kvas
              </button>
            )}
            {z.poznamka && <p className="muted">Poznámka: {z.poznamka}</p>}
          </div>
          <div className="card stack" style={{ minWidth: 330 }}>
            <h2>Úhrada</h2>
            <div className="between">
              <span>Spolu za pálenie</span>
              <b>{eur(uhrada?.naUhradu ?? 0)}</b>
            </div>
            <div className="between">
              <span>Zaplatené</span>
              <b>{eur(uhrada?.zaplatene ?? 0)}</b>
            </div>
            <div className="between" style={{ fontSize: '1.4rem' }}>
              <span>Zostáva</span>
              <b style={{ color: zostava > 0 ? 'var(--err)' : 'var(--ok)' }}>{eur(zostava)}</b>
            </div>
            {zostava > 0 &&
              (['hotovost', 'karta', 'prevod'] as SposobPlatby[]).map((sp) => (
                <button key={sp} className={'btn ' + (sp === 'hotovost' ? 'acc big' : '')} onClick={() => prijmi(sp)}>
                  <HandCoins size={26} weight="duotone" /> Zaplatené: {SPOSOBY[sp].toLowerCase()}
                </button>
              ))}
            {platby.filter((x) => !x.del).length > 0 && (
              <div className="muted small">
                {platby
                  .filter((x) => !x.del)
                  .map((x) => (
                    <div key={x.id}>
                      {datumKratko(x.datum)} {x.cas}: {eur(x.suma)} ({SPOSOBY[x.sposob].toLowerCase()})
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>

        <div className="between">
          <div>
            {z.stav === 'caka' && platnePalenia.length === 0 && (
              <button className="btn danger" onClick={() => setZrusit(true)}>
                Zrušiť zákazku
              </button>
            )}
          </div>
          {z.stav === 'hotova' && pest?.telefon && (
            <a className="btn big" href={smsOdkaz(pest.telefon, textHotovo(nast))}>
              <ChatText size={30} weight="duotone" /> SMS: destilát je hotový
            </a>
          )}
          {z.stav === 'hotova' && (
            <button className="btn acc big" onClick={() => setOdovzdat(true)}>
              <CheckCircle size={30} weight="duotone" /> Odovzdať destilát
            </button>
          )}
          {z.stav === 'odovzdana' && <span className="chip ok">Odovzdané {z.datumOdovzdania ? datumKratko(z.datumOdovzdania) : ''}</span>}
        </div>
      </main>

      {tlac && (
        <div className="len-tlac">
          {tlac === 'ziadost' && <ZiadostNaTlac z={z} pest={pest ?? undefined} />}
          {tlac === 'stitok' && <StitokNaTlac z={z} pest={pest ?? undefined} />}
          {tlac === 'protokol' && <ProtokolNaTlac z={z} pest={pest ?? undefined} palenia={platnePalenia} zaplatene={uhrada?.zaplatene ?? 0} />}
        </div>
      )}

      {odovzdat && (
        <Dialog nadpis="Odovzdať destilát pestovateľovi?" varovanie={false}>
          <p style={{ fontSize: '1.2rem' }}>
            {cislo(platnePalenia.reduce((s, p) => s + p.litre, 0), 1)} l destilátu, {cislo(platnePalenia.reduce((s, p) => s + p.la, 0))} l a.
          </p>
          {zostava > 0 && <div className="oznam warn">Ešte nie je zaplatené {eur(zostava)}.</div>}
          <button
            className="btn acc big wide"
            onClick={async () => {
              await uloz('zakazky', { ...z, stav: 'odovzdana', datumOdovzdania: dnes() }, { akcia: 'odovzdaný destilát', popis: `${z.cislo}, ${z.menoPestovatela}` });
              setOdovzdat(false);
              setTlac('protokol');
            }}
          >
            Áno, odovzdať a vytlačiť protokol
          </button>
          <button className="btn wide" onClick={() => setOdovzdat(false)}>
            Ešte nie
          </button>
        </Dialog>
      )}
      {zrusit && (
        <Dialog nadpis="Zrušiť zákazku?">
          <p>Zákazka ostane v evidencii ako zrušená (napr. pestovateľ si kvas zobral späť).</p>
          <button
            className="btn prim big wide"
            onClick={async () => {
              await uloz('zakazky', { ...z, stav: 'zrusena' }, { akcia: 'zrušená zákazka', popis: `${z.cislo}, ${z.menoPestovatela}` });
              setZrusit(false);
            }}
          >
            Áno, zrušiť
          </button>
          <button className="btn wide" onClick={() => setZrusit(false)}>
            Nie
          </button>
        </Dialog>
      )}
      {novyKvas && (
        <Dialog nadpis="Pridať kvas" varovanie={false}>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            {nast.ovocie.map((o) => (
              <button key={o} className={'btn small ' + (novyKvas.ovocie === o ? 'prim' : '')} onClick={() => setNovyKvas({ ...novyKvas, ovocie: o })}>
                {o}
              </button>
            ))}
          </div>
          <label className="pole">
            Litre kvasu
            <div className="vstup">
              <input autoFocus inputMode="decimal" value={novyKvas.litre} onChange={(e) => setNovyKvas({ ...novyKvas, litre: e.target.value })} />
            </div>
          </label>
          {(!novyKvas.ovocie || !(citajCislo(novyKvas.litre) > 0)) && (
            <Dovod text={!novyKvas.ovocie ? 'Vyberte ovocie.' : 'Napíšte, koľko litrov kvasu priniesol.'} />
          )}
          <button
            className="btn acc big wide"
            disabled={!novyKvas.ovocie || !(citajCislo(novyKvas.litre) > 0)}
            onClick={async () => {
              await uloz('zakazky', { ...z, kvasy: [...z.kvasy, { id: uuid(), ovocie: novyKvas.ovocie, litre: citajCislo(novyKvas.litre) }] });
              setNovyKvas(null);
            }}
          >
            Pridať
          </button>
          <button className="btn wide" onClick={() => setNovyKvas(null)}>
            Zrušiť
          </button>
        </Dialog>
      )}
    </div>
  );
}

// ---------- tlačivá ----------
function HlavickaFirmy() {
  const f = useNastavenia().firma;
  return (
    <div>
      <b style={{ fontSize: '13pt' }}>{f.nazov}</b>
      <br />
      {f.adresa}
      {f.cisloPovolenia && (
        <>
          <br />
          Povolenie: {f.cisloPovolenia}
        </>
      )}
    </div>
  );
}

function UdajePestovatela({ pest, meno }: { pest?: Pestovatel; meno: string }) {
  return (
    <table>
      <tbody>
        <tr>
          <th style={{ width: '35%' }}>Meno a priezvisko</th>
          <td>{meno}</td>
        </tr>
        <tr>
          <th>Adresa trvalého pobytu</th>
          <td>{pest ? `${pest.ulica} ${pest.cisloDomu}, ${pest.psc} ${pest.obec}` : ''}</td>
        </tr>
        <tr>
          <th>Dátum narodenia</th>
          <td>{pest?.datumNarodenia ? datumKratko(pest.datumNarodenia) : ''}</td>
        </tr>
        <tr>
          <th>Číslo dokladu totožnosti</th>
          <td>{pest?.cisloOP ?? ''}</td>
        </tr>
        <tr>
          <th>Telefón</th>
          <td>{pest?.telefon ?? ''}</td>
        </tr>
      </tbody>
    </table>
  );
}

function ZiadostNaTlac({ z, pest }: { z: Zakazka; pest?: Pestovatel }) {
  return (
    <div className="doklad">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20 }}>
        <HlavickaFirmy />
        <div style={{ textAlign: 'right' }}>
          <h1>Žiadosť o vypálenie ovocného kvasu</h1>
          <b>Zákazka č. {z.cislo}</b>
          <br />
          prijaté {datumKratko(z.datumPrijatia)}
        </div>
      </div>
      <h3>Pestovateľ</h3>
      <UdajePestovatela pest={pest} meno={z.menoPestovatela} />
      <h3>Prijatý kvas</h3>
      <table>
        <thead>
          <tr>
            <th>Druh ovocia</th>
            <th>Množstvo kvasu</th>
            <th>Nádoby</th>
          </tr>
        </thead>
        <tbody>
          {z.kvasy.map((k) => (
            <tr key={k.id}>
              <td>{k.ovocie}</td>
              <td>{cislo(k.litre, 0)} l</td>
              <td>{k.nadoba ?? ''}</td>
            </tr>
          ))}
          <tr>
            <th>Spolu</th>
            <th>{cislo(sumaLitrov(z), 0)} l</th>
            <td />
          </tr>
        </tbody>
      </table>
      <h3>Vyhlásenie pestovateľa</h3>
      <p>
        Vyhlasujem, že kvas je pripravený z ovocia, ktoré som vypestoval alebo nadobudol pre vlastnú potrebu, a že destilát je určený na spotrebu mnou, členmi mojej
        domácnosti alebo mojimi hosťami a nebude predaný. V aktuálnom výrobnom období som v iných pestovateľských páleniciach vyrobil ............ l a.
      </p>
      <p>Svojím podpisom súhlasím so spracovaním uvedených osobných údajov pálenicou na účely evidencie podľa zákona o spotrebnej dani z alkoholických nápojov.</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '18mm' }}>
        <div>Dátum: {datumKratko(z.datumPrijatia)}</div>
        <div style={{ borderTop: '1px solid #000', width: '70mm', textAlign: 'center', paddingTop: 4 }}>podpis pestovateľa</div>
      </div>
    </div>
  );
}

function StitokNaTlac({ z, pest }: { z: Zakazka; pest?: Pestovatel }) {
  const nast = useNastavenia();
  return (
    <div className="stitok">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b style={{ fontSize: '20pt' }}>{z.cislo}</b>
        <span>{datumKratko(z.datumPrijatia)}</span>
      </div>
      <div style={{ fontSize: '18pt', fontWeight: 700 }}>{z.menoPestovatela}</div>
      <div>
        {pest?.obec ?? ''}
        {pest?.telefon ? `, ${pest.telefon}` : ''}
      </div>
      <div style={{ fontSize: '14pt', marginTop: 4 }}>
        {popisKvasov(z)}
        {z.kotol ? `, ${nazovKotla(nast, z.kotol)}` : ''}
      </div>
    </div>
  );
}

function ProtokolNaTlac({ z, pest, palenia, zaplatene }: { z: Zakazka; pest?: Pestovatel; palenia: Palenie[]; zaplatene: number }) {
  const spolu = (f: (p: Palenie) => number) => palenia.reduce((s, p) => s + f(p), 0);
  return (
    <div className="doklad">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 20 }}>
        <HlavickaFirmy />
        <div style={{ textAlign: 'right' }}>
          <h1>Protokol o odovzdaní destilátu</h1>
          <b>Zákazka č. {z.cislo}</b>
          <br />
          odovzdané {datumKratko(z.datumOdovzdania ?? dnes())}
        </div>
      </div>
      <h3>Pestovateľ</h3>
      <UdajePestovatela pest={pest} meno={z.menoPestovatela} />
      <h3>Vyrobený destilát</h3>
      <table>
        <thead>
          <tr>
            <th>Doklad</th>
            <th>Ovocie</th>
            <th>Kvas</th>
            <th>Destilát</th>
            <th>Pri 20 °C</th>
            <th>l a.</th>
            <th>Suma</th>
          </tr>
        </thead>
        <tbody>
          {palenia.map((p) => (
            <tr key={p.id}>
              <td>{p.cislo}</td>
              <td>{p.ovocie}</td>
              <td>{cislo(p.kvasL, 0)} l</td>
              <td>{cislo(p.litre, 1)} l</td>
              <td>{cislo(p.lieh20, 1)} %</td>
              <td>{cislo(p.la)}</td>
              <td>{eur(p.rozpis.spolu)}</td>
            </tr>
          ))}
          <tr>
            <th colSpan={3}>Spolu</th>
            <th>{cislo(spolu((p) => p.litre), 1)} l</th>
            <th />
            <th>{cislo(spolu((p) => p.la))}</th>
            <th>{eur(spolu((p) => p.rozpis.spolu))}</th>
          </tr>
        </tbody>
      </table>
      <p>
        Zaplatené: {eur(zaplatene)}
        {spolu((p) => p.rozpis.spolu) - zaplatene > 0.004 ? `, zostáva uhradiť ${eur(spolu((p) => p.rozpis.spolu) - zaplatene)}` : ''}.
      </p>
      <p>Pestovateľ svojím podpisom potvrdzuje, že destilát v uvedenom množstve prevzal.</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '18mm' }}>
        <div style={{ borderTop: '1px solid #000', width: '65mm', textAlign: 'center', paddingTop: 4 }}>odovzdal (pálenica)</div>
        <div style={{ borderTop: '1px solid #000', width: '65mm', textAlign: 'center', paddingTop: 4 }}>prevzal (pestovateľ)</div>
      </div>
    </div>
  );
}
