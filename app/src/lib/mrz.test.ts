import { describe, expect, it } from 'vitest';
import { citajMRZ, citajTD1, kontrolnaCislica, zostavTD1 } from './mrz';

describe('MRZ občianskeho preukazu', () => {
  it('kontrolná číslica podľa ICAO 9303', () => {
    expect(kontrolnaCislica('L898902C3')).toBe('6');
    expect(kontrolnaCislica('740812')).toBe('2');
    expect(kontrolnaCislica('120415')).toBe('9');
  });
  const mrz = zostavTD1({ cisloOP: 'EB1234567', nar: '581124', poh: 'M', plat: '310512', priezvisko: 'Frank', meno: 'Jan Peter' });
  it('prečíta správnu MRZ', () => {
    const u = citajTD1(mrz[0], mrz[1], mrz[2])!;
    expect(u).toMatchObject({ priezvisko: 'Frank', meno: 'Jan Peter', cisloOP: 'EB1234567', datumNarodenia: '1958-11-24', platnostDo: '2031-05-12', pohlavie: 'M', stat: 'SVK' });
  });
  it('opraví typické chyby čítania (O/0, B/8, K namiesto <) a nájde riadky v texte', () => {
    const zle = [mrz[0].replace('EB1', 'E81').replace('<<<<', '<K<<'), mrz[1].replace('58', '5B').replace(/0/, 'O'), mrz[2]];
    const u = citajMRZ('Slovenska republika\n' + zle.join('\n') + '\n');
    expect(u?.cisloOP).toBe('EB1234567');
    expect(u?.datumNarodenia).toBe('1958-11-24');
    expect(u?.priezvisko).toBe('Frank');
  });
  it('zle prečítané číslo neprejde kontrolou', () => {
    expect(citajTD1(mrz[0].replace('4567', '4568'), mrz[1], mrz[2])).toBeNull();
  });
});

describe('opravy zámen číslic', () => {
  it('opraví 8 prečítanú ako 3 v dátume narodenia, ak sedí celková kontrola', () => {
    const m = zostavTD1({ cisloOP: 'EB1234567', nar: '581124', poh: 'M', plat: '310512', priezvisko: 'Novakova', meno: 'Maria' });
    const u = citajTD1(m[0], m[1].replace('5811', '5311').replace('SVK', '5VK'), m[2]);
    expect(u?.datumNarodenia).toBe('1958-11-24');
  });
});
