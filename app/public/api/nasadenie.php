<?php
// Nasadenie Marlo-Soft z GitHub Actions cez HTTPS.
// GitHub pošle ZIP s novou verziou; súbory sa rozbalia do webrootu.
// Nič sa nemaže, api/config.php a marlo-data sa nikdy neprepíšu.
// Prístup len s tokenom (GitHub secret DEPLOY_TOKEN); tu je iba jeho SHA-256 odtlačok.

const TOKEN_SHA256 = '759fb55dc76a14a9ea66ec271356ff85fc262c235949518e39e4967a866ece75';
const CHRANENE = ['api/config.php', 'api/config.local.php'];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function koniec(int $kod, array $data): void {
    http_response_code($kod);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ($_SERVER['HTTP_X_DEPLOY_TOKEN'] ?? '');
$token = preg_replace('/^Bearer\s+/i', '', trim($auth));
if ($token === '' || !hash_equals(TOKEN_SHA256, hash('sha256', $token))) {
    usleep(500000);
    koniec(403, ['ok' => false, 'chyba' => 'Neplatný token']);
}

$web = realpath(dirname(__DIR__));
if ($web === false) koniec(500, ['ok' => false, 'chyba' => 'Webroot sa nenašiel']);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    koniec(200, [
        'ok' => true,
        'php' => PHP_VERSION,
        'zip' => class_exists('ZipArchive'),
        'upload_max_filesize' => ini_get('upload_max_filesize'),
        'post_max_size' => ini_get('post_max_size'),
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') koniec(405, ['ok' => false, 'chyba' => 'Len POST']);
if (!class_exists('ZipArchive')) koniec(500, ['ok' => false, 'chyba' => 'Chýba ZipArchive']);
$f = $_FILES['balik'] ?? null;
if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) {
    koniec(400, ['ok' => false, 'chyba' => 'Balík neprišiel', 'kod' => $f['error'] ?? null]);
}

$zip = new ZipArchive();
if ($zip->open($f['tmp_name']) !== true) koniec(400, ['ok' => false, 'chyba' => 'Neplatný ZIP']);

$zapisane = 0;
$preskocene = [];
for ($i = 0; $i < $zip->numFiles; $i++) {
    $meno = str_replace('\\', '/', (string)$zip->getNameIndex($i));
    if ($meno === '' || str_ends_with($meno, '/')) continue;
    $casti = explode('/', ltrim($meno, '/'));
    if (in_array('..', $casti, true) || in_array('.', $casti, true) || $casti[0] === 'marlo-data') {
        $preskocene[] = $meno;
        continue;
    }
    $rel = implode('/', $casti);
    if (in_array($rel, CHRANENE, true)) { $preskocene[] = $rel; continue; }

    $ciel = $web . '/' . $rel;
    $dir = dirname($ciel);
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        koniec(500, ['ok' => false, 'chyba' => 'Nedá sa vytvoriť priečinok', 'subor' => $rel]);
    }
    $obsah = $zip->getFromIndex($i);
    if ($obsah === false) koniec(500, ['ok' => false, 'chyba' => 'Chyba pri čítaní', 'subor' => $rel]);
    $tmp = $ciel . '.nasadenie-' . bin2hex(random_bytes(4));
    if (file_put_contents($tmp, $obsah) === false || !rename($tmp, $ciel)) {
        @unlink($tmp);
        koniec(500, ['ok' => false, 'chyba' => 'Chyba pri zápise', 'subor' => $rel]);
    }
    $zapisane++;
}
$zip->close();
if (function_exists('opcache_reset')) @opcache_reset();
koniec(200, ['ok' => true, 'zapisane' => $zapisane, 'preskocene' => $preskocene]);
