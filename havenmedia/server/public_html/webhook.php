<?php
/* Mollie meldt hier dat de status van een betaling is veranderd. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';
require_once __DIR__ . '/meet.php';   /* zodat een bevestigde betaling in de eigen teller komt */

$mollie_id = (string)($_POST['id'] ?? '');
if (!preg_match('/^tr_[A-Za-z0-9]+$/', $mollie_id)) { http_response_code(200); exit; }

/* De status halen we zelf bij Mollie op, we vertrouwen niet op wat er binnenkomt. */
$p = mollie('GET', '/payments/' . rawurlencode($mollie_id));
if (!empty($p['_fout'])) { http_response_code($p['_code'] === 404 ? 200 : 500); exit; }   /* Mollie probeert het dan later opnieuw */
$id = (string)($p['metadata']['order'] ?? '');
$o = order_lees($id);
if ($o && ($o['mollie_id'] ?? '') === $mollie_id) order_afronden($id);
http_response_code(200);
