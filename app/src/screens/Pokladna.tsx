// Pokladňa: príjmy a výdaje za deň, nezaplatené doklady a zákazky, export.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, FileXls } from '@phosphor-icons/react';
import writeXlsxFile from 'write-excel-file/browser';
import { db, dnes, type Platba, type SposobPlatby } from '../lib/db';
import { citajCislo, eur } from '../lib/calc';
import { SPOSOBY, stavUhrady, zapisPlatbu } from '../lib/zakazky';
import { datumKratko, datumSlovom, Dialog, Dovod, Topbar } from '../ui/common';

export function Pokladna() {
  const [datum, setDatum] = useState(dnes());
  const [pohyb, setPohyb] = useState<{ smer: 1 | -1; suma: string; popis: string; sposob: SposobPlatby } | null>(null);
  const dna = useLiveQuery(async () => (await db.platby.where('datum').equals(datum).toArray()).filter((x) => !x.del).sort((a, b) => a.cas.localeCompare(b.cas)), [datum], [] as Platba[]);
  const dlhy = useLiveQuery(
    async () => {
      const palenia = (await db.palenia.toArray()).filter((p) => !p.del && p.stav !== 'stornovane');
      const platby = (await db.platby.toArray()).filter((x) => !x.del);
      const zakazky = (await db.zakazky.toArray()).filter((z) => !z.del && z.stav !== 'zrusena');
      const out: { kto: string; co: string; zostava: number; odkaz: string; datum: string }[] = [];
      for (const z of zakazky) {
        const u = stavUhrady(
          palenia.filter((p) => p.zakazkaId === z.id),
          platby.filter((x) => x.zakazkaId === z.id),
        );
        if (u.zostava > 0.004) out.push({ kto: z.menoPestovatela, co: `Zákazka ${z.cislo}`, zostava: u.zostava, odkaz: '/zakazka/' + z.id, datum: z.datumPrijatia });
      }
      for (const p of palenia.filter((x) => !x.zakazkaId)) {
        const u = stavUhrady(
          [p],
          platby.filter((x) => x.palenieId === p.id),
        );
        if (u.zostava > 0.004) out.push({ kto: p.menoPestovatela, co: `Doklad ${p.cislo}`, zostava: u.zostava, odkaz: '/doklad/' + p.id, datum: p.datum });
      }
      return out.sort((a, b) => a.datum.localeCompare(b.datum));
    },
    [],
    [],
  );
  const sucet = (f: (x: Platba) => boolean) => dna.filter(f).reduce((s, x) => s + x.suma, 0);
  const exportMesiaca = async () => {
    const m = datum.slice(0, 7);
    const zoz = (await db.platby.toArray()).filter((x) => !x.del && x.datum.startsWith(m)).sort((a, b) => (a.datum + a.cas).localeCompare(b.datum + b.cas));
    const hlav = ['Dátum', 'Čas', 'Popis', 'Spôsob', 'Suma €', 'Obsluha'].map((value) => ({ value, fontWeight: 'bold' as const }));
    const riadky = zoz.map((x) => [x.datum, x.cas, x.popis, SPOSOBY[x.sposob], x.suma, x.obsluha]);
    const blob = await writeXlsxFile([{ sheet: 'Pokladňa', data: [hlav, ...riadky] }]).toBlob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pokladna-${m}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  return (
    <>
      <Topbar title="Pokladňa" />
      <main className="obsah">
        <div className="between">
          <h2>{datumSlovom(datum)}</h2>
          <div className="row">
            <div className="vstup">
              <input type="date" className="malo" value={datum} onChange={(e) => setDatum(e.target.value || dnes())} />
            </div>
            <button className="btn" onClick={exportMesiaca}>
              <FileXls size={26} weight="duotone" /> Mesiac do Excelu
            </button>
          </div>
        </div>
        <div className="grid4">
          {(['hotovost', 'karta', 'prevod'] as SposobPlatby[]).map((sp) => (
            <div className="card" key={sp}>
              <span className="muted">{SPOSOBY[sp]}</span>
              <br />
              <b style={{ fontSize: '1.8rem' }}>{eur(sucet((x) => x.sposob === sp))}</b>
            </div>
          ))}
          <div className="card">
            <span className="muted">Spolu</span>
            <br />
            <b style={{ fontSize: '1.8rem' }}>{eur(sucet(() => true))}</b>
          </div>
        </div>
        <div className="row">
          <button className="btn acc big" onClick={() => setPohyb({ smer: 1, suma: '', popis: '', sposob: 'hotovost' })}>
            <ArrowDown size={28} weight="bold" /> Iný príjem
          </button>
          <button className="btn big" onClick={() => setPohyb({ smer: -1, suma: '', popis: '', sposob: 'hotovost' })}>
            <ArrowUp size={28} weight="bold" /> Výdaj z pokladne
          </button>
        </div>
        <div className="card flush">
          {dna.length === 0 && <div className="prazdne">V tento deň nie sú žiadne pohyby.</div>}
          {dna.map((x) => (
            <div className="riadok" key={x.id}>
              <div className="cas">{x.cas}</div>
              <div className="grow">
                <div className="meno">{x.popis}</div>
                <div className="muted small">
                  {SPOSOBY[x.sposob]}, {x.obsluha}
                </div>
              </div>
              <b style={{ fontSize: '1.3rem', color: x.suma < 0 ? 'var(--err)' : undefined }}>{eur(x.suma)}</b>
            </div>
          ))}
        </div>
        <h2>Nezaplatené ({dlhy.length})</h2>
        <div className="card flush">
          {dlhy.length === 0 && <div className="prazdne">Všetko je zaplatené.</div>}
          {dlhy.map((d) => (
            <Link className="riadok" key={d.odkaz} to={d.odkaz} style={{ color: 'inherit', textDecoration: 'none' }}>
              <div style={{ width: 110 }} className="muted">
                {datumKratko(d.datum)}
              </div>
              <div className="grow">
                <div className="meno">{d.kto}</div>
                <div className="muted small">{d.co}</div>
              </div>
              <b style={{ color: 'var(--err)', fontSize: '1.3rem' }}>{eur(d.zostava)}</b>
            </Link>
          ))}
        </div>
      </main>
      {pohyb && (
        <Dialog nadpis={pohyb.smer > 0 ? 'Iný príjem' : 'Výdaj z pokladne'} varovanie={false}>
          <label className="pole">
            Suma
            <div className="vstup">
              <input autoFocus inputMode="decimal" value={pohyb.suma} onChange={(e) => setPohyb({ ...pohyb, suma: e.target.value })} />
              <span className="jednotka">€</span>
            </div>
          </label>
          <label className="pole">
            Za čo
            <div className="vstup">
              <input className="malo" placeholder={pohyb.smer > 0 ? 'napr. predaj fliaš' : 'napr. nákup dreva'} value={pohyb.popis} onChange={(e) => setPohyb({ ...pohyb, popis: e.target.value })} />
            </div>
          </label>
          <div className="row">
            {(['hotovost', 'karta', 'prevod'] as SposobPlatby[]).map((sp) => (
              <button key={sp} className={'btn grow ' + (pohyb.sposob === sp ? 'prim' : '')} onClick={() => setPohyb({ ...pohyb, sposob: sp })}>
                {SPOSOBY[sp]}
              </button>
            ))}
          </div>
          {(!(citajCislo(pohyb.suma) > 0) || !pohyb.popis.trim()) && (
            <Dovod text={!(citajCislo(pohyb.suma) > 0) ? 'Napíšte sumu väčšiu ako 0.' : 'Napíšte, za čo je pohyb (popis).'} />
          )}
          <button
            className="btn acc big wide"
            disabled={!(citajCislo(pohyb.suma) > 0) || !pohyb.popis.trim()}
            onClick={async () => {
              await zapisPlatbu({ suma: pohyb.smer * citajCislo(pohyb.suma), sposob: pohyb.sposob, popis: pohyb.popis.trim(), datum });
              setPohyb(null);
            }}
          >
            Uložiť
          </button>
          <button className="btn wide" onClick={() => setPohyb(null)}>
            Zrušiť
          </button>
        </Dialog>
      )}
    </>
  );
}
