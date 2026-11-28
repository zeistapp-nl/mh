<?php
/* Beveiligde downloadlink uit de bestelmail. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';

$o = order_lees((string)($_GET['o'] ?? ''));
$t = (string)($_GET['t'] ?? ''); $i = (int)($_GET['f'] ?? -1);
if (!$o || $o['token'] === '' || !hash_equals($o['token'], $t) || !isset($o['bestanden'][$i])) { http_response_code(404); exit('Niet gevonden of al gewist.'); }
$b = $o['bestanden'][$i];
$pad = order_dir($o['id']) . '/bestanden/' . basename($b['opslag']);
if (!is_file($pad)) { http_response_code(404); exit('Niet gevonden of al gewist.'); }
header('Content-Type: application/octet-stream');
header('Content-Length: ' . filesize($pad));
header('Content-Disposition: attachment; filename="' . $o['id'] . '_' . $b['opslag'] . '"');
header('X-Robots-Tag: noindex');
header('Cache-Control: private, no-store');
while (ob_get_level()) ob_end_clean();
readfile($pad);
