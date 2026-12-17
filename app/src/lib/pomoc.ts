// Texty pomoci pre každú obrazovku (bod 8). Upravujú sa tu, bez zásahu do obrazoviek.
export interface Pomoc {
  nadpis: string;
  kroky: [string, string][];
  tip?: string;
}

export const POMOC: Record<string, Pomoc> = {
  '/': {
    nadpis: 'Domov',
    kroky: [
      ['Vyberte, čo idete robiť', 'Kliknite na veľké tlačidlo alebo stlačte na klávesnici číslo 1 až 4.'],
      ['Dnes na rade', 'Dole vidíte, kto je dnes objednaný. Tlačidlom Začať pálenie rovno otvoríte pálenie pre neho.'],
      ['Uložené', 'Vpravo hore vidíte, či je všetko uložené. Aplikácia funguje aj bez internetu.'],
    ],
    tip: 'Ďalšie veci (termíny, colný úrad, zálohy, prehľady) sú v ponuke Viac.',
  },
  '/palenie/1': {
    nadpis: 'Pálenie: kto páli',
    kroky: [
      ['Nájdite pestovateľa', 'Napíšte prvé písmená priezviska. Ak je dnes objednaný, je rovno v zozname.'],
      ['Skenovať občiansky preukaz', 'Odfoťte zadnú stranu preukazu. Ak už pestovateľ u vás bol, hneď ho vyberie. Ak nie, vyplní meno, dátum narodenia a číslo OP, vy doplníte adresu.'],
      ['Nový pestovateľ', 'Bez preukazu: kliknite na Nový pestovateľ a vyplňte údaje ručne.'],
      ['Kvas a kotol', 'Vyberte ovocie, zadajte litre kvasu a kotol, na ktorom sa páli.'],
      ['Povedať hlasom', 'Kliknite na Povedať hlasom a povedzte napríklad: Ján Novák, slivky, dvesto litrov kvasu, kotol dva. Skontrolujte, čo aplikácia počula, a kliknite na Áno, vyplniť.'],
    ],
  },
  '/palenie/2': {
    nadpis: 'Pálenie: meranie',
    kroky: [
      ['Pozrite sa na počítadlo', 'Zadajte číslo, ktoré ukazuje teraz po pálení. Predošlé si aplikácia pamätá.'],
      ['Ponorte liehomer', 'Zapíšte, koľko percent ukazuje. Stačí jedno desatinné miesto.'],
      ['Zmerajte teplotu', 'Prepočet na 20 °C urobí aplikácia sama.'],
    ],
    tip: 'Čísla môžete písať aj na klávesnici počítača alebo povedať: kliknite hore na Hovoriť a povedzte napríklad: počítadlo 1530, liehomer 52 celá 4, teplota 18 stupňov.',
  },
  '/palenie/3': {
    nadpis: 'Pálenie: doklad',
    kroky: [
      ['Skontrolujte sumu', 'Daň aj cena sú vypočítané. Limit 43 l a. na domácnosť sa sleduje sám.'],
      ['Zľava, drevo, odpad', 'Ak treba, zapnite drevo či odpad alebo zadajte zľavu.'],
      ['Vytlačte doklad', 'Tlačidlom Uložiť a vytlačiť sa pálenie uzavrie a otvorí sa doklad na tlač.'],
    ],
  },
  '/pestovatelia': {
    nadpis: 'Pestovatelia',
    kroky: [
      ['Hľadanie', 'Píšte priezvisko, meno, obec alebo číslo občianskeho preukazu.'],
      ['Detail', 'Kliknutím na riadok uvidíte údaje, pálenia a koľko zostáva z limitu domácnosti.'],
    ],
  },
  '/terminy': {
    nadpis: 'Termíny',
    kroky: [
      ['Vyberte deň', 'Hore kliknite na deň, ktorý chcete vidieť.'],
      ['Nový termín', 'Tlačidlom Nový termín zapíšete objednávku, ktorá prišla telefonicky.'],
      ['Začať pálenie', 'Pri termíne kliknite na Začať pálenie a údaje sa vyplnia samé.'],
      ['SMS', 'Tlačidlo SMS otvorí v mobile správu s pripraveným textom. Stačí ju odoslať.'],
      ['Online rezervácia', 'Zapnite ju vpravo a dajte pestovateľom odkaz alebo vytlačte plagát s QR kódom. Termíny z webu majú štítok Z webu.'],
    ],
  },
  '/colny-urad': {
    nadpis: 'Hlásenie pre colný úrad',
    kroky: [
      ['Vyberte mesiac', 'Súhrn sa vypočíta sám zo všetkých pálení v mesiaci.'],
      ['Skontrolujte', 'Ak niečo nesedí, aplikácia to ukáže a povie, ktoré pálenie treba opraviť.'],
      ['Pripravte hlásenie', 'Vytlačte ho alebo uložte do PDF. Po odoslaní mesiac uzavrite.'],
    ],
  },
  '/zaloha': {
    nadpis: 'Záloha a obnova',
    kroky: [
      ['Automaticky', 'Aplikácia sa zálohuje sama raz denne. Pri pripojení sú údaje aj na serveri.'],
      ['Zálohovať teraz', 'Stiahne súbor so všetkými údajmi. Uložte ho napríklad na USB kľúč.'],
      ['Obnoviť', 'Vráti údaje zo zálohy. Pred obnovou sa súčasný stav sám zazálohuje.'],
    ],
  },
  '/prehlady': {
    nadpis: 'Prehľady',
    kroky: [
      ['Sezóna', 'Čísla sú za výrobné obdobie od 1. júla do 30. júna.'],
      ['Porovnanie', 'Pri tržbách a počte pálení vidíte rozdiel oproti minulej sezóne k rovnakému dňu.'],
    ],
  },
  '/zakazky': {
    nadpis: 'Zákazky',
    kroky: [
      ['Prijať kvas', 'Keď pestovateľ prinesie kvas, kliknite na Prijať kvas, vyberte ho a zapíšte druhy a litre.'],
      ['Čaká na pálenie', 'Tu sú všetky prijaté kvasy. Pri zákazke kliknite na Páliť a údaje sa vyplnia samé.'],
      ['Odovzdať', 'Keď je všetko vypálené, zákazka je Na odovzdanie. Po odovzdaní sa vytlačí protokol.'],
    ],
  },
  '/zakazka': {
    nadpis: 'Zákazka',
    kroky: [
      ['Tlač', 'Žiadosť dajte pestovateľovi podpísať, štítok nalepte na sudy.'],
      ['Páliť', 'Každý kvas sa páli zvlášť tlačidlom Páliť. Doklad sa vytvorí ako pri bežnom pálení.'],
      ['Platba', 'Zaplatiť sa dá po každom pálení alebo naraz za celú zákazku.'],
    ],
  },
  '/pokladna': {
    nadpis: 'Pokladňa',
    kroky: [
      ['Deň', 'Vidíte všetky platby za vybraný deň a súčty podľa spôsobu platby.'],
      ['Iný príjem a výdaj', 'Zapíšte napríklad predaj fliaš alebo nákup dreva.'],
      ['Nezaplatené', 'Zoznam dokladov a zákaziek, za ktoré ešte nie je zaplatené.'],
    ],
    tip: 'Pokladňa v aplikácii nenahrádza eKasu. Hotovostné platby treba blokovať aj v registračnej pokladnici.',
  },
  '/alcocalc': {
    nadpis: 'AlcoCalc a riedenie',
    kroky: [
      ['Prepočet', 'Zadajte, čo ukazuje liehomer, teplotu a litre. Sila pri 20 °C a l a. sa vypočíta.'],
      ['Riedenie', 'Zadajte, na koľko % chcete riediť, a uvidíte, koľko vody pridať.'],
    ],
  },
  '/historia': {
    nadpis: 'História zmien',
    kroky: [['Hľadanie', 'Napíšte meno, číslo dokladu alebo meno pracovníka. Vidíte, kto čo a kedy urobil.']],
  },
  '/nastavenia': {
    nadpis: 'Nastavenia',
    kroky: [
      ['Vzhľad', 'Svetlý alebo tmavý režim a veľkosť písma platia pre toto zariadenie.'],
      ['Kotly', 'Pridáte nový kotol, premenujete ho alebo vyradíte z prevádzky.'],
      ['Ceny a sadzby', 'Mení ich iba majiteľ. Nové sadzby zadajte s dátumom, od kedy platia.'],
      ['Používatelia', 'Každý pracovník má vlastné meno a heslo.'],
    ],
  },
};

export function pomocPre(cesta: string): Pomoc {
  if (POMOC[cesta]) return POMOC[cesta];
  const k = Object.keys(POMOC)
    .filter((x) => x !== '/' && cesta.startsWith(x))
    .sort((a, b) => b.length - a.length)[0];
  return POMOC[k ?? '/'];
}
