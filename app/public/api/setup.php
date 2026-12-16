<?php
// Prvé nastavenie servera: vytvorí pálenicu a účet majiteľa. Po vytvorení prvého účtu sa zamkne.
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Content-Type: text/html; charset=utf-8');

$sprava = '';
$hotovo = false;
try {
    $pocet = pocetPouzivatelov();
    if ($pocet > 0) {
        $hotovo = true;
    } elseif (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        $firma = trim((string)($_POST['firma'] ?? ''));
        $meno = trim((string)($_POST['meno'] ?? ''));
        $heslo = (string)($_POST['heslo'] ?? '');
        if ($firma === '' || $meno === '' || strlen($heslo) < 6) {
            $sprava = 'Vyplňte názov pálenice, meno a heslo aspoň so 6 znakmi.';
        } else {
            $pdo = pdo();
            $pdo->prepare('INSERT INTO palenice (nazov, vytvorene) VALUES (?, ?)')->execute([$firma, teraz()]);
            $pid = (int)$pdo->lastInsertId();
            $pdo->prepare('INSERT INTO pouzivatelia (palenica_id, meno, heslo, rola, aktivny, vytvorene) VALUES (?,?,?,?,1,?)')
                ->execute([$pid, $meno, password_hash($heslo, PASSWORD_DEFAULT), 'majitel', teraz()]);
            $hotovo = true;
        }
    }
} catch (Throwable $e) {
    $sprava = $e->getMessage();
}
$h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
?><!doctype html>
<html lang="sk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Marlo-Soft: nastavenie servera</title>
<style>
body{font-family:system-ui,sans-serif;background:#f5f2ec;color:#1d1b18;margin:0;padding:40px 16px}
main{max-width:520px;margin:auto;background:#fff;border:1px solid #cfc8ba;border-radius:14px;padding:28px}
h1{margin-top:0;font-size:28px}label{display:block;font-weight:600;margin:16px 0 6px;font-size:18px}
input{width:100%;box-sizing:border-box;font-size:20px;padding:12px;border:2px solid #cfc8ba;border-radius:10px}
button,a.b{display:block;width:100%;margin-top:24px;font-size:20px;font-weight:600;padding:16px;border:0;border-radius:10px;background:#9c4a1c;color:#fff;text-align:center;text-decoration:none}
.err{background:#f6dcd8;color:#9b2c1f;padding:12px;border-radius:8px}.ok{background:#ddebe2;color:#1f5c40;padding:12px;border-radius:8px}
</style></head><body><main>
<h1>Marlo-Soft: server</h1>
<?php if ($sprava): ?><p class="err"><?= $h($sprava) ?></p><?php endif; ?>
<?php if ($hotovo): ?>
  <p class="ok">Server je nastavený. Prihláste sa v aplikácii menom a heslom majiteľa.</p>
  <a class="b" href="../">Otvoriť aplikáciu</a>
<?php else: ?>
  <p>Vytvorte pálenicu a účet majiteľa. Ďalších používateľov pridáte potom v aplikácii v Nastaveniach.</p>
  <form method="post">
    <label>Názov pálenice</label><input name="firma" required value="<?= $h($_POST['firma'] ?? '') ?>">
    <label>Prihlasovacie meno majiteľa</label><input name="meno" required autocomplete="username" value="<?= $h($_POST['meno'] ?? '') ?>">
    <label>Heslo (aspoň 6 znakov)</label><input name="heslo" type="password" required minlength="6" autocomplete="new-password">
    <button type="submit">Vytvoriť</button>
  </form>
<?php endif; ?>
</main></body></html>
