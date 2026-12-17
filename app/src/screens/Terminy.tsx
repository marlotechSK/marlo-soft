// Termíny (bod 3 a 4): termíny po dňoch, online rezervácia z webu a SMS pestovateľom cez mobil.
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChatText, CheckCircle, Clock, Fire, Globe, Phone, Plus, Trash } from '@phosphor-icons/react';
import { db, dnes, nazovKotla, teraz, uloz, uuid, type Termin } from '../lib/db';
import { citajCislo } from '../lib/calc';
import { Dialog, DNI, Dovod, isoDatum, Topbar, useNastavenia } from '../ui/common';
import { hladajPestovatelov } from './Pestovatelia';
import { OverenieTerminu } from '../ui/OverenieTerminu';
import { OnlineRezervacia, SmsKarta } from '../ui/Rezervacia';
import { smsOdkaz, textHotovo, textPripomienky } from '../lib/sms';

function SmsStav({ t }: { t: Termin }) {
  if (t.stav === 'hotovo') {
    if (t.smsHotovo === 'poslana') return <span className="chip ok"><CheckCircle size={22} weight="duotone" /> Hotovo, SMS poslaná</span>;
    return <span className="chip ok"><CheckCircle size={22} weight="duotone" /> Hotovo</span>;
  }
  if (t.smsPripomienka === 'poslana') return <span className="chip"><ChatText size={22} weight="duotone" /> Pripomienka poslaná</span>;
  if (t.smsPripomienka === 'vypnuta' || !t.telefon) return <span className="chip">Bez SMS</span>;
  return <span className="chip"><Clock size={22} weight="duotone" /> SMS deň vopred</span>;
}

export function Terminy() {
  const nast = useNastavenia();
  const [den, setDen] = useState(dnes());
  const [novy, setNovy] = useState<Partial<Termin> | null>(null);
  const [q, setQ] = useState('');
  const [overit, setOverit] = useState<Termin | null>(null);
  const dni = useMemo(() => {
    const out: string[] = [];
    const d = new Date();
    for (let i = 0; i < 7; i++) {
      out.push(isoDatum(d));
      d.setDate(d.getDate() + 1);
    }
    return out;
  }, []);
  const terminy = useLiveQuery(async () => (await db.terminy.where('datum').equals(den).toArray()).filter((t) => !t.del && t.stav !== 'zrusene').sort((a, b) => a.cas.localeCompare(b.cas)), [den], []);
  const pestovatelia = useLiveQuery(() => db.pestovatelia.filter((p) => !p.del).toArray(), [], []);
  const navrhy = q.length > 1 ? hladajPestovatelov(pestovatelia, q).slice(0, 5) : [];

  const uloz2 = async () => {
    if (!novy?.meno || !novy.cas) return;
    const t: Termin = {
      id: novy.id ?? uuid(),
      upd: teraz(),
      datum: novy.datum ?? den,
      cas: novy.cas,
      kotol: novy.kotol ?? nast.kotly[0] ?? 1,
      meno: novy.meno,
      pestovatelId: novy.pestovatelId,
      telefon: novy.telefon,
      ovocie: novy.ovocie,
      kvasL: novy.kvasL,
      zdroj: novy.zdroj ?? 'telefon',
      stav: novy.stav ?? 'caka',
      smsPripomienka: novy.telefon ? 'naplanovana' : 'vypnuta',
    };
    await uloz('terminy', t, { akcia: novy.id ? 'úprava termínu' : 'nový termín', popis: `${t.datum} ${t.cas} ${t.meno}` });
    setNovy(null);
    setQ('');
  };

  return (
    <>
      <Topbar title="Termíny">
        <button className="btn acc" onClick={() => setNovy({ datum: den, cas: nast.terminy.od, kotol: nast.kotly[0], zdroj: 'telefon' })}>
          <Plus size={26} /> <span className="txt">Nový termín</span>
        </button>
      </Topbar>
      <main className="obsah">
        <div className="dni">
          {dni.map((d) => {
            const x = new Date(d + 'T12:00:00');
            return (
              <button key={d} className={'den ' + (d === den ? 'vybrany' : '')} onClick={() => setDen(d)}>
                <small>{DNI[x.getDay()]}</small>
                <b>
                  {x.getDate()}. {x.getMonth() + 1}.
                </b>
              </button>
            );
          })}
        </div>
        <div className="row">
          <div className="card flush grow">
            {terminy.length === 0 && <div className="prazdne">V tento deň nie je nikto objednaný.</div>}
            {terminy.map((t) => (
              <div className="riadok" key={t.id}>
                <div className="cas">{t.cas}</div>
                <div className="grow">
                  <div className="meno">{t.meno}</div>
                  <div className="muted">
                    {[t.ovocie && t.ovocie.toLowerCase() + ' kvas', t.kvasL && t.kvasL + ' litrov', nazovKotla(nast, t.kotol), t.obec, t.telefon].filter(Boolean).join(', ')}
                  </div>
                  {t.poznamka && <div className="muted small">Poznámka: {t.poznamka}</div>}
                  <div className="stitky">
                    {t.zdroj === 'web' ? (
                      <span className="chip acc"><Globe size={20} weight="duotone" /> Z webu</span>
                    ) : (
                      <span className="chip"><Phone size={20} weight="duotone" /> Telefonicky</span>
                    )}
                    <SmsStav t={t} />
                  </div>
                </div>
                <div className="akcie">
                {t.telefon && (t.stav === 'caka' || t.smsHotovo !== 'poslana') && (
                  <a
                    className="btn small"
                    href={smsOdkaz(t.telefon, t.stav === 'hotovo' ? textHotovo(nast) : textPripomienky(nast, t))}
                    onClick={() => uloz('terminy', t.stav === 'hotovo' ? { ...t, smsHotovo: 'poslana' } : { ...t, smsPripomienka: 'poslana' })}
                    title={t.stav === 'hotovo' ? 'Poslať SMS, že destilát je hotový' : 'Poslať pripomienku termínu'}
                  >
                    <ChatText size={22} weight="duotone" /> SMS
                  </a>
                )}
                {t.stav === 'caka' && (
                  <>
                    <button className="btn prim" onClick={() => setOverit(t)}>
                      <Fire size={26} weight="duotone" /> Začať
                    </button>
                    <button className="btn small" onClick={() => setNovy(t)}>
                      Upraviť
                    </button>
                  </>
                )}
                </div>
              </div>
            ))}
          </div>
          <div className="stack" style={{ width: 420 }}>
            <OnlineRezervacia />
            <SmsKarta />
          </div>
        </div>
      </main>
      {overit && <OverenieTerminu termin={overit} onZavriet={() => setOverit(null)} />}
      {novy && (
        <Dialog nadpis={novy.id ? 'Upraviť termín' : 'Nový termín'} varovanie={false}>
          <label className="pole">
            Kto príde
            <div className="vstup">
              <input
                autoFocus
                className="malo"
                value={novy.meno ?? q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setNovy({ ...novy, meno: e.target.value, pestovatelId: undefined });
                }}
                placeholder="Priezvisko a meno"
              />
            </div>
          </label>
          {navrhy.length > 0 && !novy.pestovatelId && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {navrhy.map((p) => (
                <button
                  key={p.id}
                  className="btn small"
                  onClick={() => setNovy({ ...novy, meno: `${p.priezvisko} ${p.meno}`, pestovatelId: p.id, telefon: p.smsSuhlas ? p.telefon : undefined })}
                >
                  {p.priezvisko} {p.meno}, {p.obec}
                </button>
              ))}
            </div>
          )}
          <div className="grid2">
            <label className="pole">
              Deň
              <div className="vstup">
                <input type="date" className="malo" value={novy.datum ?? den} onChange={(e) => setNovy({ ...novy, datum: e.target.value })} />
              </div>
            </label>
            <label className="pole">
              Čas
              <div className="vstup">
                <input type="time" className="malo" value={novy.cas ?? ''} onChange={(e) => setNovy({ ...novy, cas: e.target.value })} />
              </div>
            </label>
            <label className="pole">
              Ovocie
              <div className="vstup">
                <select value={novy.ovocie ?? ''} onChange={(e) => setNovy({ ...novy, ovocie: e.target.value })}>
                  <option value="">–</option>
                  {nast.ovocie.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </div>
            </label>
            <label className="pole">
              Litrov kvasu
              <div className="vstup">
                <input inputMode="decimal" className="malo" value={novy.kvasL ?? ''} onChange={(e) => setNovy({ ...novy, kvasL: citajCislo(e.target.value) || undefined })} />
              </div>
            </label>
            <label className="pole">
              Kotol
              <div className="vstup">
                <select value={novy.kotol} onChange={(e) => setNovy({ ...novy, kotol: Number(e.target.value) })}>
                  {nast.kotly.map((k) => (
                    <option key={k} value={k}>
                      {nazovKotla(nast, k)}
                    </option>
                  ))}
                </select>
              </div>
            </label>
            <label className="pole">
              Telefón pre SMS
              <div className="vstup">
                <input type="tel" className="malo" value={novy.telefon ?? ''} onChange={(e) => setNovy({ ...novy, telefon: e.target.value })} />
              </div>
            </label>
          </div>
          {(!novy.meno || !novy.cas) && <Dovod text={!novy.meno ? 'Napíšte meno.' : 'Vyberte čas.'} />}
          <button className="btn acc big wide" disabled={!novy.meno || !novy.cas} onClick={uloz2}>
            Uložiť termín
          </button>
          <div className="between">
            <button className="btn" onClick={() => setNovy(null)}>
              Zrušiť
            </button>
            {novy.id && (
              <button
                className="btn danger"
                onClick={async () => {
                  await uloz('terminy', { ...(novy as Termin), stav: 'zrusene' }, { akcia: 'zrušený termín', popis: `${novy.datum} ${novy.cas} ${novy.meno}` });
                  setNovy(null);
                }}
              >
                <Trash size={24} /> Zrušiť termín
              </button>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
