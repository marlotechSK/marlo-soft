import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { getMeta } from './lib/db';
import { automatickaZaloha } from './lib/backup';
import { PomocProvider, useSync } from './ui/common';
import { Domov } from './screens/Domov';
import { Palenie } from './screens/Palenie';
import { DetailPestovatela, NovyPestovatel, ZoznamPestovatelov } from './screens/Pestovatelia';
import { Doklad, ZoznamDokladov } from './screens/Doklady';
import { Terminy } from './screens/Terminy';
import { ColnyUrad, Prehlady, Zaloha } from './screens/Majitel';
import { Nastavenia, pouziTemu, type Tema } from './screens/Nastavenia';
import { DetailZakazky, NovaZakazka, ZoznamZakaziek } from './screens/Zakazky';
import { Pokladna } from './screens/Pokladna';
import { AlcoCalc, Historia } from './screens/Nastroje';
import { Prihlasenie } from './screens/Prihlasenie';

export default function App() {
  const s = useSync();
  useEffect(() => {
    (async () => pouziTemu(await getMeta<Tema>('tema', 'svetly'), await getMeta<number>('pismo', 1)))();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const h = async () => pouziTemu(await getMeta<Tema>('tema', 'svetly'), await getMeta<number>('pismo', 1));
    mq.addEventListener('change', h);
    automatickaZaloha();
    const t = setInterval(automatickaZaloha, 60 * 60 * 1000);
    return () => {
      mq.removeEventListener('change', h);
      clearInterval(t);
    };
  }, []);
  if (!s) return null;
  if (s.rezim === 'nenastavene') return <Prihlasenie />;
  return (
    <HashRouter>
      <PomocProvider>
        <div className="app">
          <Routes>
            <Route path="/" element={<Domov />} />
            <Route path="/palenie" element={<Navigate to="/palenie/1" replace />} />
            <Route path="/palenie/:krok" element={<Palenie />} />
            <Route path="/pestovatelia" element={<ZoznamPestovatelov />} />
            <Route path="/pestovatelia/novy" element={<NovyPestovatel />} />
            <Route path="/pestovatelia/:id" element={<DetailPestovatela />} />
            <Route path="/doklady" element={<ZoznamDokladov />} />
            <Route path="/doklad/:id" element={<Doklad />} />
            <Route path="/den" element={<ZoznamDokladov den />} />
            <Route path="/terminy" element={<Terminy />} />
            <Route path="/colny-urad" element={<ColnyUrad />} />
            <Route path="/prehlady" element={<Prehlady />} />
            <Route path="/zaloha" element={<Zaloha />} />
            <Route path="/nastavenia" element={<Nastavenia />} />
            <Route path="/zakazky" element={<ZoznamZakaziek />} />
            <Route path="/zakazky/nova" element={<NovaZakazka />} />
            <Route path="/zakazka/:id" element={<DetailZakazky />} />
            <Route path="/pokladna" element={<Pokladna />} />
            <Route path="/alcocalc" element={<AlcoCalc />} />
            <Route path="/historia" element={<Historia />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </PomocProvider>
    </HashRouter>
  );
}
