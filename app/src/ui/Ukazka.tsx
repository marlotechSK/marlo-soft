import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sparkle, Trash } from '@phosphor-icons/react';
import { db } from '../lib/db';
import { PREDPONA, vlozUkazku, zmazUkazku } from '../lib/ukazka';

export function useMaUkazku() {
  return useLiveQuery(async () => (await db.pestovatelia.where('id').startsWith(PREDPONA).count()) > 0, [], false);
}

/** Na domovskej obrazovke: ponuka ukážky, keď je aplikácia prázdna, alebo upozornenie, že sú v nej ukážkové údaje. */
export function UkazkaPruh() {
  const ma = useMaUkazku();
  const prazdne = useLiveQuery(async () => (await db.palenia.count()) === 0 && (await db.pestovatelia.count()) === 0, [], false);
  const [caka, setCaka] = useState(false);
  if (ma) {
    return (
      <div className="pruh">
        <Sparkle size={30} weight="duotone" />
        <span className="grow">V aplikácii sú <b>ukážkové údaje</b>. Sú iba v tomto zariadení a na server sa neposielajú.</span>
        <button className="btn small" disabled={caka} onClick={async () => { setCaka(true); await zmazUkazku(); setCaka(false); }}>
          <Trash size={22} /> Zmazať ukážku
        </button>
      </div>
    );
  }
  if (!prazdne) return null;
  return (
    <div className="pruh acc">
      <Sparkle size={34} weight="duotone" />
      <span className="grow">
        <b>Aplikácia je zatiaľ prázdna.</b> Chcete si ju vyskúšať s ukážkovými pestovateľmi, páleniami a termínmi?
      </span>
      <button className="btn prim" disabled={caka} onClick={async () => { setCaka(true); await vlozUkazku(); setCaka(false); }}>
        <Sparkle size={24} weight="duotone" /> Naplniť ukážkou
      </button>
    </div>
  );
}

/** Karta v Nastaveniach. */
export function UkazkaKarta() {
  const ma = useMaUkazku();
  const [caka, setCaka] = useState(false);
  const [hotovo, setHotovo] = useState('');
  const spusti = async (f: () => Promise<void>, text: string) => {
    setCaka(true);
    await f();
    setCaka(false);
    setHotovo(text);
  };
  return (
    <div className="card stack">
      <h2 className="nadpis-ikona"><Sparkle size={32} weight="duotone" /> Ukážkové údaje</h2>
      <p className="muted">
        Na predvedenie aplikácie: 12 pestovateľov, pálenia za posledných 6 týždňov, platby v pokladni, termíny na najbližší týždeň a prijaté kvasy.
        Ukážka je iba v tomto zariadení, na server sa neposiela a dá sa kedykoľvek zmazať.
      </p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button className="btn acc" disabled={caka} onClick={() => spusti(vlozUkazku, ma ? 'Ukážka je nahratá znova.' : 'Ukážka je nahratá.')}>
          <Sparkle size={26} weight="duotone" /> {ma ? 'Nahrať ukážku znova' : 'Naplniť ukážkovými údajmi'}
        </button>
        {ma && (
          <button className="btn danger" disabled={caka} onClick={() => spusti(zmazUkazku, 'Ukážka je zmazaná.')}>
            <Trash size={24} /> Zmazať ukážku
          </button>
        )}
      </div>
      {hotovo && <div className="oznam ok">{hotovo}</div>}
    </div>
  );
}
