<?php
/* Eén bron voor prijzen en acties. De pagina haalt hier op wat er geldt, zodat de prijs op de site altijd
   gelijk is aan wat de klant bij het betalen ziet. Een actie verdwijnt vanzelf na de einddatum. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';

$pakketten = [];
foreach ((array)cfg('PAKKETTEN') as $sleutel => $p) {
    $pakketten[$sleutel] = ['naam' => (string)$p['naam'], 'prijs' => (float)$p['prijs'], 'nu' => videoprijs((string)$sleutel)];
}
$a = actie();
$uit = [
    'pakketten' => $pakketten,
    'extra_formaat' => (float)cfg('EXTRA_FORMAAT'),
    'btw' => (float)cfg('BTW'),
    'vanaf' => min(array_map(fn($p) => $p['nu'], $pakketten)),
    'actie' => $a ? ['naam' => (string)($a['naam'] ?? 'Actie'), 'pakket' => (string)$a['pakket'], 'prijs' => (float)$a['prijs'],
                     'van' => (float)(cfg('PAKKETTEN')[$a['pakket']]['prijs'] ?? 0), 'tot' => (string)$a['tot']] : null,
    /* nummer van de Meta Pixel; leeg zolang er geen is ingesteld. De pagina vraagt dan ook geen toestemming. */
    'pixel' => preg_match('/^\d{5,20}$/', (string)cfg('META_PIXEL_ID')) ? (string)cfg('META_PIXEL_ID') : '',
];
$json = json_encode($uit, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG);
header('Cache-Control: public, max-age=300');
header('X-Robots-Tag: noindex');
header('X-Content-Type-Options: nosniff');
if (isset($_GET['js'])) {
    /* voor de kop van de pagina: de prijzen staan er dan al bij het eerste beeld */
    header('Content-Type: application/javascript; charset=utf-8');
    echo 'window.HM_PRIJZEN=' . $json . ';';
} else {
    header('Content-Type: application/json; charset=utf-8');
    echo $json;
}
