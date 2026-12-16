import { useEffect, useState } from 'react';
import { CloudArrowUp, Desktop } from '@phosphor-icons/react';
import { getMeta } from '../lib/db';
import { pouzivatLokalne, predvolenyServer, prihlas, stavServera } from '../lib/sync';

export function Prihlasenie() {
  const [server, setServer] = useState(predvolenyServer());
  const [meno, setMeno] = useState('');
  const [heslo, setHeslo] = useState('');
  const [chyba, setChyba] = useState('');
  const [stav, setStav] = useState<'?' | 'ok' | 'nenastaveny' | 'nedostupny'>('?');
  const [caka, setCaka] = useState(false);
  const [lokal, setLokal] = useState(false);

  useEffect(() => {
    getMeta<string>('server', predvolenyServer()).then(setServer);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      stavServera(server)
        .then((s) => setStav(s.nastavene ? 'ok' : 'nenastaveny'))
        .catch(() => setStav('nedostupny'));
    }, 300);
    return () => clearTimeout(t);
  }, [server]);

  const odoslat = async (e: React.FormEvent) => {
    e.preventDefault();
    setCaka(true);
    setChyba('');
    try {
      await prihlas(meno.trim(), heslo, server);
    } catch (err) {
      setChyba((err as Error).message || 'Nepodarilo sa prihlásiť.');
    } finally {
      setCaka(false);
    }
  };

  return (
    <div className="prihlasenie stack" style={{ gap: 20 }}>
      <div>
        <h1>Marlo-Soft</h1>
        <p className="muted">Evidencia pestovateľského pálenia</p>
      </div>
      {!lokal ? (
        <form className="card stack" onSubmit={odoslat}>
          <h2 style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <CloudArrowUp size={36} weight="duotone" color="var(--acc)" /> Prihlásenie
          </h2>
          <label className="pole">
            Meno
            <div className="vstup">
              <input className="malo" autoFocus autoComplete="username" value={meno} onChange={(e) => setMeno(e.target.value)} />
            </div>
          </label>
          <label className="pole">
            Heslo
            <div className="vstup">
              <input className="malo" type="password" autoComplete="current-password" value={heslo} onChange={(e) => setHeslo(e.target.value)} />
            </div>
          </label>
          {chyba && <div className="oznam err">{chyba}</div>}
          {stav === 'nenastaveny' && (
            <div className="oznam warn">
              <span>
                Server ešte nie je nastavený. <a href={server.replace(/\/?$/, '/') + 'setup.php'}>Vytvoriť účet majiteľa</a>
              </span>
            </div>
          )}
          {stav === 'nedostupny' && <div className="oznam warn">Server je nedostupný. Skontrolujte adresu alebo pracujte iba v tomto zariadení.</div>}
          <button className="btn acc big wide" disabled={caka || !meno || !heslo}>
            {caka ? 'Prihlasujem…' : 'Prihlásiť sa'}
          </button>
          <details>
            <summary className="muted" style={{ cursor: 'pointer' }}>
              Adresa servera
            </summary>
            <div className="vstup" style={{ marginTop: 10 }}>
              <input className="malo" value={server} onChange={(e) => setServer(e.target.value)} />
            </div>
          </details>
        </form>
      ) : (
        <div className="card stack">
          <h2>Iba v tomto zariadení</h2>
          <p className="muted">Údaje zostanú len tu. Na server sa môžete pripojiť neskôr v Nastaveniach a údaje sa tam prenesú.</p>
          <label className="pole">
            Vaše meno (na dokladoch)
            <div className="vstup">
              <input className="malo" autoFocus value={meno} onChange={(e) => setMeno(e.target.value)} />
            </div>
          </label>
          <button className="btn acc big wide" onClick={() => pouzivatLokalne(meno.trim())}>
            Začať
          </button>
          <button className="btn wide" onClick={() => setLokal(false)}>
            Späť na prihlásenie
          </button>
        </div>
      )}
      {!lokal && (
        <button className="btn wide" onClick={() => setLokal(true)}>
          <Desktop size={28} weight="duotone" /> Pracovať iba v tomto zariadení
        </button>
      )}
    </div>
  );
}
