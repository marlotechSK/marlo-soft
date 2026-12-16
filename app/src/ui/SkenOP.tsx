// Skenovanie zadnej strany občianskeho preukazu kamerou alebo z fotky.
import { useEffect, useRef, useState } from 'react';
import { Camera, IdentificationCard, Image as Obrazok } from '@phosphor-icons/react';
import { citajFotku, citajOP, pripravCitac, pripravObraz } from '../lib/ocr';
import type { UdajeOP } from '../lib/mrz';
import { Dialog } from './common';

const kameraDostupna = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

export function SkenOP({ onNacitane, onZrusit }: { onNacitane: (u: UdajeOP) => void; onZrusit: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const subor = useRef<HTMLInputElement>(null);
  const [stav, setStav] = useState<'pripravuje' | 'kamera' | 'cita' | 'bez-kamery' | 'chyba'>(kameraDostupna() ? 'pripravuje' : 'bez-kamery');
  const [sprava, setSprava] = useState('');
  const hotovo = useRef(false);
  const spatne = useRef(onNacitane);
  useEffect(() => {
    spatne.current = onNacitane;
  }, [onNacitane]);

  // Čítačka sa načíta hneď (prvýkrát to trvá pár sekúnd, potom je v zariadení aj bez internetu).
  useEffect(() => {
    pripravCitac().catch(() => setSprava('Čítačku sa nepodarilo načítať. Skúste to znova alebo vyplňte údaje ručne.'));
  }, []);

  useEffect(() => {
    if (!kameraDostupna()) return;
    let stream: MediaStream | null = null;
    let casovac = 0;
    let zrusene = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (zrusene) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setStav('kamera');
        const skus = async () => {
          if (zrusene || hotovo.current) return;
          const w = v.videoWidth,
            h = v.videoHeight;
          if (w && h) {
            // Výrez podľa rámčeka na obrazovke: stredná časť, spodná tretina rámčeka = MRZ.
            const rw = w * 0.86,
              rh = rw / 1.586;
            const rx = (w - rw) / 2,
              ry = Math.max(0, (h - rh) / 2);
            const obraz = pripravObraz(v, w, h, { x: rx, y: ry + rh * 0.55, w: rw, h: Math.min(rh * 0.45, h - ry - rh * 0.55) });
            try {
              const { udaje } = await citajOP(obraz);
              if (udaje && !hotovo.current) {
                hotovo.current = true;
                spatne.current(udaje);
                return;
              }
            } catch {
              /* skúsime znova */
            }
          }
          casovac = window.setTimeout(skus, 400);
        };
        casovac = window.setTimeout(skus, 600);
      } catch {
        if (!zrusene) setStav('bez-kamery');
      }
    })();
    return () => {
      zrusene = true;
      clearTimeout(casovac);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const zFotky = async (f?: File) => {
    if (!f) return;
    setStav('cita');
    setSprava('');
    try {
      const u = await citajFotku(f);
      if (u) {
        hotovo.current = true;
        spatne.current(u);
      } else {
        setStav(kameraDostupna() ? 'kamera' : 'bez-kamery');
        setSprava('Údaje sa nepodarilo prečítať. Odfoťte zadnú stranu preukazu zblízka, rovno a bez odleskov.');
      }
    } catch (e) {
      console.error('Skenovanie OP:', e);
      setStav('chyba');
      setSprava('Fotku sa nepodarilo spracovať.');
    }
  };

  return (
    <Dialog nadpis="Skenovať občiansky preukaz" varovanie={false}>
      {stav !== 'bez-kamery' && (
        <div className="sken">
          <video ref={video} playsInline muted />
          <div className="sken-ramik">
            <span>Sem dajte zadnú stranu preukazu</span>
          </div>
        </div>
      )}
      <p style={{ fontSize: '1.15rem' }}>
        {stav === 'pripravuje' && 'Zapína sa kamera…'}
        {stav === 'kamera' && 'Podržte zadnú stranu preukazu v rámčeku. Riadky so znakmi <<< musia byť ostré. Údaje sa načítajú samé.'}
        {stav === 'cita' && 'Čítam údaje z fotky…'}
        {stav === 'bez-kamery' && (
          <>
            <IdentificationCard size={28} weight="duotone" style={{ verticalAlign: 'middle' }} /> Odfoťte <b>zadnú stranu</b> preukazu (tú s riadkami znakov &lt;&lt;&lt;) alebo vyberte fotku.
          </>
        )}
      </p>
      {sprava && <div className="oznam warn">{sprava}</div>}
      <input ref={subor} type="file" accept="image/*" capture="environment" hidden onChange={(e) => zFotky(e.target.files?.[0])} />
      <div className="between">
        <button className="btn" onClick={onZrusit}>
          Zrušiť
        </button>
        <button className="btn prim big" onClick={() => subor.current?.click()} disabled={stav === 'cita'}>
          {stav === 'bez-kamery' ? <Camera size={30} weight="duotone" /> : <Obrazok size={30} weight="duotone" />}
          {stav === 'bez-kamery' ? 'Odfotiť preukaz' : 'Vybrať fotku'}
        </button>
      </div>
    </Dialog>
  );
}
