<?php
// Marlo-Soft API: stav, prihlásenie, synchronizácia, používatelia.
declare(strict_types=1);
require __DIR__ . '/lib.php';

header('X-Content-Type-Options: nosniff');
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') { http_response_code(204); exit; }

$akcia = $_GET['a'] ?? 'stav';

try {
    switch ($akcia) {
        case 'stav':
            odpoved(['ok' => true, 'verzia' => MARLO_API_VERZIA, 'nastavene' => pocetPouzivatelov() > 0, 'cas' => teraz()]);

        case 'login':
            $v = vstup();
            $meno = trim((string)($v['pouzivatel'] ?? ''));
            $heslo = (string)($v['heslo'] ?? '');
            $zar = substr(preg_replace('/[^A-Za-z0-9\-]/', '', (string)($v['zariadenie'] ?? 'nezname')), 0, 40);
            $st = pdo()->prepare('SELECT p.*, f.nazov AS firma, f.id AS fid FROM pouzivatelia p JOIN palenice f ON f.id = p.palenica_id WHERE p.meno = ?');
            $st->execute([$meno]);
            $u = $st->fetch();
            if (!$u || !$u['aktivny'] || !password_verify($heslo, $u['heslo'])) {
                usleep(400000);
                chyba('Nesprávne meno alebo heslo.', 401);
            }
            $token = bin2hex(random_bytes(32));
            $dni = (int)cfg()['token_days'];
            pdo()->prepare('INSERT INTO tokeny (token, pouzivatel_id, zariadenie, vytvorene, plati_do, naposledy) VALUES (?,?,?,?,?,?)')
                ->execute([hash('sha256', $token), $u['id'], $zar, teraz(), gmdate('Y-m-d\TH:i:s\Z', time() + $dni * 86400), teraz()]);
            odpoved(['token' => $token, 'meno' => $u['meno'], 'rola' => $u['rola'], 'firma' => $u['firma'], 'kod' => kodPalenice((int)$u['fid'])]);

        case 'odhlasit':
            $u = overToken();
            pdo()->prepare('DELETE FROM tokeny WHERE token = ?')->execute([$u['token']]);
            odpoved(['ok' => true]);

        case 'sync':
            $u = overToken();
            $v = vstup();
            $kurzor = (int)($v['kurzor'] ?? 0);
            $zmeny = is_array($v['zmeny'] ?? null) ? $v['zmeny'] : [];
            $povolene = ['domacnosti', 'pestovatelia', 'palenia', 'terminy', 'hlasenia', 'nastavenia', 'historia', 'zakazky', 'platby'];
            $lenMajitel = ['nastavenia'];
            $odmietnute = [];
            $pdo = pdo();
            $pdo->beginTransaction();
            $sel = $pdo->prepare('SELECT seq, upd FROM zaznamy WHERE palenica_id = ? AND tbl = ? AND id = ?');
            $ins = $pdo->prepare('INSERT INTO zaznamy (palenica_id, tbl, id, upd, del, data, zariadenie) VALUES (?,?,?,?,?,?,?)');
            $del = $pdo->prepare('DELETE FROM zaznamy WHERE seq = ?');
            foreach ($zmeny as $z) {
                $tbl = (string)($z['tbl'] ?? '');
                $id = (string)($z['id'] ?? '');
                $data = $z['data'] ?? null;
                if (!in_array($tbl, $povolene, true) || $id === '' || !is_array($data) || strlen($id) > 120) {
                    $odmietnute[] = ['tbl' => $tbl, 'id' => $id, 'dovod' => 'neplatný záznam'];
                    continue;
                }
                if (in_array($tbl, $lenMajitel, true) && $u['rola'] !== 'majitel') {
                    $odmietnute[] = ['tbl' => $tbl, 'id' => $id, 'dovod' => 'nastavenia mení iba majiteľ'];
                    continue;
                }
                if ($u['rola'] === 'colnik') {
                    $odmietnute[] = ['tbl' => $tbl, 'id' => $id, 'dovod' => 'colník má prístup iba na čítanie'];
                    continue;
                }
                $upd = (string)($data['upd'] ?? teraz());
                $sel->execute([$u['palenica_id'], $tbl, $id]);
                $old = $sel->fetch();
                if ($old && $old['upd'] > $upd) {
                    // Na serveri je novšia verzia: zariadenie ju dostane pri sťahovaní.
                    $odmietnute[] = ['tbl' => $tbl, 'id' => $id, 'dovod' => 'na serveri je novšia zmena'];
                    continue;
                }
                if ($old) $del->execute([$old['seq']]);
                $ins->execute([$u['palenica_id'], $tbl, $id, $upd, !empty($data['del']) ? 1 : 0,
                    json_encode($data, JSON_UNESCAPED_UNICODE), $u['zariadenie']]);
            }
            $pdo->commit();
            $st = $pdo->prepare('SELECT seq, tbl, id, data FROM zaznamy WHERE palenica_id = ? AND seq > ? ORDER BY seq LIMIT 2000');
            $st->execute([$u['palenica_id'], $kurzor]);
            $out = [];
            $novyKurzor = $kurzor;
            foreach ($st as $r) {
                $out[] = ['tbl' => $r['tbl'], 'id' => $r['id'], 'data' => json_decode($r['data'], true)];
                $novyKurzor = max($novyKurzor, (int)$r['seq']);
            }
            odpoved(['kurzor' => $novyKurzor, 'zmeny' => $out, 'odmietnute' => $odmietnute, 'dalsie' => count($out) === 2000,
                'rola' => $u['rola'], 'kod' => kodPalenice((int)$u['palenica_id']), 'cas' => teraz()]);

        case 'pouzivatelia':
            $u = overToken();
            if ($u['rola'] !== 'majitel') chyba('Používateľov spravuje iba majiteľ.', 403);
            if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
                $v = vstup();
                $meno = trim((string)($v['meno'] ?? ''));
                $rola = (string)($v['rola'] ?? 'obsluha');
                if (!in_array($rola, ['majitel', 'obsluha', 'uctovnicka', 'colnik'], true)) chyba('Neplatná rola.');
                if (isset($v['id'])) {
                    $id = (int)$v['id'];
                    if (!empty($v['heslo'])) {
                        if (strlen((string)$v['heslo']) < 6) chyba('Heslo musí mať aspoň 6 znakov.');
                        pdo()->prepare('UPDATE pouzivatelia SET heslo = ? WHERE id = ? AND palenica_id = ?')
                            ->execute([password_hash((string)$v['heslo'], PASSWORD_DEFAULT), $id, $u['palenica_id']]);
                    }
                    if (isset($v['aktivny'])) {
                        if ($id === (int)$u['pid'] && !$v['aktivny']) chyba('Seba nemôžete vypnúť.');
                        pdo()->prepare('UPDATE pouzivatelia SET aktivny = ? WHERE id = ? AND palenica_id = ?')
                            ->execute([$v['aktivny'] ? 1 : 0, $id, $u['palenica_id']]);
                        if (!$v['aktivny']) pdo()->prepare('DELETE FROM tokeny WHERE pouzivatel_id = ?')->execute([$id]);
                    }
                } else {
                    if ($meno === '' || strlen((string)($v['heslo'] ?? '')) < 6) chyba('Zadajte meno a heslo aspoň so 6 znakmi.');
                    try {
                        pdo()->prepare('INSERT INTO pouzivatelia (palenica_id, meno, heslo, rola, aktivny, vytvorene) VALUES (?,?,?,?,1,?)')
                            ->execute([$u['palenica_id'], $meno, password_hash((string)$v['heslo'], PASSWORD_DEFAULT), $rola, teraz()]);
                    } catch (PDOException $e) {
                        chyba('Používateľ s týmto menom už existuje.');
                    }
                }
            }
            $st = pdo()->prepare('SELECT id, meno, rola, aktivny, vytvorene FROM pouzivatelia WHERE palenica_id = ? ORDER BY id');
            $st->execute([$u['palenica_id']]);
            $zoz = $st->fetchAll();
            $z = pdo()->prepare('SELECT zariadenie, naposledy, pouzivatel_id FROM tokeny t JOIN pouzivatelia p ON p.id = t.pouzivatel_id WHERE p.palenica_id = ? ORDER BY naposledy DESC');
            $z->execute([$u['palenica_id']]);
            odpoved(['pouzivatelia' => $zoz, 'zariadenia' => $z->fetchAll()]);

        default:
            chyba('Neznáma akcia.', 404);
    }
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    odpoved(['chyba' => 'Chyba servera: ' . $e->getMessage()], 500);
}
