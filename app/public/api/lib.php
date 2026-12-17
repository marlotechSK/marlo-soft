<?php
declare(strict_types=1);

const MARLO_API_VERZIA = '1.0.0';

function cfg(): array {
    static $c = null;
    if ($c === null) {
        $c = require __DIR__ . '/config.php';
        $lokal = __DIR__ . '/config.local.php';
        if (is_file($lokal)) $c = array_merge($c, require $lokal);
    }
    return $c;
}

function pdo(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = cfg();
    if ($c['driver'] === 'mysql') {
        $pdo = new PDO($c['mysql_dsn'], $c['mysql_user'], $c['mysql_pass'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    } else {
        if (!extension_loaded('pdo_sqlite')) {
            throw new RuntimeException('V PHP chýba rozšírenie pdo_sqlite. Zapnite ho v php.ini alebo prepnite config.php na mysql.');
        }
        $dir = dirname($c['sqlite_path']);
        if (!is_dir($dir) && !mkdir($dir, 0770, true)) {
            throw new RuntimeException('Nedá sa vytvoriť priečinok pre databázu: ' . $dir);
        }
        $pdo = new PDO('sqlite:' . $c['sqlite_path'], null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        $pdo->exec('PRAGMA journal_mode = WAL');
        $pdo->exec('PRAGMA foreign_keys = ON');
    }
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    schema($pdo);
    return $pdo;
}

function schema(PDO $pdo): void {
    $mysql = cfg()['driver'] === 'mysql';
    $auto = $mysql ? 'BIGINT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $text = $mysql ? 'LONGTEXT' : 'TEXT';
    $key = $mysql ? 'VARCHAR(191)' : 'TEXT';
    $pdo->exec("CREATE TABLE IF NOT EXISTS palenice (
        id $auto, nazov $key NOT NULL, vytvorene $key NOT NULL)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS pouzivatelia (
        id $auto, palenica_id BIGINT NOT NULL, meno $key NOT NULL, heslo $key NOT NULL,
        rola $key NOT NULL, aktivny INT NOT NULL DEFAULT 1, vytvorene $key NOT NULL)");
    $pdo->exec("CREATE TABLE IF NOT EXISTS tokeny (
        token $key PRIMARY KEY, pouzivatel_id BIGINT NOT NULL, zariadenie $key NOT NULL,
        vytvorene $key NOT NULL, plati_do $key NOT NULL, naposledy $key)");
    // Všetky synchronizované údaje ako dokumenty. seq je poradové číslo zmeny na serveri.
    $pdo->exec("CREATE TABLE IF NOT EXISTS zaznamy (
        seq $auto, palenica_id BIGINT NOT NULL, tbl $key NOT NULL, id $key NOT NULL,
        upd $key NOT NULL, del INT NOT NULL DEFAULT 0, data $text NOT NULL, zariadenie $key)");
    try {
        $pdo->exec('CREATE UNIQUE INDEX ux_zaznamy ON zaznamy (palenica_id, tbl, id)');
    } catch (Throwable $e) { /* už existuje */ }
    try {
        $pdo->exec('CREATE UNIQUE INDEX ux_pouz ON pouzivatelia (meno)');
    } catch (Throwable $e) { }
}

function teraz(): string { return gmdate('Y-m-d\TH:i:s\Z'); }

function odpoved($data, int $kod = 200): void {
    http_response_code($kod);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function chyba(string $sprava, int $kod = 400): void { odpoved(['chyba' => $sprava], $kod); }

function vstup(): array {
    $raw = file_get_contents('php://input') ?: '';
    $d = json_decode($raw, true);
    return is_array($d) ? $d : [];
}

function overToken(): array {
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!$h && function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) if (strtolower($k) === 'authorization') $h = $v;
    }
    if (!preg_match('/Bearer\s+([A-Za-z0-9]+)/', $h, $m)) {
        chyba('Chýba prihlásenie.', 401);
    }
    $st = pdo()->prepare('SELECT t.token, t.zariadenie, t.plati_do, p.id AS pid, p.meno, p.rola, p.palenica_id, p.aktivny
        FROM tokeny t JOIN pouzivatelia p ON p.id = t.pouzivatel_id WHERE t.token = ?');
    $st->execute([hash('sha256', $m[1])]);
    $r = $st->fetch();
    if (!$r || !$r['aktivny'] || $r['plati_do'] < teraz()) chyba('Prihlásenie vypršalo. Prihláste sa znova.', 401);
    pdo()->prepare('UPDATE tokeny SET naposledy = ? WHERE token = ?')->execute([teraz(), $r['token']]);
    return $r;
}

/** Verejný kód pálenice pre odkaz na online rezerváciu (nedá sa ľahko uhádnuť z poradového čísla). */
function kodPalenice(int $id): string {
    $st = pdo()->prepare('SELECT id, vytvorene FROM palenice WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch();
    if (!$r) return '';
    return substr(hash('sha256', 'marlo|' . $r['id'] . '|' . $r['vytvorene']), 0, 10);
}

function paleniciaPodlaKodu(string $kod): ?int {
    if (!preg_match('/^[a-f0-9]{10}$/', $kod)) return null;
    foreach (pdo()->query('SELECT id FROM palenice') as $r) {
        if (hash_equals(kodPalenice((int)$r['id']), $kod)) return (int)$r['id'];
    }
    return null;
}

function pocetPouzivatelov(): int {
    return (int)pdo()->query('SELECT COUNT(*) FROM pouzivatelia')->fetchColumn();
}
