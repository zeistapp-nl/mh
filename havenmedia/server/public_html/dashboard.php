<?php
/* Overzicht voor Haven Media: bezoek, de stappen in het bestellen, aankopen en omzet, per periode,
   per advertentie en per kop. Alleen tellingen: er staan geen namen, adressen of bestelnummers op.

   Openen: dashboard.php?sleutel=...   De sleutel zet je zelf in hm-data/config.php als
   'DASHBOARD_SLEUTEL' => 'een eigen reeks van minstens 24 tekens'. Zonder die regel bestaat deze pagina niet.

   De cijfers komen uit de eigen telling (hm-meting/JJJJ-MM.csv, zonder cookies) en uit de bestellingen. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';
require_once __DIR__ . '/meet.php';
require_once __DIR__ . '/hm-rem.php';
require_once __DIR__ . '/hm-pagina.php';

header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
$sleutel = (string)cfg('DASHBOARD_SLEUTEL');
if (strlen($sleutel) < 24) { http_response_code(404); exit; }
hm_rem('dashboard', 30, 600);
if (!hash_equals($sleutel, (string)($_GET['sleutel'] ?? ''))) { http_response_code(404); exit; }

$dagen = (int)($_GET['dagen'] ?? 30);
if (!in_array($dagen, [7, 30, 90, 365], true)) $dagen = 30;
$vanaf = date('Y-m-d', strtotime('-' . ($dagen - 1) . ' days'));

function hm_dash_tel(array &$lijst, string $naam, string $wat, float $waarde): void {
    $lijst[$naam] ??= ['bezoek' => 0, 'stap2' => 0, 'aankoop' => 0, 'omzet' => 0.0];
    $lijst[$naam][$wat]++;
    if ($wat === 'aankoop') $lijst[$naam]['omzet'] += $waarde;
}

/* ---- telling inlezen ---- */
$stappen = ['bezoek', 'tarieven', 'bestelknop', 'pakket', 'stap2', 'verstuurd', 'aankoop'];
$tot = array_fill_keys(array_merge($stappen, ['aanvraag', 'aangeleverd', 'whatsapp', 'video', 'voorbeeldknop']), 0);
$omzet = 0.0; $bron = []; $kop = []; $pakket = []; $week = []; $toestemming = ['ja' => 0, 'nee' => 0];
$map = hm_meet_map();
$maand = strtotime(date('Y-m-01', strtotime($vanaf)));
for (; $maand <= time(); $maand = strtotime('+1 month', $maand)) {
    $f = $map . '/' . date('Y-m', $maand) . '.csv';
    if (!is_file($f) || !($h = fopen($f, 'rb'))) continue;
    while (($r = fgetcsv($h, 2000, ';', '"', '')) !== false) {
        if (count($r) < 3 || $r[0] < $vanaf) continue;
        [$datum, , $wat] = $r;
        $detail = (string)($r[3] ?? ''); $waarde = (float)($r[10] ?? 0);
        if (isset($tot[$wat])) $tot[$wat]++;
        if ($wat === 'toestemming' && isset($toestemming[$detail])) $toestemming[$detail]++;
        if ($wat === 'aankoop') { $omzet += $waarde; $pakket[$detail] = ($pakket[$detail] ?? 0) + 1; }
        if (!in_array($wat, ['bezoek', 'stap2', 'aankoop'], true)) continue;
        $b = trim(implode(' / ', array_filter([(string)($r[4] ?? ''), (string)($r[6] ?? ''), (string)($r[7] ?? '')]))) ?: 'zonder advertentiecode';
        $k = (string)($r[9] ?? '') ?: ($wat === 'bezoek' ? $detail : '');
        $k = $k !== '' ? $k : 'gewone pagina';
        $w = date('o-\WW', strtotime($datum));
        hm_dash_tel($bron, $b, $wat, $waarde); hm_dash_tel($kop, $k, $wat, $waarde); hm_dash_tel($week, $w, $wat, $waarde);
    }
    fclose($h);
}
uasort($bron, fn($a, $b) => [$b['aankoop'], $b['bezoek']] <=> [$a['aankoop'], $a['bezoek']]);
uasort($kop, fn($a, $b) => $b['bezoek'] <=> $a['bezoek']);
krsort($week);

/* ---- bestellingen: wat ligt er nog ---- */
$wacht_op_materiaal = 0; $niet_afgerekend = 0;
foreach (glob(HM_ORDERS . '/HM-*', GLOB_ONLYDIR) ?: [] as $dir) {
    $o = order_lees(basename($dir));
    if (!$o) continue;
    if (($o['status'] ?? '') === 'betaald' && !is_aangeleverd($o)) $wacht_op_materiaal++;
    if (in_array($o['status'] ?? '', ['open', 'niet_betaald'], true) && substr((string)($o['gemaakt'] ?? ''), 0, 10) >= $vanaf) $niet_afgerekend++;
}

$pct = fn(int $deel, int $geheel): string => $geheel > 0 ? str_replace('.', ',', (string)round($deel / $geheel * 100, 1)) . '%' : '–';
$e = fn($s): string => hm_e((string)$s);
$q = fn(int $d): string => 'dashboard.php?sleutel=' . rawurlencode($sleutel) . '&amp;dagen=' . $d;
$namen = ['bezoek' => 'Pagina bekeken', 'tarieven' => 'Tarieven in beeld', 'bestelknop' => 'Klik op een bestelknop', 'pakket' => 'Lengte gekozen', 'stap2' => 'Bij de gegevens (stap 2)', 'verstuurd' => 'Naar de betaalpagina', 'aankoop' => 'Betaald'];

hm_pagina_kop('Overzicht', '<style>body{display:block;background:#fff}main{max-width:860px;margin:0 auto;border:0;padding:24px 0 60px}table{width:100%;border-collapse:collapse;font-size:15.5px;margin-top:8px}th,td{text-align:right;padding:8px 6px;border-bottom:1px solid var(--lijn);font-variant-numeric:tabular-nums}th:first-child,td:first-child{text-align:left}th{font-weight:600;color:var(--inkt)}td:first-child{color:var(--inkt);overflow-wrap:anywhere}.kiezer a{margin-right:14px}.kiezer .nu{font-weight:600;text-decoration:none}.tegels{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:14px}.tegels div{border:1.5px solid var(--inkt);padding:12px 14px}.tegels b{display:block;font:560 30px/1.1 "Newsreader",Georgia,serif;color:var(--inkt)}.schuif{overflow-x:auto}</style>');
?><main>
<h1>Overzicht havenmedia.nl</h1>
<p class="kiezer">Periode: <?php foreach ([7 => '7 dagen', 30 => '30 dagen', 90 => '90 dagen', 365 => 'een jaar'] as $d => $t): ?><a class="<?= $d === $dagen ? 'nu' : '' ?>" href="<?= $q($d) ?>"><?= $t ?></a><?php endforeach; ?></p>
<p class="klein">Vanaf <?= $e(date('j-n-Y', strtotime($vanaf))) ?> tot en met vandaag.</p>

<div class="tegels">
<div><b><?= $tot['aankoop'] ?></b>betaalde bestellingen</div>
<div><b>€ <?= $e(number_format($omzet, 0, ',', '.')) ?></b>omzet excl. btw</div>
<div><b><?= $pct($tot['aankoop'], $tot['bezoek']) ?></b>van de bezoeken bestelt</div>
<div><b><?= $tot['aankoop'] > 0 ? '€ ' . $e(number_format($omzet / $tot['aankoop'], 0, ',', '.')) : '–' ?></b>gemiddeld per bestelling</div>
</div>

<h2>Van bezoek tot betaling</h2>
<div class="schuif"><table><tr><th>Stap</th><th>Aantal</th><th>Van de bezoeken</th><th>Van de vorige stap</th></tr>
<?php $vorige = null; foreach ($stappen as $s): ?>
<tr><td><?= $namen[$s] ?></td><td><?= $tot[$s] ?></td><td><?= $pct($tot[$s], $tot['bezoek']) ?></td><td><?= $vorige === null ? '' : $pct($tot[$s], $tot[$vorige]) ?></td></tr>
<?php $vorige = $s; endforeach; ?>
</table></div>
<p class="klein">Betaald telt alleen als de betaaldienst de betaling heeft bevestigd. De stappen ervoor komen uit de browser van de bezoeker en missen wie meten heeft uitgezet; reken daar met een paar procent te weinig.</p>

<h2>Wat ligt er nog</h2>
<table>
<tr><td>Betaald, maar nog geen verhaal en beeld aangeleverd</td><td><?= $wacht_op_materiaal ?></td></tr>
<tr><td>Begonnen aan betalen maar niet afgerekend (deze periode)</td><td><?= $niet_afgerekend ?></td></tr>
<tr><td>Materiaal aangeleverd (deze periode)</td><td><?= $tot['aangeleverd'] ?></td></tr>
<tr><td>Aanvragen voor een andere lengte (deze periode)</td><td><?= $tot['aanvraag'] ?></td></tr>
</table>

<h2>Per advertentie</h2>
<div class="schuif"><table><tr><th>Bron / campagne / advertentie</th><th>Bezoeken</th><th>Stap 2</th><th>Betaald</th><th>Omzet</th><th>Bestelt</th></tr>
<?php foreach (array_slice($bron, 0, 25, true) as $n => $x): ?>
<tr><td><?= $e($n) ?></td><td><?= $x['bezoek'] ?></td><td><?= $x['stap2'] ?></td><td><?= $x['aankoop'] ?></td><td>€ <?= $e(number_format($x['omzet'], 0, ',', '.')) ?></td><td><?= $pct($x['aankoop'], $x['bezoek']) ?></td></tr>
<?php endforeach; if (!$bron): ?><tr><td colspan="6">Nog geen bezoeken in deze periode.</td></tr><?php endif; ?>
</table></div>
<p class="klein">De namen komen uit de codes in de link van de advertentie (utm_source, utm_campaign, utm_content). De kosten per advertentie staan in Meta; deel de omzet hier door die kosten om te zien wat een advertentie oplevert.</p>

<h2>Per kop op de pagina</h2>
<div class="schuif"><table><tr><th>Kop (?v=)</th><th>Bezoeken</th><th>Stap 2</th><th>Betaald</th><th>Omzet</th><th>Bestelt</th></tr>
<?php foreach ($kop as $n => $x): ?>
<tr><td><?= $e($n) ?></td><td><?= $x['bezoek'] ?></td><td><?= $x['stap2'] ?></td><td><?= $x['aankoop'] ?></td><td>€ <?= $e(number_format($x['omzet'], 0, ',', '.')) ?></td><td><?= $pct($x['aankoop'], $x['bezoek']) ?></td></tr>
<?php endforeach; ?>
</table></div>

<h2>Per week</h2>
<div class="schuif"><table><tr><th>Week</th><th>Bezoeken</th><th>Stap 2</th><th>Betaald</th><th>Omzet</th></tr>
<?php foreach (array_slice($week, 0, 13, true) as $n => $x): ?>
<tr><td><?= $e($n) ?></td><td><?= $x['bezoek'] ?></td><td><?= $x['stap2'] ?></td><td><?= $x['aankoop'] ?></td><td>€ <?= $e(number_format($x['omzet'], 0, ',', '.')) ?></td></tr>
<?php endforeach; ?>
</table></div>

<h2>Overig</h2>
<table>
<tr><td>Betaald per lengte</td><td><?= $e($pakket ? implode(', ', array_map(fn($k, $v) => $k . ' ' . $v, array_keys($pakket), $pakket)) : '–') ?></td></tr>
<tr><td>Video afgespeeld</td><td><?= $tot['video'] ?></td></tr>
<tr><td>Klik op de knop bij een voorbeeld</td><td><?= $tot['voorbeeldknop'] ?></td></tr>
<tr><td>Klik op WhatsApp</td><td><?= $tot['whatsapp'] ?></td></tr>
<tr><td>Toestemming voor meten door Meta: ja / nee</td><td><?= $toestemming['ja'] ?> / <?= $toestemming['nee'] ?></td></tr>
</table>
<p class="klein">Een bezoek is een bekeken pagina, geen unieke persoon: de site gebruikt voor deze telling geen cookies.</p>
</main>
<?php hm_pagina_voet();
