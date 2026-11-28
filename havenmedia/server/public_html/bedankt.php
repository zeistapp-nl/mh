<?php
/* Pagina waar de klant na het betalen bij Mollie op terugkomt. Laat zien of het gelukt is en wat de
   volgende stap is: aanleveren, of opnieuw betalen zonder alles opnieuw in te vullen. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';
require_once __DIR__ . '/meet.php';
require_once __DIR__ . '/hm-pagina.php';

$id = (string)($_GET['o'] ?? ''); $t = (string)($_GET['t'] ?? '');
$o = order_lees($id);
if ($o && $o['token'] !== '' && hash_equals($o['token'], $t)) { $o = order_afronden($id) ?: $o; } else { $o = null; }
$status = $o['status'] ?? 'onbekend';
$e = fn(string $s): string => hm_e($s);
$q = $o ? '?o=' . rawurlencode($o['id']) . '&amp;t=' . rawurlencode($o['token']) : '';

/* Meta: de aankoop ook vanuit de browser melden, een keer, met hetzelfde nummer als de melding van de server.
   Alleen als de klant op de site toestemming gaf voor meten en er een Pixel is ingesteld. */
$pixel = '';
if ($o && $status === 'betaald' && !empty($o['meten']['toestemming']) && (string)cfg('META_PIXEL_ID') !== '' && empty($o['pixel_getoond'])) {
    $o['pixel_getoond'] = date('c');
    order_schrijf($o);
    $pixel = '<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version="2.0";n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,"script","https://connect.facebook.net/en_US/fbevents.js");'
           . 'fbq("init",' . json_encode((string)cfg('META_PIXEL_ID')) . ');fbq("track","PageView");'
           . 'fbq("track","Purchase",' . json_encode(['value' => round((float)$o['excl'], 2), 'currency' => 'EUR', 'content_type' => 'product', 'content_ids' => [$o['pakket']], 'num_items' => 1]) . ',{eventID:' . json_encode($o['id']) . '});</script>';
}

hm_pagina_kop(match ($status) { 'betaald' => 'Bedankt, je bestelling is binnen', 'open' => 'Je bestelling is nog niet betaald', 'niet_betaald' => 'De betaling is niet gelukt', default => 'Bestelling niet gevonden' }, $pixel);
?><main>
<img class="logo" src="media/logo.png?v=2" alt="Haven Media" width="242" height="36">
<?php if ($status === 'betaald'): ?>
<h1>Bedankt, je bestelling is binnen.</h1>
<p>Je betaling van <?= $e(euro((float)$o['incl'])) ?> is ontvangen. Je krijgt een bevestiging op <?= $e($o['email']) ?>. Niets gezien? Kijk dan even in je spammap.</p>
<?php   if (!is_aangeleverd($o)): ?>
<div class="stap">
<h2>Nu nog je verhaal en je beeld</h2>
<p>Vertel in een paar zinnen waar de video over moet gaan en stuur je foto's en video's mee. Je video is klaar binnen 2 tot 3 werkdagen nadat wij je materiaal hebben.</p>
<a class="btn" href="aanleveren.php<?= $q ?>">Lever je verhaal en beeld aan</a>
<p class="klein" style="margin:12px 0 0">Liever later? De link staat ook in je bevestigingsmail.</p>
</div>
<?php   else: ?>
<p>We gaan aan de slag. Je video volgt binnen 2 tot 3 werkdagen. Eén correctieronde is inbegrepen.</p>
<div class="rij"><a class="btn open" href="aanleveren.php<?= $q ?>">Nog iets aanleveren</a><a href="/">Terug naar de site</a></div>
<?php   endif; ?>
<?php elseif ($status === 'open'): ?>
<h1>Je bestelling is nog niet betaald.</h1>
<p>Je bestelling staat klaar; je hoeft niets opnieuw in te vullen.</p>
<div class="rij"><a class="btn" href="opnieuw.php<?= $q ?>">Verder met betalen</a><a href="/">Terug naar de site</a></div>
<p class="klein" style="margin-top:16px">Heb je net betaald? Dan is de betaling nog onderweg. Ververs deze pagina over een minuut; je krijgt een bevestiging per e-mail zodra hij binnen is.</p>
<?php elseif ($status === 'niet_betaald'): ?>
<h1>De betaling is niet gelukt.</h1>
<p>Er is niets afgeschreven. Je bestelling staat nog klaar; je hoeft niets opnieuw in te vullen.</p>
<?php   if (isset($_GET['storing'])): ?><p class="melding fout">De betaalpagina is op dit moment niet bereikbaar. Probeer het over een paar minuten opnieuw.</p><?php endif; ?>
<div class="rij"><a class="btn" href="opnieuw.php<?= $q ?>">Opnieuw betalen</a><a href="/">Terug naar de site</a></div>
<?php else: ?>
<h1>Bestelling niet gevonden.</h1>
<p>Deze link klopt niet of is verlopen. Mail naar <?= $e((string)cfg('MAIL_NAAR')) ?> als je hulp nodig hebt.</p>
<a class="btn" href="/">Terug naar de site</a>
<?php endif; ?>
<?php if ($o): ?><p class="nr">Bestelnummer <?= $e($o['id']) ?></p><?php endif; ?>
<?php if ($status === 'betaald'): ?><script>try { sessionStorage.removeItem('hm-sleutel'); } catch (e) { }</script><?php endif; ?>
</main>
<?php hm_pagina_voet();
