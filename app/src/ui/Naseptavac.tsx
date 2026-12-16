// Vlastný našepkávač namiesto zoznamu prehliadača: veľké riadky, zvýraznená zhoda, ovládanie šípkami.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface Navrh {
  kluc: string;
  hodnota: string; // čo sa vpíše do poľa
  nazov: string;
  popis?: string;
  znacka?: string; // napr. PSČ vpravo
}

const bezDiakritiky = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Zvýrazní časť textu, ktorá sa zhoduje s napísaným (bez ohľadu na diakritiku). */
function Zvyrazni({ text, hladane }: { text: string; hladane: string }) {
  const h = bezDiakritiky(hladane.trim());
  if (!h) return <>{text}</>;
  const i = bezDiakritiky(text).indexOf(h);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + h.length)}</mark>
      {text.slice(i + h.length)}
    </>
  );
}

export function Naseptavac({
  label,
  value,
  onChange,
  navrhy,
  onVyber,
  placeholder,
  ikona,
  nadpis,
  mriezka,
  cely,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  navrhy: Navrh[];
  onVyber: (n: Navrh) => void;
  placeholder?: string;
  ikona?: ReactNode;
  nadpis?: string; // text nad zoznamom
  mriezka?: boolean; // krátke položky (čísla domov) v dlaždiciach
  cely?: boolean;
}) {
  const [otvorene, setOtvorene] = useState(false);
  const [aktivny, setAktivny] = useState(0);
  const zoznam = useRef<HTMLDivElement>(null);
  const ukaz = otvorene && navrhy.length > 0;

  useEffect(() => {
    zoznam.current?.querySelector('.aktivny')?.scrollIntoView({ block: 'nearest' });
  }, [aktivny]);

  const vyber = (n: Navrh) => {
    onVyber(n);
    setOtvorene(false);
  };

  return (
    <label className={'pole naseptavac' + (cely ? ' cely' : '')}>
      {label}
      <div className={'vstup' + (ukaz ? ' otvoreny' : '')}>
        {ikona}
        <input
          className="malo"
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={ukaz}
          onFocus={() => setOtvorene(true)}
          onBlur={() => setTimeout(() => setOtvorene(false), 120)}
          onChange={(e) => {
            onChange(e.target.value);
            setOtvorene(true);
            setAktivny(0);
          }}
          onKeyDown={(e) => {
            if (!ukaz) return;
            const krok = mriezka ? 4 : 1;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setAktivny((a) => Math.min(navrhy.length - 1, a + krok));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setAktivny((a) => Math.max(0, a - krok));
            } else if (mriezka && e.key === 'ArrowRight') {
              setAktivny((a) => Math.min(navrhy.length - 1, a + 1));
            } else if (mriezka && e.key === 'ArrowLeft') {
              setAktivny((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              vyber(navrhy[Math.min(aktivny, navrhy.length - 1)]);
            } else if (e.key === 'Escape') {
              setOtvorene(false);
            }
          }}
        />
      </div>
      {ukaz && (
        <div className={'navrhy' + (mriezka ? ' mriezka' : '')} ref={zoznam} role="listbox" onMouseDown={(e) => e.preventDefault()}>
          {nadpis && <div className="navrhy-nadpis">{nadpis}</div>}
          <div className="navrhy-polozky">
            {navrhy.map((n, i) => (
              <button
                type="button"
                key={n.kluc}
                role="option"
                aria-selected={i === aktivny}
                className={'navrh' + (i === aktivny ? ' aktivny' : '')}
                onMouseEnter={() => setAktivny(i)}
                onClick={() => vyber(n)}
              >
                <span className="navrh-text">
                  <span className="navrh-nazov">
                    <Zvyrazni text={n.nazov} hladane={value} />
                  </span>
                  {n.popis && <span className="navrh-popis">{n.popis}</span>}
                </span>
                {n.znacka && <span className="navrh-znacka">{n.znacka}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </label>
  );
}
