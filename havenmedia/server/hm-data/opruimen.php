<?php
/* Dagelijkse opruimtaak (cronjob). Wist geuploade bestanden na BEWAAR_DAGEN
   en verwijdert bestellingen die na 2 dagen nog niet betaald zijn. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/lib.php';

function map_weg(string $d): void {
    foreach (array_diff(scandir($d) ?: [], ['.', '..']) as $f) { $p = "$d/$f"; is_dir($p) ? map_weg($p) : @unlink($p); }
    @rmdir($d);
}
$nu = time(); $gewist = 0; $weg = 0;
foreach (glob(HM_ORDERS . '/HM-*', GLOB_ONLYDIR) ?: [] as $dir) {
    $o = order_lees(basename($dir));
    if (!$o) { if ($nu - filemtime($dir) > 2 * 86400) { map_weg($dir); $weg++; } continue; }
    $oud = $nu - strtotime($o['gemaakt']);
    if (in_array($o['status'], ['open', 'niet_betaald'], true) && $oud > 2 * 86400) { map_weg($dir); $weg++; continue; }
    if ($oud > (int)cfg('BEWAAR_DAGEN') * 86400 && empty($o['bestanden_gewist'])) {
        if (is_dir("$dir/bestanden")) map_weg("$dir/bestanden");
        $o['bestanden_gewist'] = date('c'); $o['token'] = '';
        order_schrijf($o); $gewist++;
    }
}
echo date('c') . " opruimen: bestanden gewist van $gewist bestelling(en), $weg onbetaalde verwijderd\n";
