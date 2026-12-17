// Nové pálenie v štyroch krokoch: Kto páli, Meranie, Doklad, Zaplatiť (posledný krok je na obrazovke dokladu).
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ArrowRight, CheckCircle, IdentificationCard, MagnifyingGlass, Microphone, UserPlus, Warning } from '@phosphor-icons/react';
import {
  casTeraz,
  dalsieCisloDokladu,
  db,
  dnes,
  nazovKotla,
  idZariadenia,
  poslednePocitadlo,
  prihlaseny,
  setMeta,
  teraz,
  uloz,
  uuid,
  vyrobeneDomacnost,
  type Palenie as TPalenie,
  type Pestovatel,
} from '../lib/db';
import {
  cislo,
  citajCislo,
  eur,
  LIMIT_ZNIZENA_SADZBA,
  litreAlkoholu,
  litreZPocitadla,
  prepocetNa20,
  rozdelLimit,
  sadzbyKDatumu,
  vypocitajCenu,
  vyrobneObdobie,
} from '../lib/calc';
import { skontrolujMeranie, type Upozornenie } from '../lib/checks';
import { Dialog, Dovod, Topbar, useNastavenia } from '../ui/common';
import { doplnUdajeZOP, FormularPestovatela, OznamZOP, hladajPestovatelov, najdiPodlaOP, normAdresa, type VysledokOP } from './Pestovatelia';
import { SkenOP } from '../ui/SkenOP';
import { HlasTlacidlo } from '../ui/Hlas';
import { zapisPalenieDoZakazky } from '../lib/zakazky';
import type { UdajeOP } from '../lib/mrz';

interface Rozpracovane {
  pestovatelId?: string;
  terminId?: string;
  zakazkaId?: string;
  kvasId?: string;
  pocitadloPredRucne?: string; // keď sa počítadlo vynulovalo alebo vymenilo
  ovocie: string;
  kvasL: string;
  kotol: number;
  inePaleniceLA: string;
  pocitadloPo: string;
  lieh: string;
  teplota: string;
  zlavaPct: string;
  drevo: boolean;
  odpad: boolean;
  potvrdene: string[];
  hlasMeno?: { meno: string; priezvisko: string }; // povedaný pestovateľ, ktorý nie je v zozname
}

const PRAZDNE: Rozpracovane = {
  ovocie: '',
  kvasL: '',
  kotol: 1,
  inePaleniceLA: '',
  pocitadloPo: '',
  lieh: '',
  teplota: '',
  zlavaPct: '',
  drevo: false,
  odpad: false,
  potvrdene: [],
};

function useRozpracovane(): [Rozpracovane, (z: Partial<Rozpracovane>) => void, () => void] {
  const [r, setR] = useState<Rozpracovane>(() => {
    try {
      return { ...PRAZDNE, ...JSON.parse(sessionStorage.getItem('palenie') || '{}') };
    } catch {
      return PRAZDNE;
    }
  });
  useEffect(() => sessionStorage.setItem('palenie', JSON.stringify(r)), [r]);
  return [r, (z) => setR((x) => ({ ...x, ...z })), () => setR(PRAZDNE)];
}

const NAPOVEDY: Record<number, string> = {
  1: '„Ján Novák, slivky, dvesto litrov kvasu, kotol dva.“ Môžete povedať aj meranie.',
  2: '„Počítadlo tisíc päťsto tridsať, liehomer päťdesiatdva celá štyri, teplota osemnásť stupňov.“',
  3: '„Zľava desať percent, drevo áno, odpad nie.“',
};

/** Mikrofón v hornej lište: vyplní pálenie z povedanej vety (po potvrdení). */
function HlasPalenie({ krok, r, set, velke }: { krok: number; r: Rozpracovane; set: (z: Partial<Rozpracovane>) => void; velke?: boolean }) {
  return (
    <HlasTlacidlo
      velke={velke}
      napoveda={NAPOVEDY[krok]}
      onPouzit={({ v, pestovatel }) => {
        const s = (n?: number) => (n == null ? undefined : String(n).replace('.', ','));
        const z: Partial<Rozpracovane> = {};
        if (pestovatel && pestovatel.id !== r.pestovatelId && (krok === 1 || !r.pestovatelId))
          Object.assign(z, { pestovatelId: pestovatel.id, terminId: undefined, zakazkaId: undefined, kvasId: undefined, hlasMeno: undefined });
        else if (!pestovatel && v.menoNove && (krok === 1 || !r.pestovatelId)) Object.assign(z, { pestovatelId: undefined, hlasMeno: v.menoNove });
        if (v.ovocie) z.ovocie = v.ovocie;
        if (v.kvasL != null) z.kvasL = s(v.kvasL);
        if (v.kotol != null) z.kotol = v.kotol;
        if (v.inePaleniceLA != null) z.inePaleniceLA = s(v.inePaleniceLA);
        if (v.pocitadloPo != null) z.pocitadloPo = s(v.pocitadloPo);
        if (v.lieh != null) z.lieh = s(v.lieh);
        if (v.teplota != null) z.teplota = s(v.teplota);
        if (v.zlavaPct != null) z.zlavaPct = s(v.zlavaPct);
        if (v.drevo != null) z.drevo = v.drevo;
        if (v.odpad != null) z.odpad = v.odpad;
        set(z);
      }}
    />
  );
}

/** Prečo sa nedá pokračovať: zobrazí sa vedľa vypnutého tlačidla. */
export function Kroky({ krok }: { krok: number }) {
  const nazvy = ['Kto páli', 'Meranie', 'Doklad', 'Zaplatiť'];
  return (
    <div className="kroky">
      {nazvy.map((n, i) => (
        <div key={n} className={'krok ' + (i + 1 < krok ? 'hotovy' : i + 1 === krok ? 'aktualny' : '')}>
          <span>
            {i + 1}&nbsp;&nbsp;{n}
          </span>
          {i + 1 < krok && <CheckCircle size={26} weight="duotone" />}
        </div>
      ))}
    </div>
  );
}

export function Palenie() {
  const { krok = '1' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const nast = useNastavenia();
  const [r, set, vymaz] = useRozpracovane();
  const k = Number(krok);

  // predvyplnenie z termínu alebo z detailu pestovateľa
  useEffect(() => {
    const pid = params.get('pestovatel');
    const tid = params.get('termin');
    const zid = params.get('zakazka');
    const kid = params.get('kvas');
    if (pid) set({ ...PRAZDNE, pestovatelId: pid });
    if (zid) {
      db.zakazky.get(zid).then((z) => {
        const kv = z?.kvasy.find((x) => x.id === kid) ?? z?.kvasy.find((x) => !x.palenieId);
        if (z && kv)
          set({ ...PRAZDNE, zakazkaId: z.id, kvasId: kv.id, terminId: z.terminId, pestovatelId: z.pestovatelId, ovocie: kv.ovocie, kvasL: String(kv.litre), kotol: z.kotol ?? PRAZDNE.kotol });
      });
    }
    if (tid) {
      db.terminy.get(tid).then((t) => {
        if (t) set({ ...PRAZDNE, terminId: t.id, pestovatelId: t.pestovatelId, ovocie: t.ovocie ?? '', kvasL: t.kvasL ? String(t.kvasL) : '', kotol: t.kotol });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pestQ = useLiveQuery(async () => (r.pestovatelId ? ((await db.pestovatelia.get(r.pestovatelId)) ?? null) : null), [r.pestovatelId]);
  const pest = pestQ ?? undefined;
  const obd = vyrobneObdobie(dnes());
  const uzVyrobene = useLiveQuery(async () => (pest ? vyrobeneDomacnost(pest.domacnostId, obd.kod) : 0), [pest?.domacnostId, obd.kod], 0);
  const pocitadloUlozene = useLiveQuery(() => poslednePocitadlo(r.kotol), [r.kotol], null);
  const pocitadloPred = r.pocitadloPredRucne && Number.isFinite(citajCislo(r.pocitadloPredRucne)) ? citajCislo(r.pocitadloPredRucne) : pocitadloUlozene;

  const titul = pest ? `${pest.meno} ${pest.priezvisko}${r.ovocie ? ', ' + r.ovocie.toLowerCase() : ''}` : 'Nové pálenie';

  // ---------- výpočty ----------
  const v = useMemo(() => {
    const po = citajCislo(r.pocitadloPo);
    const lieh = citajCislo(r.lieh);
    const tep = citajCislo(r.teplota);
    const litre = pocitadloPred != null && Number.isFinite(po) ? litreZPocitadla(pocitadloPred, po) : NaN;
    const lieh20 = Number.isFinite(lieh) && Number.isFinite(tep) ? prepocetNa20(lieh, tep) : null;
    const la = lieh20 != null && Number.isFinite(litre) && litre > 0 ? litreAlkoholu(litre, lieh20) : NaN;
    const ine = Number.isFinite(citajCislo(r.inePaleniceLA)) ? citajCislo(r.inePaleniceLA) : 0;
    const pred = (uzVyrobene ?? 0) + ine;
    const lim = Number.isFinite(la) ? rozdelLimit(la, pred) : null;
    const sadzby = sadzbyKDatumu(nast.sadzby, dnes());
    const zlava = Number.isFinite(citajCislo(r.zlavaPct)) ? citajCislo(r.zlavaPct) : 0;
    const rozpis =
      lim && sadzby
        ? vypocitajCenu({ la, znizena: lim.znizena, plna: lim.plna, sadzby, cennik: nast.cennik, zlavaPct: zlava, drevo: r.drevo, odpad: r.odpad })
        : null;
    return { po, lieh, tep, litre, lieh20, la, ine, pred, lim, sadzby, zlava, rozpis };
  }, [r, pocitadloPred, uzVyrobene, nast]);

  if (k === 1) return <Krok1 r={r} set={set} pest={pest} uzVyrobene={uzVyrobene ?? 0} titul={titul} />;

  if (pestQ === undefined) return null; // načítava sa
  if (!pest) {
    // bez pestovateľa sa nedá pokračovať
    setTimeout(() => nav('/palenie/1', { replace: true }));
    return null;
  }

  if (k === 2) return <Krok2 r={r} set={set} v={v} pocitadloPred={pocitadloPred ?? null} titul={titul} />;

  // ---------- krok 3 ----------
  const ulozit = async () => {
    if (!v.rozpis || !v.lim || !v.sadzby || v.lieh20 == null) return;
    const rok = new Date().getFullYear();
    const p: TPalenie = {
      id: uuid(),
      upd: teraz(),
      cislo: await dalsieCisloDokladu(r.kotol, rok),
      kotol: r.kotol,
      datum: dnes(),
      cas: casTeraz(),
      obdobie: obd.kod,
      pestovatelId: pest.id,
      domacnostId: pest.domacnostId,
      menoPestovatela: `${pest.titul ? pest.titul + ' ' : ''}${pest.meno} ${pest.priezvisko}`,
      ovocie: r.ovocie,
      kvasL: citajCislo(r.kvasL) || 0,
      pocitadloPred: pocitadloPred ?? null,
      pocitadloPo: v.po,
      litre: v.litre,
      liehNamerany: v.lieh,
      teplota: v.tep,
      lieh20: v.lieh20,
      la: v.la,
      uzVyrobeneLA: v.pred,
      inePaleniceLA: v.ine,
      znizena: v.lim.znizena,
      plna: v.lim.plna,
      sadzby: v.sadzby,
      cennik: nast.cennik,
      zlavaPct: v.zlava,
      drevo: r.drevo,
      odpad: r.odpad,
      rozpis: v.rozpis,
      stav: 'uzavrete',
      zakazkaId: r.zakazkaId,
      kvasId: r.kvasId,
      potvrdeneUpozornenia: r.potvrdene,
      zariadenie: await idZariadenia(),
      obsluha: await prihlaseny(),
    };
    await uloz('palenia', p, { akcia: 'nové pálenie', popis: `${p.cislo}, ${p.menoPestovatela}, ${cislo(p.la)} l a., ${eur(p.rozpis.spolu)}` });
    if (r.zakazkaId && r.kvasId) await zapisPalenieDoZakazky(r.zakazkaId, r.kvasId, p.id);
    if (r.terminId) {
      const t = await db.terminy.get(r.terminId);
      if (t) await uloz('terminy', { ...t, stav: 'hotovo', palenieId: p.id, smsHotovo: t.smsHotovo === 'vypnuta' ? 'vypnuta' : 'naplanovana' });
    }
    await setMeta('posledny-doklad', p.id);
    vymaz();
    sessionStorage.removeItem('palenie');
    nav('/doklad/' + p.id + '?platba=1&novy=1', { replace: true });
  };

  const rz = v.rozpis;
  return (
    <div className="app">
      <Topbar title={titul}>
        <HlasPalenie krok={3} r={r} set={set} />
      </Topbar>
      <main className="obsah">
        <Kroky krok={3} />
        {!v.sadzby && <div className="oznam err">Chýbajú sadzby spotrebnej dane platné k dnešnému dňu. Doplňte ich v Nastaveniach.</div>}
        {rz && v.lim && (
          <div className="row">
            <div className="card grow stack">
              <div className="between">
                <h2>Na úhradu</h2>
                <span style={{ fontSize: '3rem', fontWeight: 700 }}>{eur(rz.spolu)}</span>
              </div>
              <table className="tab">
                <tbody>
                  <tr>
                    <td>
                      Spotrebná daň, znížená sadzba
                      <br />
                      <span className="muted small">
                        {cislo(v.lim.znizena)} l a. × {eur(v.sadzby!.znizenaZaHl)} za hl a.
                      </span>
                    </td>
                    <td className="cis">{eur(rz.danZnizena)}</td>
                  </tr>
                  {v.lim.plna > 0 && (
                    <tr>
                      <td>
                        Spotrebná daň, plná sadzba
                        <br />
                        <span className="muted small">
                          {cislo(v.lim.plna)} l a. × {eur(v.sadzby!.plnaZaHl)} za hl a.
                        </span>
                      </td>
                      <td className="cis">{eur(rz.danPlna)}</td>
                    </tr>
                  )}
                  <tr>
                    <td>
                      Pálenie
                      <br />
                      <span className="muted small">
                        {cislo(v.la)} l a. × {eur(nast.cennik.cenaPaleniaZaLA)}
                      </span>
                    </td>
                    <td className="cis">{eur(rz.sluzba)}</td>
                  </tr>
                  {rz.zlava > 0 && (
                    <tr>
                      <td>Zľava {cislo(v.zlava, 0)} %</td>
                      <td className="cis">−{eur(rz.zlava)}</td>
                    </tr>
                  )}
                  {r.drevo && (
                    <tr>
                      <td>Drevo</td>
                      <td className="cis">{eur(rz.drevo)}</td>
                    </tr>
                  )}
                  {r.odpad && (
                    <tr>
                      <td>Odpad</td>
                      <td className="cis">{eur(rz.odpad)}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="muted">
                      z toho DPH {cislo(nast.cennik.dphPct, 0)} % zo služieb, služby bez DPH {eur(rz.sluzbyBezDph)}
                    </td>
                    <td className="cis muted">{eur(rz.dph)}</td>
                  </tr>
                </tbody>
              </table>
              {v.lim.plna > 0 && (
                <div className="oznam warn">
                  <Warning size={28} weight="duotone" /> Domácnosť prekročila {LIMIT_ZNIZENA_SADZBA} l a. za sezónu. Vyššia daň je už započítaná.
                </div>
              )}
            </div>
            <div className="card stack" style={{ width: 400 }}>
              <h2>Úpravy</h2>
              <label className="prepinac">
                <b>Drevo ({eur(nast.cennik.cenaDreva)})</b>
                <input type="checkbox" checked={r.drevo} onChange={(e) => set({ drevo: e.target.checked })} />
              </label>
              <label className="prepinac">
                <b>Odpad ({eur(nast.cennik.cenaOdpad)})</b>
                <input type="checkbox" checked={r.odpad} onChange={(e) => set({ odpad: e.target.checked })} />
              </label>
              <label className="pole">
                Zľava z pálenia
                <div className="vstup">
                  <input inputMode="decimal" value={r.zlavaPct} onChange={(e) => set({ zlavaPct: e.target.value })} placeholder="0" />
                  <span className="jednotka">%</span>
                </div>
              </label>
              <div className="muted small">
                {cislo(v.litre, 1)} l destilátu, {cislo(v.lieh20 ?? 0, 1)} % pri 20 °C = {cislo(v.la)} l a. Domácnosť mala pred týmto pálením {cislo(v.pred)} l a.
              </div>
            </div>
          </div>
        )}
      </main>
      <footer className="spodok">
        <button className="btn big" onClick={() => nav('/palenie/2')}>
          <ArrowLeft size={28} /> Späť
        </button>
        <Dovod text={!v.sadzby ? 'Chýbajú sadzby spotrebnej dane platné k dnešnému dňu (Nastavenia, Ceny a sadzby).' : !rz ? 'Chýbajú údaje z merania, vráťte sa o krok späť.' : ''} />
        <button className="btn acc big" onClick={ulozit} disabled={!rz}>
          <ArrowRight size={30} weight="bold" /> Uložiť a zaplatiť
        </button>
      </footer>
    </div>
  );
}

// ---------- Krok 1: Kto páli ----------
function Krok1({ r, set, pest, uzVyrobene, titul }: { r: Rozpracovane; set: (z: Partial<Rozpracovane>) => void; pest?: Pestovatel; uzVyrobene: number; titul: string }) {
  const nav = useNavigate();
  const nast = useNastavenia();
  const [q, setQ] = useState('');
  const [novy, setNovy] = useState(false);
  // povedané meno, ktoré nie je v zozname: predvyplníme hľadanie
  const hm = r.hlasMeno;
  const [hmPredtym, setHmPredtym] = useState(hm);
  if (hm !== hmPredtym) {
    setHmPredtym(hm);
    if (hm) setQ(hm.priezvisko.length > 4 ? hm.priezvisko.slice(0, hm.priezvisko.length - 2) : hm.priezvisko);
  }
  const [sken, setSken] = useState(false);
  const [zOP, setZOP] = useState<VysledokOP | null>(null);
  const vsetci = useLiveQuery(() => db.pestovatelia.filter((p) => !p.del).toArray(), [], []);
  const poSkene = async (u: UdajeOP) => {
    setSken(false);
    const v = najdiPodlaOP(vsetci, u);
    if (v.najdeny) {
      // Pestovateľ už je v systéme: rovno ideme na nové pálenie.
      const p = await doplnUdajeZOP(v.najdeny, u);
      set({ pestovatelId: p.id, hlasMeno: undefined });
    } else {
      setZOP(v);
      setNovy(true);
    }
  };
  const dnesTerminy = useLiveQuery(async () => (await db.terminy.where('datum').equals(dnes()).toArray()).filter((t) => !t.del && t.stav === 'caka'), [], []);
  const zoz = q ? hladajPestovatelov(vsetci, q).slice(0, 8) : [];
  const mozePokracovat = pest && !pest.zakazany && r.ovocie && citajCislo(r.kvasL) > 0 && nast.kotly.includes(r.kotol);
  const dovodKrok1 = !pest
    ? 'Vyberte pestovateľa: vyhľadajte ho, naskenujte preukaz alebo pridajte nového.'
    : pest.zakazany
      ? 'Tento pestovateľ nesmie páliť.'
      : !r.ovocie
        ? 'Vyberte, čo sa páli (druh ovocia).'
        : !(citajCislo(r.kvasL) > 0)
          ? 'Zadajte, koľko litrov kvasu.'
          : !nast.kotly.includes(r.kotol)
            ? 'Vyberte kotol.'
            : '';
  // Ak bol predvolený kotol vyradený, vyberieme prvý kotol v prevádzke.
  useEffect(() => {
    if (!nast.kotly.includes(r.kotol) && nast.kotly.length) set({ kotol: nast.kotly[0] });
  }, [nast.kotly, r.kotol, set]);

  if (novy)
    return (
      <div className="app">
        <Topbar title="Nový pestovateľ" />
        <main className="obsah" style={{ maxWidth: 1000 }}>
          <FormularPestovatela
            key={zOP?.predvyplnene.cisloOP ?? 'rucne'}
            predvyplnene={zOP?.predvyplnene ?? r.hlasMeno}
            hore={
              zOP && (
                <>
                  <OznamZOP u={zOP.predvyplnene} />
                  {zOP.podobni.map((p) => (
                    <div className="oznam warn between" key={p.id}>
                      <span>
                        Nie je to {p.meno} {p.priezvisko}, {normAdresa(p.ulica, p.cisloDomu, p.obec)}?
                      </span>
                      <button
                        className="btn prim"
                        onClick={async () => {
                          const u = zOP.predvyplnene;
                          const x = await doplnUdajeZOP(p, { cisloOP: u.cisloOP ?? '', datumNarodenia: u.datumNarodenia ?? '', rodneCislo: u.rodneCislo });
                          set({ pestovatelId: x.id, hlasMeno: undefined });
                          setZOP(null);
                          setNovy(false);
                        }}
                      >
                        Áno, vybrať
                      </button>
                    </div>
                  ))}
                </>
              )
            }
            onUlozene={(p) => {
              set({ pestovatelId: p.id, hlasMeno: undefined });
              setZOP(null);
              setNovy(false);
            }}
            onZrusit={() => {
              setZOP(null);
              setNovy(false);
            }}
          />
        </main>
      </div>
    );

  return (
    <div className="app">
      <Topbar title={titul}>
        <HlasPalenie krok={1} r={r} set={set} />
      </Topbar>
      <main className="obsah">
        <Kroky krok={1} />
        <div className="row">
          <div className="grow stack">
            {!pest ? (
              <>
                <h2>Kto páli?</h2>
                {(r.hlasMeno || r.ovocie || r.kvasL) && (
                  <div className="oznam warn between" style={{ flexWrap: 'wrap' }}>
                    <span>
                      <Microphone size={26} weight="duotone" style={{ verticalAlign: 'middle' }} />{' '}
                      {r.hlasMeno
                        ? `Pestovateľa ${r.hlasMeno.meno} ${r.hlasMeno.priezvisko} nemám v zozname. Vyberte ho nižšie alebo ho pridajte ako nového.`
                        : 'Údaje z hlasu sú pripravené. Ešte vyberte, kto páli.'}
                      {(r.ovocie || r.kvasL) && ` (${[r.ovocie, r.kvasL && r.kvasL + ' l kvasu', nazovKotla(nast, r.kotol)].filter(Boolean).join(', ')})`}
                    </span>
                    {r.hlasMeno && (
                      <button className="btn prim" onClick={() => setNovy(true)}>
                        <UserPlus size={26} weight="duotone" /> Pridať ako nového
                      </button>
                    )}
                  </div>
                )}
                <div className="row">
                  <div className="vstup grow aktivny">
                    <MagnifyingGlass size={30} weight="duotone" />
                    <input autoFocus placeholder="Napíšte priezvisko" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <button className="btn big" onClick={() => setNovy(true)}>
                    <UserPlus size={30} weight="duotone" /> Nový pestovateľ
                  </button>
                </div>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <button className="btn acc big" onClick={() => setSken(true)}>
                    <IdentificationCard size={34} weight="duotone" /> Skenovať občiansky preukaz
                  </button>
                  <HlasPalenie krok={1} r={r} set={set} velke />
                </div>
                {sken && <SkenOP onNacitane={poSkene} onZrusit={() => setSken(false)} />}
                {(zoz.length > 0 || (!q && dnesTerminy.length > 0)) && (
                  <div className="card flush">
                    {!q && <div className="riadok muted">Dnes objednaní</div>}
                    {(q ? zoz.map((p) => ({ p, t: undefined })) : dnesTerminy.map((t) => ({ p: vsetci.find((x) => x.id === t.pestovatelId), t }))).map(({ p, t }) => (
                      <div className="riadok" key={(p?.id ?? '') + (t?.id ?? '')}>
                        {t && <div className="cas">{t.cas}</div>}
                        <div className="grow">
                          <div className="meno">{p ? `${p.priezvisko} ${p.meno}` : t?.meno}</div>
                          <div className="muted">{p ? normAdresa(p.ulica, p.cisloDomu, p.obec) : 'nový pestovateľ, treba zapísať údaje'}</div>
                        </div>
                        {p?.zakazany && <span className="chip err">Nesmie páliť</span>}
                        <button
                          className="btn prim"
                          onClick={() => {
                            if (p) set({ pestovatelId: p.id, hlasMeno: undefined, ...(t ? { terminId: t.id, ovocie: t.ovocie ?? '', kvasL: t.kvasL ? String(t.kvasL) : '', kotol: t.kotol } : {}) });
                            else setNovy(true);
                          }}
                        >
                          Vybrať
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {q && zoz.length === 0 && <div className="prazdne">Nikto sa nenašiel. Kliknite na Nový pestovateľ.</div>}
              </>
            ) : (
              <div className="card stack">
                <div className="between">
                  <div>
                    <div className="meno" style={{ fontSize: '1.6rem' }}>
                      {pest.meno} {pest.priezvisko}
                    </div>
                    <div className="muted">{normAdresa(pest.ulica, pest.cisloDomu, pest.obec)}</div>
                  </div>
                  <button className="btn" onClick={() => set({ pestovatelId: undefined, terminId: undefined, zakazkaId: undefined, kvasId: undefined })}>
                    Zmeniť
                  </button>
                </div>
                {pest.zakazany ? (
                  <div className="oznam err">
                    <Warning size={30} weight="duotone" /> Tento pestovateľ nesmie páliť: {pest.zakazany}
                  </div>
                ) : (
                  <div className={'oznam ' + (uzVyrobene >= LIMIT_ZNIZENA_SADZBA ? 'warn' : 'ok')}>
                    <CheckCircle size={28} weight="duotone" />
                    Domácnosť má v tejto sezóne vyrobených {cislo(uzVyrobene)} l a., so zníženou sadzbou zostáva {cislo(Math.max(0, LIMIT_ZNIZENA_SADZBA - uzVyrobene))} l a.
                  </div>
                )}
              </div>
            )}
          </div>
          {pest && !pest.zakazany && (
            <div className="card stack" style={{ width: 460 }}>
              <h2>Čo sa páli</h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {nast.ovocie.map((o) => (
                  <button key={o} className={'btn small ' + (r.ovocie === o ? 'prim' : '')} onClick={() => set({ ovocie: o })}>
                    {o}
                  </button>
                ))}
              </div>
              <label className="pole">
                Koľko litrov kvasu?
                <div className="vstup">
                  <input inputMode="decimal" value={r.kvasL} onChange={(e) => set({ kvasL: e.target.value })} />
                  <span className="jednotka">litrov</span>
                </div>
              </label>
              <div className="pole">
                Kotol
                <div className="kotly-volba">
                  {nast.kotly.map((k) => (
                    <button key={k} className={'btn ' + (r.kotol === k ? 'prim' : '')} onClick={() => set({ kotol: k })} title={nazovKotla(nast, k)}>
                      {nazovKotla(nast, k)}
                    </button>
                  ))}
                </div>
              </div>
              <label className="pole">
                <span>
                  Pálil v tejto sezóne aj inde? <span className="muted small">(l a. podľa žiadosti)</span>
                </span>
                <div className="vstup">
                  <input inputMode="decimal" value={r.inePaleniceLA} onChange={(e) => set({ inePaleniceLA: e.target.value })} placeholder="0" />
                  <span className="jednotka">l a.</span>
                </div>
              </label>
            </div>
          )}
        </div>
      </main>
      <footer className="spodok">
        <button className="btn big" onClick={() => nav('/')}>
          <ArrowLeft size={28} /> Domov
        </button>
        <Dovod text={dovodKrok1} />
        <button className="btn acc big" disabled={!mozePokracovat} onClick={() => nav('/palenie/2')}>
          Pokračovať na meranie
        </button>
      </footer>
    </div>
  );
}

// ---------- Krok 2: Meranie ----------
type Pole = 'pocitadloPo' | 'lieh' | 'teplota';

function Krok2({
  r,
  set,
  v,
  pocitadloPred,
  titul,
}: {
  r: Rozpracovane;
  set: (z: Partial<Rozpracovane>) => void;
  v: { litre: number; lieh20: number | null; la: number; po: number; lieh: number; tep: number };
  pocitadloPred: number | null;
  titul: string;
}) {
  const nav = useNavigate();
  const nast = useNastavenia();
  const [aktivne, setAktivne] = useState<Pole>('pocitadloPo');
  const [upozornenia, setUpozornenia] = useState<Upozornenie[]>([]);
  const [startPocitadla, setStartPocitadla] = useState('');

  const stlac = (z: string) => {
    const val = r[aktivne];
    if (z === 'del') set({ [aktivne]: val.slice(0, -1) });
    else if (z === ',' && val.includes(',')) return;
    else set({ [aktivne]: val + z });
  };

  const pokracuj = (uzPotvrdene: string[] = r.potvrdene) => {
    const u = skontrolujMeranie(
      { lieh: v.lieh, teplota: v.tep, pocitadloPred, pocitadloPo: v.po, kvasL: citajCislo(r.kvasL) },
      nast.hranice,
    ).filter((x) => !uzPotvrdene.includes(x.pole + ':' + (x.pole === 'lieh' ? r.lieh : x.pole === 'teplota' ? r.teplota : r.pocitadloPo)));
    if (u.length) setUpozornenia(u);
    else nav('/palenie/3');
  };

  const kluc = (u: Upozornenie) => u.pole + ':' + (u.pole === 'lieh' ? r.lieh : u.pole === 'teplota' ? r.teplota : r.pocitadloPo);
  const u0 = upozornenia[0];

  const pole = (k: Pole, nazov: string, jednotka: string, pod?: string) => (
    <label className="pole" onClick={() => setAktivne(k)}>
      {nazov}
      <div className={'vstup ' + (aktivne === k ? 'aktivny' : '')}>
        <input inputMode="decimal" value={r[k]} onFocus={() => setAktivne(k)} onChange={(e) => set({ [k]: e.target.value.replace('.', ',') })} />
        <span className="jednotka">{jednotka}</span>
      </div>
      {pod && <span className="muted small" style={{ fontWeight: 400 }}>{pod}</span>}
    </label>
  );

  const pripravene = Number.isFinite(v.la) && v.la > 0;
  const [vynulovane, setVynulovane] = useState<string | null>(null);
  const nizsie = pocitadloPred != null && r.pocitadloPo !== '' && Number.isFinite(v.po) && v.po <= pocitadloPred;
  const dovod =
    pocitadloPred == null
      ? 'Najprv uložte, koľko ukazovalo počítadlo pred prvým pálením.'
      : r.pocitadloPo === '' || !Number.isFinite(v.po)
        ? 'Zadajte, čo ukazuje počítadlo po pálení.'
        : nizsie
          ? `Počítadlo po pálení (${cislo(v.po, 1)}) musí byť viac ako pred pálením (${cislo(pocitadloPred, 1)}).`
          : r.lieh === '' || !Number.isFinite(v.lieh)
            ? 'Zadajte, čo ukazuje liehomer.'
            : r.teplota === '' || !Number.isFinite(v.tep)
              ? 'Zadajte teplotu destilátu.'
              : v.lieh20 == null
                ? 'Liehomer alebo teplota je mimo tabuľky (0 až 100 %, 0 až 30 °C).'
                : !pripravene
                  ? 'Z týchto hodnôt nevychádza žiadny alkohol. Skontrolujte čísla.'
                  : '';

  return (
    <div className="app">
      <Topbar title={titul}>
        <HlasPalenie krok={2} r={r} set={set} />
      </Topbar>
      <main className="obsah">
        <Kroky krok={2} />
        {pocitadloPred == null ? (
          <div className="card stack" style={{ maxWidth: 700 }}>
            <h2>Prvé pálenie na kotle {r.kotol}</h2>
            <p className="muted">Zadajte, koľko ukazovalo počítadlo pred týmto pálením. Ďalej si to aplikácia bude pamätať sama.</p>
            <div className="vstup aktivny">
              <input autoFocus inputMode="decimal" value={startPocitadla} onChange={(e) => setStartPocitadla(e.target.value)} />
              <span className="jednotka">litrov</span>
            </div>
            <button
              className="btn acc"
              disabled={!Number.isFinite(citajCislo(startPocitadla))}
              onClick={() => setMeta('pocitadlo-start-' + r.kotol, citajCislo(startPocitadla)).then(() => window.dispatchEvent(new Event('marlo-zmena')))}
            >
              Uložiť stav počítadla
            </button>
          </div>
        ) : (
          <div className="row">
            <div className="grow stack" style={{ gap: 22 }}>
              {pole(
                'pocitadloPo',
                'Čo ukazuje počítadlo po pálení?',
                'litrov',
                `Predtým bolo ${cislo(pocitadloPred, 1)}.` + (Number.isFinite(v.litre) && v.litre > 0 ? ` Vypálilo sa ${cislo(v.litre, 1)} litra.` : ''),
              )}
              {nizsie && (
                <div className="oznam warn between">
                  <span>
                    <Warning size={26} weight="duotone" style={{ verticalAlign: 'middle' }} /> Počítadlo ukazuje menej ako pred pálením ({cislo(pocitadloPred, 1)}). Je zle napísané číslo, alebo sa počítadlo vynulovalo či vymenilo?
                  </span>
                  <button className="btn" onClick={() => setVynulovane('')}>
                    Počítadlo sa vynulovalo
                  </button>
                </div>
              )}
              {r.pocitadloPredRucne && (
                <div className="oznam ok between">
                  <span>Stav pred pálením zadaný ručne: {r.pocitadloPredRucne}.</span>
                  <button className="btn small" onClick={() => set({ pocitadloPredRucne: undefined })}>
                    Zrušiť
                  </button>
                </div>
              )}
              <div className="grid2">
                {pole('lieh', 'Čo ukazuje liehomer?', '%')}
                {pole('teplota', 'Aká je teplota?', '°C')}
              </div>
              <div className="vysledok">
                <div>
                  <b style={{ fontSize: '1.1rem' }}>Čistý alkohol</b>
                  <div className="small" style={{ opacity: 0.8 }}>
                    {v.lieh20 != null ? `prepočítané na 20 °C: ${cislo(v.lieh20, 1)} %` : 'doplňte liehomer a teplotu'}
                  </div>
                </div>
                <b>{pripravene ? cislo(v.la) + ' l a.' : '–'}</b>
              </div>
            </div>
            <div className="klavesnica" aria-label="Číselná klávesnica">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map((z) => (
                <button key={z} onClick={() => stlac(z)}>
                  {z}
                </button>
              ))}
              <button className="zmazat" onClick={() => stlac('del')}>
                Zmazať
              </button>
            </div>
          </div>
        )}
      </main>
      <footer className="spodok">
        <button className="btn big" onClick={() => nav('/palenie/1')}>
          <ArrowLeft size={28} /> Späť
        </button>
        <Dovod text={dovod} />
        <button className="btn acc big" disabled={!pripravene} onClick={() => pokracuj()}>
          Pokračovať na doklad
        </button>
      </footer>
      {vynulovane != null && (
        <Dialog nadpis="Počítadlo sa vynulovalo alebo vymenilo" varovanie={false}>
          <p>Zadajte, koľko ukazovalo počítadlo pred týmto pálením (po vynulovaní zvyčajne 0).</p>
          <div className="vstup aktivny">
            <input autoFocus inputMode="decimal" value={vynulovane} onChange={(e) => setVynulovane(e.target.value)} />
            <span className="jednotka">litrov</span>
          </div>
          <button
            className="btn acc big wide"
            disabled={!Number.isFinite(citajCislo(vynulovane))}
            onClick={() => {
              set({ pocitadloPredRucne: vynulovane.replace('.', ',') });
              setVynulovane(null);
            }}
          >
            Uložiť
          </button>
          <button className="btn wide" onClick={() => setVynulovane(null)}>
            Zrušiť
          </button>
        </Dialog>
      )}
      {u0 && (
        <Dialog nadpis={u0.nadpis}>
          <p style={{ fontSize: '1.3rem' }}>{u0.text}</p>
          {u0.navrh != null && (
            <button
              className="btn prim big wide"
              onClick={() => {
                const hod = cislo(u0.navrh!, 1).replace(/\s/g, '');
                set({ [u0.pole === 'lieh' ? 'lieh' : 'teplota']: hod });
                setUpozornenia([]);
              }}
            >
              {u0.navrhText}
            </button>
          )}
          <button
            className={'btn wide ' + (u0.navrh == null ? '' : '')}
            onClick={() => {
              const potvrdene = [...r.potvrdene, kluc(u0)];
              set({ potvrdene });
              const zvysne = upozornenia.slice(1);
              setUpozornenia(zvysne);
              if (!zvysne.length) pokracuj(potvrdene);
            }}
          >
            Nie, je to správne
          </button>
          <button className="btn wide" onClick={() => setUpozornenia([])}>
            Opraviť ručne
          </button>
          <p className="muted small">Aplikácia stráži liehomer, teplotu, počítadlo nižšie než naposledy a nezvyčajne veľa kvasu či destilátu.</p>
        </Dialog>
      )}
    </div>
  );
}
