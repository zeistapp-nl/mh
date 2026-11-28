<?php
/* Opnieuw betalen voor een bestelling waarvan de betaling niet is gelukt of is afgebroken.
   De klant hoeft niets opnieuw in te vullen: de bestelling staat er nog. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';
require_once __DIR__ . '/meet.php';
require_once __DIR__ . '/hm-rem.php';
hm_rem('opnieuw', 10, 600);

$id = (string)($_GET['o'] ?? ''); $t = (string)($_GET['t'] ?? '');
$terug = '/bedankt.php?o=' . rawurlencode($id) . '&t=' . rawurlencode($t);
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

$o = order_lees($id);
if (!$o || $o['token'] === '' || !hash_equals($o['token'], $t)) { header('Location: ' . $terug, true, 303); exit; }

/* eerst de laatste stand bij Mollie ophalen: misschien is er intussen toch betaald */
$o = order_afronden($id) ?: $o;
if (!in_array($o['status'], ['niet_betaald', 'open'], true)) { header('Location: ' . $terug, true, 303); exit; }

$slot = fopen(order_dir($id) . '/.slot', 'c');
if ($slot) flock($slot, LOCK_EX);
$o = order_lees($id);
$naar = mollie_start($o);
if ($naar !== '') {
    $o['status'] = 'open';
    $o['mollie_status'] = 'open';
    $o['pogingen'] = (int)($o['pogingen'] ?? 1) + 1;
    order_schrijf($o);
}
if ($slot) { flock($slot, LOCK_UN); fclose($slot); }

header('Location: ' . ($naar !== '' ? $naar : $terug . '&storing=1'), true, 303);
