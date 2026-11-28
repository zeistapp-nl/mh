<?php
/* Controleert een kortingscode voor het formulier. Geeft alleen type en waarde terug. */
declare(strict_types=1);
/* rem tegen het raden van codes: hooguit 15 pogingen per 10 minuten per verbinding */
require_once __DIR__ . '/hm-rem.php';
hm_rem('korting', 15, 600);
require dirname(__DIR__) . '/hm-data/lib.php';
$k = korting_zoek((string)($_GET['code'] ?? ''));
if (!$k['ok']) json_uit(200, ['ok' => false, 'fout' => $k['fout']]);
json_uit(200, ['ok' => true, 'code' => $k['code'], 'type' => $k['type'], 'waarde' => $k['waarde'], 'label' => $k['label']]);
