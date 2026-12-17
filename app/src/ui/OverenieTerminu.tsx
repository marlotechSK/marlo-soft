// Pri „Začať“ z termínu: overí, či je pestovateľ v systéme. Ak nie je, hneď ho zaregistruje
// podľa termínu; ak mu chýbajú údaje, ukáže tabuľku, čo chýba, a formulár na doplnenie.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle, Fire, UserPlus, Warning, XCircle } from '@phosphor-icons/react';
import { db, uloz, type Pestovatel, type Termin } from '../lib/db';
import { datumKratko } from './common';
import { FormularPestovatela, normAdresa } from '../screens/Pestovatelia';

const bezDiakritiky = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Bežné slovenské krstné mená, aby sme z „Ivan Gajdoš“ aj „Gajdoš Ivan“ vedeli, čo je meno.
const KRSTNE = new Set(
  (
    'adam adrian alena alexander alzbeta andrea andrej anna anton barbora beata bohumil bohuslav boris branislav brigita cyril daniel daniela dagmar david denisa diana dominik dusan edita emil emilia erik eva filip frantisek gabriel gabriela hana helena igor ivan ivana iveta jakub jan jana jaroslav jaroslava jozef jozefa juraj julius katarina klara kristina ladislav lenka libor lubomir lubica lucia ludmila lukas marcel marek margita maria marian marta martin martina matej matus michal michaela milan milos miroslav monika natalia norbert ondrej oliver patrik pavol peter petra radoslav rastislav renata richard robert roman rudolf samuel silvia simona slavomir stanislav stefan stefania tibor tomas vladimir vladimira vojtech zdenka zdenko zuzana viera vincent valeria'
  ).split(' '),
);

/** Z mena v termíne odhadne meno a priezvisko. */
export function rozdelMeno(cele: string, zdroj: Termin['zdroj'], znameMena: Set<string>): { meno: string; priezvisko: string } {
  const slova = cele.trim().split(/\s+/).filter(Boolean);
  if (slova.length < 2) return { meno: '', priezvisko: slova[0] ?? '' };
  const jeMeno = (s: string) => KRSTNE.has(bezDiakritiky(s)) || znameMena.has(bezDiakritiky(s));
  const prve = slova[0],
    posledne = slova[slova.length - 1];
  let menoPrve: boolean;
  if (jeMeno(prve) && !jeMeno(posledne)) menoPrve = true;
  else if (jeMeno(posledne) && !jeMeno(prve)) menoPrve = false;
  else menoPrve = zdroj === 'web'; // z webu píšu „Meno Priezvisko“, v aplikácii „Priezvisko Meno“
  return menoPrve ? { meno: slova.slice(0, -1).join(' '), priezvisko: posledne } : { priezvisko: prve, meno: slova.slice(1).join(' ') };
}

/** Pestovatelia, ktorých meno sedí s menom v termíne (v ľubovoľnom poradí), alebo majú rovnaký telefón. */
export function kandidati(vsetci: Pestovatel[], t: Termin): Pestovatel[] {
  const slova = bezDiakritiky(t.meno).split(/\s+/).filter(Boolean).sort().join(' ');
  const tel = (t.telefon ?? '').replace(/\D/g, '').slice(-9);
  return vsetci.filter((p) => {
    const m = bezDiakritiky(`${p.priezvisko} ${p.meno}`).split(/\s+/).filter(Boolean).sort().join(' ');
    if (slova && m === slova) return true;
    return tel.length === 9 && (p.telefon ?? '').replace(/\D/g, '').slice(-9) === tel;
  });
}

interface Riadok {
  nazov: string;
  hodnota: string;
  povinne: boolean;
}

/** Údaje pestovateľa, ktoré treba na pálenie a hlásenie colnému úradu. */
export function riadkyUdajov(p: Partial<Pestovatel>): Riadok[] {
  return [
    { nazov: 'Meno a priezvisko', hodnota: p.meno && p.priezvisko ? `${p.titul ? p.titul + ' ' : ''}${p.meno} ${p.priezvisko}` : '', povinne: true },
    { nazov: 'Obec a PSČ', hodnota: p.obec ? `${p.obec}${p.psc ? ', ' + p.psc : ''}` : '', povinne: true },
    { nazov: 'Ulica a číslo domu', hodnota: p.cisloDomu ? normAdresa(p.ulica ?? '', p.cisloDomu, '') : '', povinne: true },
    { nazov: 'Dátum narodenia', hodnota: p.datumNarodenia ? datumKratko(p.datumNarodenia) : '', povinne: true },
    { nazov: 'Číslo občianskeho preukazu', hodnota: p.cisloOP ?? '', povinne: true },
    { nazov: 'Rodné číslo', hodnota: p.rodneCislo ?? '', povinne: false },
    { nazov: 'Telefón', hodnota: p.telefon ?? '', povinne: false },
  ];
}

export const chybajuce = (p: Partial<Pestovatel>) => riadkyUdajov(p).filter((r) => r.povinne && !r.hodnota);

function TabulkaUdajov({ p }: { p: Partial<Pestovatel> }) {
  return (
    <table className="tab overenie">
      <tbody>
        {riadkyUdajov(p).map((r) => (
          <tr key={r.nazov} className={!r.hodnota && r.povinne ? 'chyba' : ''}>
            <th>{r.nazov}</th>
            <td>
              {r.hodnota ? (
                <span className="stavUdaju ok">
                  <CheckCircle size={24} weight="duotone" /> {r.hodnota}
                </span>
              ) : r.povinne ? (
                <span className="stavUdaju err">
                  <XCircle size={24} weight="duotone" /> Chýba, treba doplniť
                </span>
              ) : (
                <span className="muted">nevyplnené (nepovinné)</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function OverenieTerminu({ termin, onZavriet }: { termin: Termin; onZavriet: () => void }) {
  const nav = useNavigate();
  const t = useLiveQuery(() => db.terminy.get(termin.id), [termin.id]) ?? termin;
  const vsetci = useLiveQuery(() => db.pestovatelia.filter((p) => !p.del).toArray(), [], undefined);
  const [rezim, setRezim] = useState<'prehlad' | 'novy' | 'doplnit'>('prehlad');

  if (!vsetci) return null;
  const p = t.pestovatelId ? vsetci.find((x) => x.id === t.pestovatelId) : undefined;
  const moznosti = p ? [] : kandidati(vsetci, t);
  const zacat = () => nav('/palenie/1?termin=' + t.id);

  const priradit = async (x: Pestovatel) => {
    await uloz('terminy', { ...t, pestovatelId: x.id, meno: `${x.priezvisko} ${x.meno}`, telefon: t.telefon || (x.smsSuhlas ? x.telefon : undefined) }, {
      akcia: 'úprava termínu',
      popis: `${t.datum} ${t.cas} ${x.priezvisko} ${x.meno}: priradený pestovateľ`,
    });
  };
  const poUlozeni = async (x: Pestovatel) => {
    await priradit(x);
    setRezim('prehlad');
  };

  const registrovat = !p && (rezim === 'novy' || moznosti.length === 0);
  const sirka = { maxWidth: registrovat || (p && rezim === 'doplnit') ? 1040 : 760 };

  // Nový pestovateľ: registrácia podľa termínu
  if (registrovat) {
    const znameMena = new Set(vsetci.map((x) => bezDiakritiky(x.meno)));
    const predvyplnene: Partial<Pestovatel> = { ...rozdelMeno(t.meno, t.zdroj, znameMena), telefon: t.telefon, smsSuhlas: !!t.telefon };
    return (
      <div className="scrim">
        <div className="dialog" role="alertdialog" aria-label="Pestovateľ nie je v systéme" style={sirka}>
          <div className="hlavicka">
            <UserPlus size={40} weight="duotone" />
            <h2>{t.meno} ešte nie je v systéme</h2>
          </div>
          <p>Zaregistrujeme ho podľa termínu. Toto sme z termínu vyplnili, ostatné doplňte (najrýchlejšie z občianskeho preukazu):</p>
          <TabulkaUdajov p={predvyplnene} />
          <FormularPestovatela predvyplnene={predvyplnene} onUlozene={poUlozeni} onZrusit={onZavriet} />
        </div>
      </div>
    );
  }

  // Doplnenie chýbajúcich údajov existujúcemu pestovateľovi
  if (p && rezim === 'doplnit') {
    return (
      <div className="scrim">
        <div className="dialog" role="alertdialog" aria-label="Doplniť údaje pestovateľa" style={sirka}>
          <h2>
            Doplniť údaje: {p.priezvisko} {p.meno}
          </h2>
          <TabulkaUdajov p={p} />
          <FormularPestovatela povodny={{ ...p, telefon: p.telefon || t.telefon }} onUlozene={poUlozeni} onZrusit={() => setRezim('prehlad')} />
        </div>
      </div>
    );
  }

  // Nie je priradený, ale v systéme je niekto s rovnakým menom alebo telefónom
  if (!p) {
    return (
      <div className="scrim">
        <div className="dialog" role="alertdialog" aria-label="Je to tento pestovateľ?" style={sirka}>
          <h2>Je to tento pestovateľ?</h2>
          <p>
            Termín na meno <b>{t.meno}</b> ešte nie je spojený s pestovateľom. V systéme sme našli:
          </p>
          <table className="tab">
            <tbody>
              {moznosti.map((x) => (
                <tr key={x.id}>
                  <td>
                    <b>
                      {x.priezvisko} {x.meno}
                    </b>
                    <div className="muted small">
                      {[normAdresa(x.ulica, x.cisloDomu, x.obec), x.datumNarodenia && 'nar. ' + datumKratko(x.datumNarodenia), x.telefon].filter(Boolean).join(', ')}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button className="btn prim" onClick={() => priradit(x)}>
                      Áno, je to on
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="between">
            <button className="btn" onClick={onZavriet}>
              Zrušiť
            </button>
            <button className="btn acc" onClick={() => setRezim('novy')}>
              <UserPlus size={26} weight="duotone" /> Nie, je to nový pestovateľ
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Pestovateľ je v systéme
  const chyba = chybajuce(p);
  return (
    <div className="scrim">
      <div className="dialog" role="alertdialog" aria-label="Overenie pestovateľa" style={sirka}>
        <h2>
          {p.priezvisko} {p.meno}
        </h2>
        {chyba.length === 0 ? (
          <div className="oznam ok">
            <CheckCircle size={30} weight="duotone" /> <span>Pestovateľ je v systéme a má všetky údaje.</span>
          </div>
        ) : (
          <div className="oznam warn">
            <Warning size={30} weight="duotone" />
            <span>
              Pestovateľ je v systéme, ale chýba mu: <b>{chyba.map((r) => r.nazov.toLowerCase()).join(', ')}</b>.
            </span>
          </div>
        )}
        {p.zakazany && (
          <div className="oznam err">
            <Warning size={30} weight="duotone" /> <span>Tento pestovateľ nesmie páliť: {p.zakazany}</span>
          </div>
        )}
        <TabulkaUdajov p={p} />
        {chyba.length > 0 && (
          <button className="btn acc big wide" onClick={() => setRezim('doplnit')}>
            Doplniť chýbajúce údaje
          </button>
        )}
        <div className="between">
          <button className="btn" onClick={onZavriet}>
            Zrušiť
          </button>
          {!p.zakazany && (
            <button className={chyba.length ? 'btn' : 'btn prim big'} onClick={zacat}>
              <Fire size={26} weight="duotone" /> {chyba.length ? 'Začať bez doplnenia' : 'Začať pálenie'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
