import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { House, IdentificationCard, MagnifyingGlass, MapPin, Plus, Signpost, UserPlus, Warning } from '@phosphor-icons/react';
import { Naseptavac, type Navrh } from '../ui/Naseptavac';
import { db, uloz, uuid, teraz, type Domacnost, type Pestovatel } from '../lib/db';
import { cislo, eur, LIMIT_ZNIZENA_SADZBA, vyrobneObdobie } from '../lib/calc';
import { datumKratko, Dovod, Topbar } from '../ui/common';
import type { UdajeOP } from '../lib/mrz';
import { adresyObce, cislaNaUlici, formatPsc, najdiObec, pscPreCislo, type AdresyObce } from '../lib/adresy';
import { najblizsiaUlica } from '../lib/adresaOP';
import { chybaRC, cifryRC, datumZRC, formatRC } from '../lib/rodneCislo';
import { SkenOP } from '../ui/SkenOP';

export function normAdresa(ulica: string, cislo: string, obec: string) {
  const ulicaCislo = `${ulica.trim()} ${cislo.trim()}`.trim();
  return [ulicaCislo, obec.trim()].filter(Boolean).join(', ').replace(/\s+/g, ' ');
}
const bezDiakritiky = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function hladajPestovatelov(vsetci: Pestovatel[], q: string) {
  const t = bezDiakritiky(q.trim());
  if (!t) return vsetci;
  return vsetci.filter((p) =>
    bezDiakritiky(`${p.priezvisko} ${p.meno} ${p.obec} ${p.cisloOP ?? ''} ${p.telefon ?? ''} ${p.rodneCislo ?? ''} ${cifryRC(p.rodneCislo ?? '')}`).includes(t),
  );
}

/** Uloží pestovateľa a priradí ho k domácnosti podľa adresy (nová adresa = nová domácnosť). */
export async function ulozPestovatela(p: Pestovatel, novy: boolean) {
  const adresa = normAdresa(p.ulica, p.cisloDomu, p.obec);
  const dom = (await db.domacnosti.toArray()).find((d) => !d.del && bezDiakritiky(d.adresa) === bezDiakritiky(adresa));
  let domacnostId = dom?.id;
  if (!domacnostId) {
    const d: Domacnost = { id: uuid(), upd: teraz(), adresa };
    await uloz('domacnosti', d);
    domacnostId = d.id;
  }
  return uloz('pestovatelia', { ...p, domacnostId }, {
    akcia: novy ? 'nový pestovateľ' : 'úprava pestovateľa',
    popis: `${p.priezvisko} ${p.meno}, ${adresa}`,
  });
}

type Obec = [string, string, string, string];

const normOP = (s?: string) => (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** MRZ píše mená bez diakritiky (Ä ako AE, Ö ako OE); porovnávame obe podoby. */
const normMeno = (s: string) => bezDiakritiky(s).replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/[^a-z]/g, '');

export interface VysledokOP {
  najdeny?: Pestovatel; // istá zhoda: rovnaké číslo OP, alebo meno + dátum narodenia
  podobni: Pestovatel[]; // rovnaké meno, ale bez dátumu narodenia na porovnanie
  predvyplnene: Partial<Pestovatel>;
}

/** Podľa údajov z OP nájde pestovateľa, alebo pripraví údaje na nového. */
export function najdiPodlaOP(vsetci: Pestovatel[], u: UdajeOP): VysledokOP {
  const op = normOP(u.cisloOP);
  const pr = normMeno(u.priezvisko),
    me = normMeno(u.meno.split(' ')[0] ?? '');
  const rovnakeMeno = vsetci.filter((p) => normMeno(p.priezvisko) === pr && (!me || normMeno(p.meno).startsWith(me) || me.startsWith(normMeno(p.meno))));
  const rc = cifryRC(u.rodneCislo ?? '');
  const najdeny =
    vsetci.find((p) => op && normOP(p.cisloOP) === op) ??
    vsetci.find((p) => rc && cifryRC(p.rodneCislo ?? '') === rc) ??
    (pr ? rovnakeMeno.find((p) => p.datumNarodenia && p.datumNarodenia === u.datumNarodenia) : undefined);
  // Diakritiku mena skúsime vziať od iného pestovateľa s rovnakým menom (napr. Novakova -> Nováková).
  const priezvisko = vsetci.find((p) => normMeno(p.priezvisko) === pr)?.priezvisko ?? u.priezvisko;
  const meno = vsetci.find((p) => normMeno(p.meno) === normMeno(u.meno))?.meno ?? u.meno;
  return {
    najdeny,
    podobni: najdeny || !pr ? [] : rovnakeMeno.filter((p) => !p.datumNarodenia),
    predvyplnene: { ...udajeDoFormulara(u), priezvisko, meno },
  };
}

/** Údaje z OP v tvare pestovateľa (len tie, ktoré sa podarilo prečítať). */
export function udajeDoFormulara(u: UdajeOP): Partial<Pestovatel> {
  const out: Partial<Pestovatel> = {};
  if (u.priezvisko) out.priezvisko = u.priezvisko;
  if (u.meno) out.meno = u.meno;
  if (u.cisloOP) out.cisloOP = u.cisloOP;
  if (u.datumNarodenia) out.datumNarodenia = u.datumNarodenia;
  if (u.rodneCislo) out.rodneCislo = u.rodneCislo;
  const a = u.adresa;
  if (a?.obec) Object.assign(out, { obec: a.obec, psc: a.psc, okres: a.okres, kraj: a.kraj, ulica: a.ulica, cisloDomu: a.cisloDomu });
  return out;
}

/** Čo sa z preukazu prečítalo a čo treba skontrolovať, na zobrazenie nad formulárom. */
export function OznamZOP({ u }: { u: Partial<Pestovatel> }) {
  const chyba = [!u.rodneCislo && 'rodné číslo', !u.obec && 'adresu'].filter(Boolean);
  return (
    <div className="oznam ok">
      <IdentificationCard size={30} weight="duotone" />
      <span>
        Údaje z preukazu sú vyplnené{u.rodneCislo ? ', aj rodné číslo' : ''}
        {u.obec ? ' a adresa' : ''}. Skontrolujte ich a mäkčene v mene.
        {chyba.length > 0 && (
          <>
            {' '}
            <b>Doplňte {chyba.join(' a ')}</b>, nepodarilo sa ich prečítať.
          </>
        )}
      </span>
    </div>
  );
}

/** Existujúcemu pestovateľovi doplní číslo OP, dátum narodenia a rodné číslo, ak sa zmenili alebo chýbali. Adresu nemení. */
export async function doplnUdajeZOP(p: Pestovatel, u: Pick<UdajeOP, 'cisloOP' | 'datumNarodenia' | 'rodneCislo'>) {
  const novy = {
    ...p,
    cisloOP: u.cisloOP || p.cisloOP,
    datumNarodenia: u.datumNarodenia || p.datumNarodenia,
    rodneCislo: u.rodneCislo || p.rodneCislo,
  };
  if (normOP(p.cisloOP) === normOP(novy.cisloOP) && p.datumNarodenia === novy.datumNarodenia && cifryRC(p.rodneCislo ?? '') === cifryRC(novy.rodneCislo ?? '')) return p;
  return uloz('pestovatelia', novy, { akcia: 'úprava pestovateľa', popis: `${p.priezvisko} ${p.meno}: údaje z OP` });
}

export function FormularPestovatela({
  povodny,
  predvyplnene,
  hore,
  onUlozene,
  onZrusit,
}: {
  povodny?: Pestovatel;
  predvyplnene?: Partial<Pestovatel>;
  hore?: ReactNode;
  onUlozene: (p: Pestovatel) => void;
  onZrusit: () => void;
}) {
  const [p, setP] = useState<Pestovatel>(
    povodny ?? { id: uuid(), upd: teraz(), meno: '', priezvisko: '', ulica: '', cisloDomu: '', obec: '', psc: '', domacnostId: '', smsSuhlas: true, ...predvyplnene },
  );
  const [obce, setObce] = useState<Obec[]>([]);
  const [chyba, setChyba] = useState('');
  const [sken, setSken] = useState(false);
  const [zPreukazu, setZPreukazu] = useState<Partial<Pestovatel> | null>(null);
  // Po skene: ulicu a PSČ spresníme podľa Registra adries, keď sa načíta (oprava preklepov a mäkčeňov z čítania).
  const [spresnitAdresu, setSpresnitAdresu] = useState(!!predvyplnene?.obec && !povodny);
  useEffect(() => {
    import('../data/obce.json').then((m) => setObce(m.default as Obec[]));
  }, []);
  const set = (k: keyof Pestovatel, v: unknown) => setP((x) => ({ ...x, [k]: v }));
  const navrhyObci = useMemo((): Navrh[] => {
    const t = bezDiakritiky(p.obec.trim());
    if (t.length < 2) return [];
    const zaciatok = obce.filter((o) => bezDiakritiky(o[0]).startsWith(t));
    const vnutri = obce.filter((o) => !bezDiakritiky(o[0]).startsWith(t) && bezDiakritiky(o[0]).includes(t));
    const videne = new Set<string>();
    return [...zaciatok, ...vnutri]
      .filter((o) => {
        const k = o[0] + o[1] + o[2];
        if (videne.has(k)) return false;
        videne.add(k);
        return true;
      })
      .slice(0, 40)
      .map((o) => ({ kluc: o[0] + '|' + o[1] + '|' + o[2], hodnota: o[0], nazov: o[0], popis: `okres ${o[2]}, ${o[3]}`, znacka: o[1] }));
  }, [p.obec, obce]);
  const viacRovnakych = navrhyObci.length > 1 && navrhyObci.filter((n) => bezDiakritiky(n.nazov) === bezDiakritiky(navrhyObci[0].nazov)).length > 1;
  // Ulice a čísla domov z Registra adries pre zvolenú obec.
  const [adresy, setAdresy] = useState<AdresyObce | null>(null);
  useEffect(() => {
    let zrusene = false;
    const t = setTimeout(async () => {
      const id = await najdiObec(p.obec, p.psc);
      const a = id != null ? await adresyObce(id) : null;
      if (!zrusene) setAdresy(a);
    }, 250);
    return () => {
      zrusene = true;
      clearTimeout(t);
    };
    // PSČ sa mení aj výberom čísla domu, obec stačí hľadať pri zmene názvu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.obec]);
  const ulice = useMemo(() => (adresy ? Object.keys(adresy).filter(Boolean) : []), [adresy]);
  useEffect(() => {
    if (!spresnitAdresu || !adresy) return;
    setSpresnitAdresu(false);
    setP((x) => {
      const ulica = x.ulica && !adresy[x.ulica] ? (najblizsiaUlica(ulice, x.ulica) ?? x.ulica) : x.ulica;
      const psc = x.cisloDomu ? pscPreCislo(adresy, adresy[ulica] ? ulica : '', x.cisloDomu) : null;
      return { ...x, ulica, ...(psc ? { psc: formatPsc(psc) } : {}) };
    });
  }, [spresnitAdresu, adresy, ulice]);
  const poSkene = (u: UdajeOP) => {
    setSken(false);
    const n = udajeDoFormulara(u);
    // Meno s diakritikou, ktoré už je vyplnené, neprepíšeme verziou bez mäkčeňov z MRZ.
    if (n.priezvisko && normMeno(n.priezvisko) === normMeno(p.priezvisko)) delete n.priezvisko;
    if (n.meno && normMeno(n.meno) === normMeno(p.meno)) delete n.meno;
    setP((x) => ({ ...x, ...n }));
    setZPreukazu(n);
    if (n.obec) setSpresnitAdresu(true);
  };
  const bezUlic = !!adresy && ulice.length === 0;
  const navrhyUlic = useMemo((): Navrh[] => {
    if (!adresy || ulice.includes(p.ulica)) return [];
    const t = bezDiakritiky(p.ulica.trim());
    const zaciatok = ulice.filter((u) => !t || bezDiakritiky(u).startsWith(t));
    const vnutri = t ? ulice.filter((u) => !bezDiakritiky(u).startsWith(t) && bezDiakritiky(u).includes(t)) : [];
    return [...zaciatok, ...vnutri].slice(0, 80).map((u) => {
      const pocet = Object.values(adresy[u]).reduce((a, c) => a + c.length, 0);
      return { kluc: u, hodnota: u, nazov: u, znacka: `${pocet} ${pocet === 1 ? 'dom' : pocet < 5 ? 'domy' : 'domov'}` };
    });
  }, [adresy, ulice, p.ulica]);
  const navrhyCisel = useMemo(() => {
    if (!adresy) return [];
    const ul = adresy[p.ulica] ? p.ulica : bezUlic || !p.ulica ? '' : null;
    if (ul == null) return [];
    const c = p.cisloDomu.trim();
    return cislaNaUlici(adresy, ul)
      .filter((x) => x.cislo !== c && (!c || x.cislo.startsWith(c) || x.cislo.split('/').some((y) => y.startsWith(c))))
      .slice(0, 120)
      .map((x): Navrh => ({ kluc: x.cislo + '|' + x.psc, hodnota: x.cislo, nazov: x.cislo, znacka: formatPsc(x.psc) }));
  }, [adresy, p.ulica, p.cisloDomu, bezUlic]);
  const vyberCislo = (c: string) => {
    const ul = adresy && adresy[p.ulica] ? p.ulica : '';
    const psc = adresy ? pscPreCislo(adresy, ul, c) : null;
    setP((x) => ({ ...x, cisloDomu: c, ...(psc ? { psc: formatPsc(psc) } : {}) }));
  };
  const vyberObec = (nazov: string) => {
    const o = obce.find((x) => x[0] === nazov);
    if (o) setP((x) => ({ ...x, obec: o[0], psc: o[1], okres: o[2], kraj: o[3] }));
    else set('obec', nazov);
  };
  const chyba2 = [!p.meno.trim() && 'meno', !p.priezvisko.trim() && 'priezvisko', !p.obec.trim() && 'obec'].filter(Boolean) as string[];
  const chybaRodneho = chybaRC(p.rodneCislo, p.datumNarodenia);
  const dovodUlozenia = chyba2.length ? 'Ešte treba vyplniť: ' + chyba2.join(', ') + '.' : chybaRodneho;
  const uloz = async () => {
    if (dovodUlozenia) {
      setChyba(dovodUlozenia);
      return;
    }
    const r = await ulozPestovatela({ ...p, rodneCislo: p.rodneCislo ? formatRC(p.rodneCislo) : undefined }, !povodny);
    onUlozene(r);
  };
  const pole = (k: keyof Pestovatel, label: string, o: { type?: string; cely?: boolean; placeholder?: string } = {}) => (
    <label className={'pole' + (o.cely ? ' cely' : '')}>
      {label}
      <div className="vstup">
        <input className="malo" type={o.type ?? 'text'} value={(p[k] as string) ?? ''} placeholder={o.placeholder} onChange={(e) => set(k, e.target.value)} />
      </div>
    </label>
  );
  return (
    <div className="stack" style={{ gap: 18 }}>
      {sken && <SkenOP onNacitane={poSkene} onZrusit={() => setSken(false)} />}
      {zPreukazu ? <OznamZOP u={zPreukazu} /> : hore}
      <div className="row">
        <button className="btn prim" onClick={() => setSken(true)}>
          <IdentificationCard size={28} weight="duotone" /> Načítať z občianskeho preukazu
        </button>
        <span className="muted small grow">Odfoťte zadnú stranu preukazu: vyplní sa meno, dátum narodenia, číslo OP, rodné číslo aj adresa.</span>
      </div>
      {chyba && <div className="oznam err">{chyba}</div>}
      <div className="formular">
        {pole('meno', 'Meno')}
        {pole('priezvisko', 'Priezvisko')}
        {pole('titul', 'Titul')}
        {pole('datumNarodenia', 'Dátum narodenia', { type: 'date' })}
        {pole('cisloOP', 'Číslo občianskeho preukazu')}
        <label className="pole">
          Rodné číslo
          <div className="vstup">
            <input
              className="malo"
              inputMode="numeric"
              placeholder="napr. 655218/1234"
              value={p.rodneCislo ?? ''}
              onChange={(e) => set('rodneCislo', e.target.value)}
              onBlur={() => {
                if (!p.rodneCislo) return;
                const rc = formatRC(p.rodneCislo);
                const d = datumZRC(rc);
                setP((x) => ({ ...x, rodneCislo: rc, ...(!x.datumNarodenia && d && !chybaRC(rc) ? { datumNarodenia: d.datum } : {}) }));
              }}
            />
          </div>
          {chybaRodneho && <span style={{ color: 'var(--err)', fontWeight: 500, fontSize: '1rem' }}>{chybaRodneho}</span>}
        </label>
        {pole('telefon', 'Telefón', { type: 'tel', placeholder: '+421 9xx xxx xxx' })}
        <Naseptavac
          label="Obec"
          value={p.obec}
          onChange={vyberObec}
          navrhy={navrhyObci}
          onVyber={(n) => {
            const [nazov, psc, okres] = n.kluc.split('|');
            const o = obce.find((x) => x[0] === nazov && x[1] === psc && x[2] === okres);
            if (o) setP((x) => ({ ...x, obec: o[0], psc: o[1], okres: o[2], kraj: o[3] }));
          }}
          placeholder="Začnite písať názov obce"
          ikona={<MapPin size={26} weight="duotone" />}
          nadpis={viacRovnakych ? 'Viac obcí s rovnakým názvom, vyberte podľa okresu' : undefined}
        />
        {pole('psc', 'PSČ')}
        <Naseptavac
          label="Ulica"
          value={p.ulica}
          onChange={(v) => set('ulica', v)}
          navrhy={navrhyUlic}
          onVyber={(n) => setP((x) => ({ ...x, ulica: n.hodnota, cisloDomu: '' }))}
          placeholder={adresy ? (bezUlic ? 'Obec nemá ulice, stačí číslo domu' : 'Vyberte alebo napíšte ulicu') : ''}
          ikona={<Signpost size={26} weight="duotone" />}
          nadpis={adresy ? `Ulice v obci ${p.obec} (${ulice.length})` : undefined}
        />
        <Naseptavac
          label="Číslo domu"
          value={p.cisloDomu}
          onChange={vyberCislo}
          navrhy={navrhyCisel}
          onVyber={(n) => vyberCislo(n.hodnota)}
          placeholder={navrhyCisel.length ? 'Vyberte číslo' : ''}
          ikona={<House size={26} weight="duotone" />}
          nadpis={adresy ? `Čísla domov${p.ulica ? ' na ulici ' + p.ulica : ''} (súpisné / orientačné)` : undefined}
          mriezka
        />
        {adresy && <p className="muted small cely">Ulice a čísla domov sa ponúkajú zo štátneho Registra adries. Po výbere čísla sa doplní PSČ.</p>}
        {pole('email', 'E-mail', { type: 'email' })}
        {pole('poznamka', 'Poznámka')}
        <label className="prepinac cely">
          <span>
            <b>Posielať SMS</b>
            <br />
            <span className="muted small">pripomienka termínu a správa, že destilát je hotový</span>
          </span>
          <input type="checkbox" checked={!!p.smsSuhlas} onChange={(e) => set('smsSuhlas', e.target.checked)} />
        </label>
        <label className="pole cely">
          Nesmie páliť (dôvod, prázdne = môže)
          <div className="vstup">
            <input className="malo" value={p.zakazany ?? ''} onChange={(e) => set('zakazany', e.target.value)} />
          </div>
        </label>
      </div>
      <div className="between">
        <button className="btn" onClick={onZrusit}>
          Zrušiť
        </button>
        <Dovod text={dovodUlozenia} />
        <button className="btn acc big" onClick={uloz}>
          Uložiť pestovateľa
        </button>
      </div>
    </div>
  );
}

export function ZoznamPestovatelov() {
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const vsetci = useLiveQuery(() => db.pestovatelia.orderBy('priezvisko').filter((p) => !p.del).toArray(), [], []);
  const zoz = hladajPestovatelov(vsetci, q).slice(0, 200);
  return (
    <>
      <Topbar title="Pestovatelia" />
      <main className="obsah">
        <div className="row">
          <div className="vstup grow aktivny">
            <MagnifyingGlass size={30} weight="duotone" />
            <input autoFocus placeholder="Priezvisko, meno, obec alebo číslo OP" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Link className="btn acc big" to="/pestovatelia/novy">
            <UserPlus size={30} weight="duotone" /> Nový pestovateľ
          </Link>
        </div>
        <div className="card flush">
          {zoz.length === 0 && <div className="prazdne">Nikto sa nenašiel.</div>}
          {zoz.map((p) => (
            <div className="riadok" key={p.id} style={{ cursor: 'pointer' }} onClick={() => nav('/pestovatelia/' + p.id)}>
              <div className="grow">
                <div className="meno">
                  {p.priezvisko} {p.meno}
                </div>
                <div className="muted">
                  {normAdresa(p.ulica, p.cisloDomu, p.obec)}
                  {p.telefon ? ' · ' + p.telefon : ''}
                </div>
              </div>
              {p.zakazany && (
                <span className="chip err">
                  <Warning size={22} weight="duotone" /> Nesmie páliť
                </span>
              )}
            </div>
          ))}
        </div>
      </main>
    </>
  );
}

export function NovyPestovatel() {
  const nav = useNavigate();
  return (
    <>
      <Topbar title="Nový pestovateľ" />
      <main className="obsah" style={{ maxWidth: 1000 }}>
        <FormularPestovatela onUlozene={(p) => nav('/pestovatelia/' + p.id, { replace: true })} onZrusit={() => nav(-1)} />
      </main>
    </>
  );
}

export function DetailPestovatela() {
  const { id } = useParams();
  const nav = useNavigate();
  const [uprava, setUprava] = useState(false);
  const p = useLiveQuery(() => db.pestovatelia.get(id!), [id]);
  const obd = vyrobneObdobie(new Date());
  const palenia = useLiveQuery(
    async () => (p ? (await db.palenia.where('domacnostId').equals(p.domacnostId).toArray()).filter((x) => !x.del) : []),
    [p?.domacnostId],
    [],
  );
  const clenovia = useLiveQuery(async () => (p ? (await db.pestovatelia.where('domacnostId').equals(p.domacnostId).toArray()).filter((x) => !x.del) : []), [p?.domacnostId], []);
  if (!p) return <Topbar title="Pestovateľ" />;
  const tohtoRoka = palenia.filter((x) => x.obdobie === obd.kod && x.stav !== 'stornovane');
  const spotreba = tohtoRoka.reduce((s, x) => s + x.la, 0);
  return (
    <>
      <Topbar title={`${p.priezvisko} ${p.meno}`} />
      <main className="obsah">
        {uprava ? (
          <FormularPestovatela povodny={p} onUlozene={() => setUprava(false)} onZrusit={() => setUprava(false)} />
        ) : (
          <>
            {p.zakazany && (
              <div className="oznam err">
                <Warning size={32} weight="duotone" /> Nesmie páliť: {p.zakazany}
              </div>
            )}
            <div className="row">
              <div className="card grow stack">
                <h2>Údaje</h2>
                <div className="grid2">
                  <div>
                    <span className="muted">Adresa</span>
                    <br />
                    {normAdresa(p.ulica, p.cisloDomu, p.obec)}, {p.psc}
                  </div>
                  <div>
                    <span className="muted">Dátum narodenia</span>
                    <br />
                    {p.datumNarodenia ? datumKratko(p.datumNarodenia) : '–'}
                  </div>
                  <div>
                    <span className="muted">Občiansky preukaz</span>
                    <br />
                    {p.cisloOP || '–'}
                  </div>
                  <div>
                    <span className="muted">Rodné číslo</span>
                    <br />
                    {p.rodneCislo || '–'}
                  </div>
                  <div>
                    <span className="muted">Telefón</span>
                    <br />
                    {p.telefon || '–'} {p.smsSuhlas ? '' : '(bez SMS)'}
                  </div>
                </div>
                <div className="row">
                  <button className="btn" onClick={() => setUprava(true)}>
                    Upraviť údaje
                  </button>
                  <button className="btn acc" onClick={() => nav('/palenie/1?pestovatel=' + p.id)} disabled={!!p.zakazany}>
                    <Plus size={26} /> Nové pálenie
                  </button>
                </div>
              </div>
              <div className="card stack" style={{ width: 420 }}>
                <h2>Domácnosť, sezóna {obd.kod}</h2>
                <div className="udaj">
                  <div className="n">Vyrobené so zníženou sadzbou z limitu {LIMIT_ZNIZENA_SADZBA} l a.</div>
                  <div className="h">{cislo(Math.min(spotreba, LIMIT_ZNIZENA_SADZBA))} l a.</div>
                </div>
                <div className="lista">
                  <div style={{ width: Math.min(100, (spotreba / LIMIT_ZNIZENA_SADZBA) * 100) + '%' }} />
                </div>
                <span className="muted">
                  Zostáva {cislo(Math.max(0, LIMIT_ZNIZENA_SADZBA - spotreba))} l a. Členovia: {clenovia.map((c) => c.meno + ' ' + c.priezvisko).join(', ')}
                </span>
              </div>
            </div>
            <div className="card flush">
              <table className="tab">
                <thead>
                  <tr>
                    <th>Doklad</th>
                    <th>Dátum</th>
                    <th>Kto</th>
                    <th>Ovocie</th>
                    <th className="cis">l a.</th>
                    <th className="cis">Suma</th>
                  </tr>
                </thead>
                <tbody>
                  {palenia
                    .sort((a, b) => b.datum.localeCompare(a.datum))
                    .map((x) => (
                      <tr key={x.id} className="klik" onClick={() => nav('/doklad/' + x.id)}>
                        <td>
                          {x.cislo} {x.stav === 'stornovane' && <span className="chip err">storno</span>}
                        </td>
                        <td>{datumKratko(x.datum)}</td>
                        <td>{x.menoPestovatela}</td>
                        <td>{x.ovocie}</td>
                        <td className="cis">{cislo(x.la)}</td>
                        <td className="cis">{eur(x.rozpis.spolu)}</td>
                      </tr>
                    ))}
                  {palenia.length === 0 && (
                    <tr>
                      <td colSpan={6} className="prazdne">
                        Zatiaľ žiadne pálenie.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </main>
    </>
  );
}
