<?php
// Skúšobné termíny pálenia (50 ks, 18.12.2026 až 16.3.2027) pre pálenicu používateľa "Marek".
// Spúšťa sa iba z GitHub Actions (workflow "Skúšobné termíny") s tokenom nasadenia (DEPLOY_TOKEN).
// POST            = vloží alebo obnoví termíny (opakovanie nič nezdvojí, id sú pevné "skusobny-termin-NNN")
// POST ?zmazat=1  = skúšobné termíny zmaže (zariadenia ich pri synchronizácii odstránia)
declare(strict_types=1);
require __DIR__ . '/lib.php';

const TOKEN_SHA256 = '759fb55dc76a14a9ea66ec271356ff85fc262c235949518e39e4967a866ece75';
const POUZIVATEL = 'Marek';

$auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
$token = preg_replace('/^Bearer\s+/i', '', trim($auth));
if ($token === '' || !hash_equals(TOKEN_SHA256, hash('sha256', $token))) {
    usleep(500000);
    odpoved(['ok' => false, 'chyba' => 'Neplatný token'], 403);
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') odpoved(['ok' => false, 'chyba' => 'Len POST'], 405);

$TERMINY = json_decode(<<<'JSON'
[
{
"datum": "2026-12-18",
"cas": "14:30",
"k": 0,
"meno": "Anton Horváth",
"telefon": "+421 900 000 616",
"ovocie": "Hrušky",
"kvasL": 80,
"zdroj": "web",
"id": "skusobny-termin-001"
},
{
"datum": "2026-12-19",
"cas": "09:30",
"k": 0,
"meno": "Ivan Gajdoš",
"telefon": "+421 900 000 890",
"ovocie": "Marhule",
"kvasL": 60,
"zdroj": "web",
"id": "skusobny-termin-002"
},
{
"datum": "2026-12-22",
"cas": "09:30",
"k": 0,
"meno": "Ján Hudák",
"telefon": "+421 900 000 632",
"ovocie": "Marhule",
"kvasL": 150,
"zdroj": "web",
"id": "skusobny-termin-003"
},
{
"datum": "2026-12-28",
"cas": "12:00",
"k": 1,
"meno": "Jozef Novák",
"telefon": "+421 900 000 865",
"ovocie": "Slivky",
"kvasL": 180,
"zdroj": "web",
"id": "skusobny-termin-004"
},
{
"datum": "2026-12-29",
"cas": "09:30",
"k": 0,
"meno": "Karol Tóth",
"telefon": "+421 900 000 609",
"ovocie": "Jablká",
"kvasL": 100,
"zdroj": "telefon",
"id": "skusobny-termin-005"
},
{
"datum": "2026-12-30",
"cas": "14:30",
"k": 1,
"meno": "Ján Lukáč",
"telefon": null,
"ovocie": "Slivky",
"kvasL": 100,
"zdroj": "telefon",
"id": "skusobny-termin-006"
},
{
"datum": "2027-01-02",
"cas": "14:30",
"k": 1,
"meno": "Juraj Marko",
"telefon": "+421 900 000 327",
"ovocie": "Hrušky",
"kvasL": 80,
"zdroj": "telefon",
"id": "skusobny-termin-007"
},
{
"datum": "2027-01-04",
"cas": "17:00",
"k": 1,
"meno": "Mária Kollárová",
"telefon": "+421 900 000 519",
"ovocie": "Slivky",
"kvasL": 60,
"zdroj": "telefon",
"id": "skusobny-termin-008"
},
{
"datum": "2027-01-07",
"cas": "12:00",
"k": 1,
"meno": "Michal Urban",
"telefon": "+421 900 000 549",
"ovocie": "Slivky",
"kvasL": 180,
"zdroj": "telefon",
"id": "skusobny-termin-009"
},
{
"datum": "2027-01-08",
"cas": "12:00",
"k": 0,
"meno": "Milan Mihálik",
"telefon": "+421 900 000 301",
"ovocie": "Slivky",
"kvasL": 300,
"zdroj": "web",
"id": "skusobny-termin-010"
},
{
"datum": "2027-01-11",
"cas": "12:00",
"k": 1,
"meno": "Ivan Lukáč",
"telefon": "+421 900 000 472",
"ovocie": "Jablká",
"kvasL": 120,
"zdroj": "telefon",
"id": "skusobny-termin-011"
},
{
"datum": "2027-01-12",
"cas": "07:00",
"k": 0,
"meno": "Rudolf Gajdoš",
"telefon": "+421 900 000 282",
"ovocie": "Jablká",
"kvasL": 250,
"zdroj": "telefon",
"id": "skusobny-termin-012"
},
{
"datum": "2027-01-12",
"cas": "12:00",
"k": 1,
"meno": "Juraj Lukáč",
"telefon": "+421 900 000 718",
"ovocie": "Slivky",
"kvasL": 120,
"zdroj": "telefon",
"id": "skusobny-termin-013"
},
{
"datum": "2027-01-14",
"cas": "09:30",
"k": 1,
"meno": "Vladimír Baláž",
"telefon": "+421 900 000 452",
"ovocie": "Marhule",
"kvasL": 120,
"zdroj": "telefon",
"id": "skusobny-termin-014"
},
{
"datum": "2027-01-15",
"cas": "17:00",
"k": 0,
"meno": "Jozef Kollár",
"telefon": "+421 900 000 194",
"ovocie": "Hrušky",
"kvasL": 200,
"zdroj": "telefon",
"id": "skusobny-termin-015"
},
{
"datum": "2027-01-18",
"cas": "07:00",
"k": 1,
"meno": "Peter Tóth",
"telefon": "+421 900 000 364",
"ovocie": "Jablká",
"kvasL": 80,
"zdroj": "telefon",
"id": "skusobny-termin-016"
},
{
"datum": "2027-01-18",
"cas": "09:30",
"k": 1,
"meno": "Pavol Gajdoš",
"telefon": "+421 900 000 992",
"ovocie": "Slivky",
"kvasL": 220,
"zdroj": "telefon",
"id": "skusobny-termin-017"
},
{
"datum": "2027-01-20",
"cas": "12:00",
"k": 0,
"meno": "Anton Kollár",
"telefon": "+421 900 000 924",
"ovocie": "Zmes",
"kvasL": 100,
"zdroj": "telefon",
"id": "skusobny-termin-018"
},
{
"datum": "2027-01-21",
"cas": "12:00",
"k": 0,
"meno": "Michal Novák",
"telefon": "+421 900 000 905",
"ovocie": "Slivky",
"kvasL": 150,
"zdroj": "telefon",
"id": "skusobny-termin-019"
},
{
"datum": "2027-01-21",
"cas": "14:30",
"k": 0,
"meno": "Eva Marková",
"telefon": "+421 900 000 895",
"ovocie": "Marhule",
"kvasL": 300,
"zdroj": "web",
"id": "skusobny-termin-020"
},
{
"datum": "2027-01-23",
"cas": "17:00",
"k": 1,
"meno": "Štefan Gajdoš",
"telefon": "+421 900 000 488",
"ovocie": "Slivky",
"kvasL": 60,
"zdroj": "web",
"id": "skusobny-termin-021"
},
{
"datum": "2027-01-25",
"cas": "07:00",
"k": 1,
"meno": "Helena Molnárová",
"telefon": "+421 900 000 614",
"ovocie": "Jablká",
"kvasL": 180,
"zdroj": "web",
"id": "skusobny-termin-022"
},
{
"datum": "2027-01-25",
"cas": "17:00",
"k": 1,
"meno": "Anna Urbanová",
"telefon": "+421 900 000 155",
"ovocie": "Jablká",
"kvasL": 200,
"zdroj": "telefon",
"id": "skusobny-termin-023"
},
{
"datum": "2027-01-26",
"cas": "17:00",
"k": 0,
"meno": "Anna Urbanová",
"telefon": "+421 900 000 501",
"ovocie": "Zmes",
"kvasL": 220,
"zdroj": "telefon",
"id": "skusobny-termin-024"
},
{
"datum": "2027-01-29",
"cas": "14:30",
"k": 0,
"meno": "Michal Kováč",
"telefon": "+421 900 000 250",
"ovocie": "Slivky",
"kvasL": 300,
"zdroj": "web",
"id": "skusobny-termin-025"
},
{
"datum": "2027-02-01",
"cas": "09:30",
"k": 0,
"meno": "Ján Kráľ",
"telefon": null,
"ovocie": "Marhule",
"kvasL": 300,
"zdroj": "telefon",
"id": "skusobny-termin-026"
},
{
"datum": "2027-02-02",
"cas": "09:30",
"k": 0,
"meno": "Mária Urbanová",
"telefon": "+421 900 000 285",
"ovocie": "Hrušky",
"kvasL": 80,
"zdroj": "web",
"id": "skusobny-termin-027"
},
{
"datum": "2027-02-02",
"cas": "09:30",
"k": 1,
"meno": "Pavol Kollár",
"telefon": "+421 900 000 560",
"ovocie": "Jablká",
"kvasL": 60,
"zdroj": "telefon",
"id": "skusobny-termin-028"
},
{
"datum": "2027-02-02",
"cas": "12:00",
"k": 0,
"meno": "Eva Urbanová",
"telefon": "+421 900 000 279",
"ovocie": "Hrušky",
"kvasL": 200,
"zdroj": "telefon",
"id": "skusobny-termin-029"
},
{
"datum": "2027-02-02",
"cas": "17:00",
"k": 1,
"meno": "Milan Mihálik",
"telefon": null,
"ovocie": "Jablká",
"kvasL": 220,
"zdroj": "telefon",
"id": "skusobny-termin-030"
},
{
"datum": "2027-02-05",
"cas": "07:00",
"k": 0,
"meno": "Michal Kollár",
"telefon": "+421 900 000 670",
"ovocie": "Slivky",
"kvasL": 200,
"zdroj": "web",
"id": "skusobny-termin-031"
},
{
"datum": "2027-02-08",
"cas": "07:00",
"k": 0,
"meno": "Helena Nováková",
"telefon": "+421 900 000 740",
"ovocie": "Slivky",
"kvasL": 250,
"zdroj": "telefon",
"id": "skusobny-termin-032"
},
{
"datum": "2027-02-09",
"cas": "17:00",
"k": 0,
"meno": "Marta Szabóová",
"telefon": null,
"ovocie": "Slivky",
"kvasL": 300,
"zdroj": "web",
"id": "skusobny-termin-033"
},
{
"datum": "2027-02-10",
"cas": "09:30",
"k": 0,
"meno": "Milan Mihálik",
"telefon": "+421 900 000 932",
"ovocie": "Slivky",
"kvasL": 300,
"zdroj": "telefon",
"id": "skusobny-termin-034"
},
{
"datum": "2027-02-11",
"cas": "07:00",
"k": 0,
"meno": "Dušan Mihálik",
"telefon": "+421 900 000 491",
"ovocie": "Slivky",
"kvasL": 200,
"zdroj": "web",
"id": "skusobny-termin-035"
},
{
"datum": "2027-02-12",
"cas": "07:00",
"k": 1,
"meno": "Milan Molnár",
"telefon": "+421 900 000 229",
"ovocie": "Slivky",
"kvasL": 300,
"zdroj": "web",
"id": "skusobny-termin-036"
},
{
"datum": "2027-02-13",
"cas": "09:30",
"k": 0,
"meno": "Eva Kováčová",
"telefon": "+421 900 000 464",
"ovocie": "Jablká",
"kvasL": 250,
"zdroj": "web",
"id": "skusobny-termin-037"
},
{
"datum": "2027-02-15",
"cas": "09:30",
"k": 0,
"meno": "Anton Kováč",
"telefon": "+421 900 000 587",
"ovocie": "Hrušky",
"kvasL": 200,
"zdroj": "telefon",
"id": "skusobny-termin-038"
},
{
"datum": "2027-02-17",
"cas": "07:00",
"k": 0,
"meno": "Jozef Tóth",
"telefon": "+421 900 000 755",
"ovocie": "Slivky",
"kvasL": 250,
"zdroj": "telefon",
"id": "skusobny-termin-039"
},
{
"datum": "2027-02-18",
"cas": "14:30",
"k": 0,
"meno": "Juraj Varga",
"telefon": "+421 900 000 856",
"ovocie": "Marhule",
"kvasL": 250,
"zdroj": "telefon",
"id": "skusobny-termin-040"
},
{
"datum": "2027-02-19",
"cas": "09:30",
"k": 1,
"meno": "Michal Urban",
"telefon": "+421 900 000 726",
"ovocie": "Hrušky",
"kvasL": 120,
"zdroj": "web",
"id": "skusobny-termin-041"
},
{
"datum": "2027-02-22",
"cas": "17:00",
"k": 0,
"meno": "Anton Urban",
"telefon": "+421 900 000 886",
"ovocie": "Hrušky",
"kvasL": 60,
"zdroj": "web",
"id": "skusobny-termin-042"
},
{
"datum": "2027-02-25",
"cas": "07:00",
"k": 1,
"meno": "Anton Mihálik",
"telefon": "+421 900 000 308",
"ovocie": "Jablká",
"kvasL": 120,
"zdroj": "telefon",
"id": "skusobny-termin-043"
},
{
"datum": "2027-02-27",
"cas": "14:30",
"k": 1,
"meno": "Milan Molnár",
"telefon": "+421 900 000 724",
"ovocie": "Hrušky",
"kvasL": 60,
"zdroj": "web",
"id": "skusobny-termin-044"
},
{
"datum": "2027-03-01",
"cas": "07:00",
"k": 1,
"meno": "Juraj Marko",
"telefon": "+421 900 000 378",
"ovocie": "Jablká",
"kvasL": 120,
"zdroj": "telefon",
"id": "skusobny-termin-045"
},
{
"datum": "2027-03-01",
"cas": "09:30",
"k": 0,
"meno": "Marta Szabóová",
"telefon": "+421 900 000 380",
"ovocie": "Slivky",
"kvasL": 200,
"zdroj": "telefon",
"id": "skusobny-termin-046"
},
{
"datum": "2027-03-01",
"cas": "12:00",
"k": 0,
"meno": "Juraj Horváth",
"telefon": "+421 900 000 878",
"ovocie": "Slivky",
"kvasL": 60,
"zdroj": "telefon",
"id": "skusobny-termin-047"
},
{
"datum": "2027-03-06",
"cas": "17:00",
"k": 1,
"meno": "Vladimír Novák",
"telefon": "+421 900 000 541",
"ovocie": "Jablká",
"kvasL": 200,
"zdroj": "web",
"id": "skusobny-termin-048"
},
{
"datum": "2027-03-09",
"cas": "12:00",
"k": 1,
"meno": "Jozef Hudák",
"telefon": null,
"ovocie": "Slivky",
"kvasL": 100,
"zdroj": "telefon",
"id": "skusobny-termin-049"
},
{
"datum": "2027-03-16",
"cas": "09:30",
"k": 0,
"meno": "Mária Kráľová",
"telefon": null,
"ovocie": "Slivky",
"kvasL": 300,
"zdroj": "web",
"id": "skusobny-termin-050"
}
]
JSON, true);

$pdo = pdo();
$st = $pdo->prepare('SELECT palenica_id FROM pouzivatelia WHERE LOWER(meno) = LOWER(?)');
$st->execute([POUZIVATEL]);
$palenica = $st->fetchColumn();
if ($palenica === false) odpoved(['ok' => false, 'chyba' => 'Používateľ ' . POUZIVATEL . ' neexistuje'], 404);
$palenica = (int)$palenica;

// Kotly z nastavení pálenice, inak predvolené 1 a 2.
$kotly = [1, 2];
$st = $pdo->prepare("SELECT data FROM zaznamy WHERE palenica_id = ? AND tbl = 'nastavenia' AND id = 'kotly' AND del = 0");
$st->execute([$palenica]);
if ($r = $st->fetchColumn()) {
    $h = json_decode((string)$r, true)['hodnota'] ?? null;
    if (is_array($h) && count($h) > 0) $kotly = array_values(array_map('intval', $h));
}

$zmazat = !empty($_GET['zmazat']);
$upd = teraz();
$pdo->beginTransaction();
$del = $pdo->prepare('DELETE FROM zaznamy WHERE palenica_id = ? AND tbl = ? AND id = ?');
$ins = $pdo->prepare('INSERT INTO zaznamy (palenica_id, tbl, id, upd, del, data, zariadenie) VALUES (?,?,?,?,?,?,?)');
$n = 0;
foreach ($TERMINY as $t) {
    $data = [
        'id' => $t['id'], 'upd' => $upd,
        'datum' => $t['datum'], 'cas' => $t['cas'],
        'kotol' => $kotly[$t['k'] % count($kotly)],
        'meno' => $t['meno'], 'ovocie' => $t['ovocie'], 'kvasL' => $t['kvasL'],
        'zdroj' => $t['zdroj'], 'stav' => 'caka',
        // SMS vypnuté: telefónne čísla sú vymyslené.
        'smsPripomienka' => 'vypnuta',
    ];
    if ($t['telefon']) $data['telefon'] = $t['telefon'];
    if ($zmazat) $data['del'] = 1;
    $del->execute([$palenica, 'terminy', $t['id']]);
    $ins->execute([$palenica, 'terminy', $t['id'], $upd, $zmazat ? 1 : 0, json_encode($data, JSON_UNESCAPED_UNICODE), 'skusobne-terminy']);
    $n++;
}
$pdo->commit();
odpoved(['ok' => true, 'akcia' => $zmazat ? 'zmazané' : 'vložené', 'pocet' => $n, 'kotly' => $kotly,
    'od' => $TERMINY[0]['datum'], 'do' => $TERMINY[count($TERMINY) - 1]['datum']]);
