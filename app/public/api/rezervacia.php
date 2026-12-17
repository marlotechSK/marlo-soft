<?php
// Online rezervácia termínu pálenia pre pestovateľov (verejná, bez prihlásenia).
// ?a=info&p=KOD  -> údaje pálenice, kotly a obsadené časy
// ?a=nova (POST) -> nový termín, ktorý sa zariadeniam pálenice stiahne pri synchronizácii (štítok "Z webu")
declare(strict_types=1);
require __DIR__ . '/lib.php';

header('X-Content-Type-Options: nosniff');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }

const PREDVOLENE_NAST = [
    'firma' => ['prevadzka' => '', 'adresa' => '', 'telefon' => ''],
    'kotly' => [1, 2],
    'kotlyDetail' => [],
    'ovocie' => ['Slivky', 'Hrušky', 'Jablká', 'Marhule', 'Čerešne', 'Broskyne', 'Zmes'],
    'terminy' => ['od' => '07:00', 'do' => '19:00', 'dlzkaMin' => 150],
    'rezervacia' => ['zapnuta' => false, 'dniDopredu' => 30, 'zatvoreneDni' => [0], 'text' => ''],
];

function nastavenia(int $pid): array {
    $n = PREDVOLENE_NAST;
    $st = pdo()->prepare("SELECT id, data FROM zaznamy WHERE palenica_id = ? AND tbl = 'nastavenia' AND del = 0");
    $st->execute([$pid]);
    foreach ($st as $r) {
        $d = json_decode($r['data'], true);
        if (is_array($d) && array_key_exists('hodnota', $d)) $n[$r['id']] = $d['hodnota'];
    }
    $n['rezervacia'] = array_merge(PREDVOLENE_NAST['rezervacia'], is_array($n['rezervacia']) ? $n['rezervacia'] : []);
    return $n;
}

function minuty(string $hhmm): int {
    [$h, $m] = array_map('intval', explode(':', $hhmm . ':0'));
    return $h * 60 + $m;
}

/** Časy začiatku pálenia v jeden deň (od otvorenia, kým sa pálenie stihne do zatvorenia). */
function casy(array $n): array {
    $od = minuty((string)($n['terminy']['od'] ?? '07:00'));
    $do = minuty((string)($n['terminy']['do'] ?? '19:00'));
    $dl = max(30, (int)($n['terminy']['dlzkaMin'] ?? 150));
    $out = [];
    for ($t = $od; $t + $dl <= $do; $t += $dl) $out[] = sprintf('%02d:%02d', intdiv($t, 60), $t % 60);
    if (!$out) $out[] = sprintf('%02d:%02d', intdiv($od, 60), $od % 60);
    return $out;
}

function kotly(array $n): array {
    $det = [];
    foreach ((array)$n['kotlyDetail'] as $k) if (isset($k['cislo'])) $det[(int)$k['cislo']] = $k;
    $out = [];
    foreach ((array)$n['kotly'] as $c) {
        $c = (int)$c;
        $out[] = ['cislo' => $c, 'nazov' => (string)($det[$c]['nazov'] ?? ('Kotol ' . $c)), 'objemL' => $det[$c]['objemL'] ?? null];
    }
    return $out;
}

/** Obsadené termíny od dnes ďalej. */
function obsadene(int $pid, string $od, string $do): array {
    $st = pdo()->prepare("SELECT data FROM zaznamy WHERE palenica_id = ? AND tbl = 'terminy' AND del = 0");
    $st->execute([$pid]);
    $out = [];
    foreach ($st as $r) {
        $d = json_decode($r['data'], true);
        if (!is_array($d) || !empty($d['del']) || ($d['stav'] ?? '') === 'zrusene') continue;
        $dat = (string)($d['datum'] ?? '');
        if ($dat < $od || $dat > $do) continue;
        $out[] = ['datum' => $dat, 'cas' => (string)($d['cas'] ?? ''), 'kotol' => (int)($d['kotol'] ?? 0)];
    }
    return $out;
}

function jeVolne(array $obs, string $datum, string $cas, int $kotol, int $dlzka): bool {
    $t = minuty($cas);
    foreach ($obs as $o) {
        if ($o['datum'] === $datum && $o['kotol'] === $kotol && abs(minuty($o['cas']) - $t) < $dlzka) return false;
    }
    return true;
}

function dnesLokalne(): string {
    $tz = new DateTimeZone('Europe/Bratislava');
    return (new DateTime('now', $tz))->format('Y-m-d');
}

try {
    $akcia = $_GET['a'] ?? 'info';
    $v = $akcia === 'nova' ? vstup() : [];
    $pid = paleniciaPodlaKodu((string)($_GET['p'] ?? ($v['p'] ?? '')));
    if (!$pid) chyba('Pálenica sa nenašla. Skontrolujte odkaz.', 404);
    $n = nastavenia($pid);
    $rez = $n['rezervacia'];
    if (empty($rez['zapnuta'])) chyba('Online rezervácia je v tejto pálenici vypnutá. Zavolajte, prosím.' . (!empty($n['firma']['telefon']) ? ' Telefón: ' . $n['firma']['telefon'] : ''), 403);
    $dnes = dnesLokalne();
    $dni = max(1, min(120, (int)$rez['dniDopredu']));
    $koniec = (new DateTime($dnes))->modify("+$dni days")->format('Y-m-d');
    $dlzka = max(30, (int)($n['terminy']['dlzkaMin'] ?? 150));

    if ($akcia === 'info') {
        $nazov = (string)($n['firma']['prevadzka'] ?? '') ?: (string)($n['firma']['nazov'] ?? '');
        if ($nazov === '') {
            $st = pdo()->prepare('SELECT nazov FROM palenice WHERE id = ?');
            $st->execute([$pid]);
            $nazov = (string)$st->fetchColumn();
        }
        odpoved([
            'palenica' => [
                'nazov' => $nazov,
                'adresa' => (string)($n['firma']['adresa'] ?? ''),
                'telefon' => (string)($n['firma']['telefon'] ?? ''),
            ],
            'text' => (string)$rez['text'],
            'kotly' => kotly($n),
            'ovocie' => array_values((array)$n['ovocie']),
            'casy' => casy($n),
            'dlzkaMin' => $dlzka,
            'zatvoreneDni' => array_map('intval', (array)$rez['zatvoreneDni']),
            'od' => $dnes,
            'do' => $koniec,
            'teraz' => (new DateTime('now', new DateTimeZone('Europe/Bratislava')))->format('H:i'),
            'obsadene' => obsadene($pid, $dnes, $koniec),
        ]);
    }

    if ($akcia !== 'nova' || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') chyba('Neznáma akcia.', 404);

    // Ochrana pred robotmi: skryté pole musí ostať prázdne, najviac 5 rezervácií za hodinu z jednej adresy.
    if (!empty($v['web'])) chyba('Rezerváciu sa nepodarilo uložiť.');
    $pdo = pdo();
    $pdo->exec('CREATE TABLE IF NOT EXISTS rezervacie_log (ip TEXT NOT NULL, cas TEXT NOT NULL)');
    $ip = hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? ''));
    $hodinu = gmdate('Y-m-d\TH:i:s\Z', time() - 3600);
    $pdo->prepare('DELETE FROM rezervacie_log WHERE cas < ?')->execute([gmdate('Y-m-d\TH:i:s\Z', time() - 86400)]);
    $st = $pdo->prepare('SELECT COUNT(*) FROM rezervacie_log WHERE ip = ? AND cas > ?');
    $st->execute([$ip, $hodinu]);
    if ((int)$st->fetchColumn() >= 5) chyba('Príliš veľa rezervácií naraz. Skúste to neskôr alebo zavolajte.', 429);

    $datum = (string)($v['datum'] ?? '');
    $cas = (string)($v['cas'] ?? '');
    $kotol = (int)($v['kotol'] ?? 0);
    $meno = trim(preg_replace('/\s+/u', ' ', (string)($v['meno'] ?? '')));
    $telefon = trim(preg_replace('/[^0-9+ ]/', '', (string)($v['telefon'] ?? '')));
    $obec = trim(mb_substr((string)($v['obec'] ?? ''), 0, 80));
    $ovocie = trim(mb_substr((string)($v['ovocie'] ?? ''), 0, 40));
    $kvasL = (float)($v['kvasL'] ?? 0);
    $poznamka = trim(mb_substr((string)($v['poznamka'] ?? ''), 0, 300));

    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $datum) || $datum < $dnes || $datum > $koniec) chyba('Vyberte deň v ponuke.');
    if (in_array((int)(new DateTime($datum))->format('w'), array_map('intval', (array)$rez['zatvoreneDni']), true)) chyba('V tento deň je zatvorené.');
    if (!in_array($cas, casy($n), true)) chyba('Vyberte čas v ponuke.');
    if ($datum === $dnes && $cas <= (new DateTime('now', new DateTimeZone('Europe/Bratislava')))->format('H:i')) chyba('Tento čas už dnes prešiel.');
    if (!in_array($kotol, array_column(kotly($n), 'cislo'), true)) chyba('Vyberte kotol.');
    if (mb_strlen($meno) < 3 || mb_strlen($meno) > 80) chyba('Napíšte meno a priezvisko.');
    if (strlen(preg_replace('/\D/', '', $telefon)) < 9) chyba('Napíšte telefónne číslo, aby vás pálenica mohla kontaktovať.');
    if ($kvasL < 0 || $kvasL > 5000) chyba('Skontrolujte litre kvasu.');

    $pdo->beginTransaction();
    if (!jeVolne(obsadene($pid, $dnes, $koniec), $datum, $cas, $kotol, $dlzka)) {
        $pdo->rollBack();
        chyba('Tento čas si medzitým niekto rezervoval. Vyberte, prosím, iný.', 409);
    }
    // Priezvisko dopredu, ako sa termíny zobrazujú v pálenici.
    $casti = explode(' ', $meno);
    $zobraz = count($casti) > 1 ? array_pop($casti) . ' ' . implode(' ', $casti) : $meno;
    $id = 'web-' . bin2hex(random_bytes(8));
    $data = [
        'id' => $id,
        'upd' => gmdate('Y-m-d\TH:i:s.000\Z'),
        'datum' => $datum,
        'cas' => $cas,
        'kotol' => $kotol,
        'meno' => $zobraz,
        'telefon' => $telefon,
        'ovocie' => $ovocie ?: null,
        'kvasL' => $kvasL > 0 ? $kvasL : null,
        'obec' => $obec ?: null,
        'poznamka' => $poznamka ?: null,
        'zdroj' => 'web',
        'stav' => 'caka',
        'smsPripomienka' => 'naplanovana',
    ];
    $data = array_filter($data, fn($x) => $x !== null);
    $pdo->prepare('INSERT INTO zaznamy (palenica_id, tbl, id, upd, del, data, zariadenie) VALUES (?,?,?,?,0,?,?)')
        ->execute([$pid, 'terminy', $id, $data['upd'], json_encode($data, JSON_UNESCAPED_UNICODE), 'web']);
    $pdo->prepare('INSERT INTO rezervacie_log (ip, cas) VALUES (?, ?)')->execute([$ip, teraz()]);
    $pdo->commit();
    odpoved(['ok' => true, 'datum' => $datum, 'cas' => $cas, 'kotol' => $kotol]);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    odpoved(['chyba' => 'Chyba servera. Skúste to neskôr alebo zavolajte.'], 500);
}
