<?php
/* Pagina waar de klant na het betalen bij Mollie op terugkomt. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';

$id = (string)($_GET['o'] ?? ''); $t = (string)($_GET['t'] ?? '');
$o = order_lees($id);
if ($o && $o['token'] !== '' && hash_equals($o['token'], $t)) { $o = order_afronden($id) ?: $o; } else { $o = null; }
$status = $o['status'] ?? 'onbekend';
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');
$e = fn(string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
if ($status === 'betaald') {
    $kop = 'Bedankt, je bestelling is binnen.';
    $tekst = 'Je betaling van ' . euro($o['incl']) . ' is ontvangen. Je krijgt een bevestiging op ' . $e($o['email']) . ' en je video volgt binnen 2 tot 3 werkdagen. Geen bevestiging gezien? Kijk dan even in je spammap.';
} elseif ($status === 'open') {
    $kop = 'Je betaling wordt nog verwerkt.';
    $tekst = 'Dat duurt meestal maar even. Zodra de betaling binnen is krijg je een bevestiging per e-mail. Je kunt deze pagina over een minuut verversen.';
} elseif ($status === 'niet_betaald') {
    $kop = 'De betaling is niet gelukt.';
    $tekst = 'Er is niets afgeschreven. Je kunt de bestelling opnieuw plaatsen via het formulier.';
} else {
    $kop = 'Bestelling niet gevonden.';
    $tekst = 'Deze link klopt niet of is verlopen. Mail naar ' . $e((string)cfg('MAIL_NAAR')) . ' als je hulp nodig hebt.';
}
?><!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title><?= $e($kop) ?> | Haven Media</title>
<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png?v=2">
<link rel="icon" type="image/png" sizes="192x192" href="favicon.png?v=2">
<style>
@font-face{font-family:"Newsreader";src:url(fonts/newsreader.woff2) format("woff2");font-weight:200 800;font-display:swap}
@font-face{font-family:"Hanken Grotesk";src:url(fonts/hanken-grotesk.woff2) format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box;margin:0}
body{min-height:100vh;display:grid;place-items:center;padding:24px;background:#fff linear-gradient(104deg,#fff 0 56%,#E9C96B 56% 100%);color:#44536B;font:17.5px/1.62 "Hanken Grotesk",system-ui,sans-serif;font-optical-sizing:auto;-webkit-font-smoothing:antialiased}
main{background:#fff;border:1.5px solid #0B2545;padding:44px 40px 40px;max-width:560px;width:100%}
img{height:36px;width:auto;margin-bottom:30px}
h1{font:560 clamp(30px,6vw,38px)/1.1 "Newsreader",Georgia,serif;letter-spacing:-.02em;color:#0B2545;margin-bottom:16px;text-wrap:balance}
p{margin-bottom:12px;overflow-wrap:anywhere}
.nr{font-size:15px;font-weight:600;color:#0B2545;margin-top:22px;padding-top:14px;border-top:1px solid rgba(11,37,69,.2)}
a.btn{display:inline-block;margin-top:14px;background:#E9C96B;color:#0B2545;border:1.5px solid #0B2545;text-decoration:none;font:600 16.5px/1.2 "Hanken Grotesk",system-ui,sans-serif;padding:15px 26px}
a.btn:hover{background:#0B2545;color:#E9C96B}
a.btn:focus-visible{outline:3px solid #0B2545;outline-offset:3px}
@media (max-width:520px){body{padding:16px}main{padding:30px 22px 28px}}
</style></head><body><main>
<img src="media/logo.png?v=2" alt="Haven Media" width="242" height="36">
<h1><?= $e($kop) ?></h1>
<p><?= $tekst ?></p>
<?php if ($o): ?><p class="nr">Bestelnummer <?= $e($o['id']) ?></p><?php endif; ?>
<a class="btn" href="/<?= $status === 'niet_betaald' ? '#contact' : '' ?>"><?= $status === 'niet_betaald' ? 'Terug naar het formulier' : 'Terug naar de site' ?></a>
</main></body></html>
