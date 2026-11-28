<?php
/* De persoonlijke aanleverlink. Na het betalen vertelt de klant hier waar de video over moet gaan en stuurt
   hij zijn beeld mee. De link staat op de bedanktpagina en in de bevestigingsmail en werkt alleen met de
   code van deze bestelling. Aanvullen kan later nog via dezelfde link. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';
require_once __DIR__ . '/meet.php';
require_once __DIR__ . '/hm-pagina.php';

$id = (string)($_GET['o'] ?? $_POST['o'] ?? ''); $t = (string)($_GET['t'] ?? $_POST['t'] ?? '');
$o = order_lees($id);
$geldig = $o && $o['token'] !== '' && hash_equals($o['token'], $t);

/* ---------- ontvangen ---------- */
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    require_once __DIR__ . '/hm-rem.php';
    hm_rem('aanlever', 20, 600);
    if (!$_POST && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        json_uit(413, ['fout' => 'Je bestanden zijn samen te groot. Het maximum per keer is ' . floor(ini_bytes((string)ini_get('post_max_size')) / 1048576) . ' MB. Verstuur ze in twee of drie keer.']);
    }
    if (!$geldig) json_uit(404, ['fout' => 'Deze link klopt niet of is verlopen. Mail naar ' . cfg('MAIL_NAAR') . '.']);
    $o = order_afronden($id) ?: $o;
    if (!in_array($o['status'], ['betaald', 'aanvraag'], true)) json_uit(409, ['fout' => 'Deze bestelling is nog niet betaald.']);

    $onderwerp    = schoon((string)($_POST['onderwerp'] ?? ''), 6000);
    $beschrijving = schoon((string)($_POST['beschrijving'] ?? ''), 4000);
    $wensen       = schoon((string)($_POST['wensen'] ?? ''), 4000);
    $webadres     = regel((string)($_POST['webadres'] ?? ''), 200);
    if (!is_aangeleverd($o) && $onderwerp === '') json_uit(422, ['fout' => 'Vertel in een paar zinnen waar de video over moet gaan.', 'veld' => 'onderwerp']);
    if (($_POST['toestemming'] ?? '') !== 'ja') json_uit(422, ['fout' => 'Vink aan dat je dit materiaal mag gebruiken.', 'veld' => 'toestemming']);

    $slot = fopen(order_dir($id) . '/.slot', 'c');
    if ($slot) flock($slot, LOCK_EX);
    $o = order_lees($id);
    $eerste = !is_aangeleverd($o);
    $voor = array_column($o['bestanden'], 'opslag');
    $geweigerd = upload_verwerk($o, $_FILES['bestanden'] ?? null);
    $nieuw = array_values(array_diff(array_column($o['bestanden'], 'opslag'), $voor));
    if ($onderwerp !== '') $o['onderwerp'] = $onderwerp;
    if ($beschrijving !== '') $o['beschrijving'] = $beschrijving;
    if ($wensen !== '') $o['wensen'] = $wensen;
    if ($webadres !== '') $o['webadres'] = $webadres;
    /* de video als voorbeeld gebruiken: een losse, vrijwillige keuze */
    $o['promotie'] = ($_POST['promotie'] ?? '') === 'ja';
    if ($eerste) $o['aangeleverd_op'] = date('c');
    $o['aanleveringen'][] = ['op' => date('c'), 'bestanden' => $nieuw, 'geweigerd' => $geweigerd];
    order_schrijf($o);
    if ($slot) { flock($slot, LOCK_UN); fclose($slot); }

    aanlever_mail($o, $nieuw);
    if ($eerste) {
        hm_mail($o['email'], 'We hebben je materiaal ontvangen (' . $o['id'] . ')',
            "Beste " . $o['naam'] . ",\n\nBedankt, je verhaal" . ($nieuw ? " en " . count($nieuw) . " bestand" . (count($nieuw) === 1 ? '' : 'en') : '') . " zijn binnen. We gaan aan de slag.\n"
            . "Je ontvangt je video binnen 2 tot 3 werkdagen per e-mail. Eén correctieronde is inbegrepen.\n\n"
            . "Nog iets vergeten? Aanvullen kan via dezelfde link:\n" . aanlever_link($o) . "\n\nHaven Media\n" . cfg('SITE_URL'));
        hm_meet('aangeleverd', (string)$o['pakket'], (array)($o['herkomst'] ?? []), (string)($o['herkomst']['variant'] ?? ''));
    }
    json_uit(200, ['ok' => true, 'eerste' => $eerste, 'aantal' => count($o['bestanden']), 'nieuw' => count($nieuw), 'geweigerd' => $geweigerd,
        'bestanden' => array_map(fn($b) => ['naam' => $b['naam'], 'mb' => round($b['bytes'] / 1048576, 1)], $o['bestanden']),
        'melding' => $eerste ? 'Bedankt, we hebben alles. Je video volgt binnen 2 tot 3 werkdagen.' : 'Bedankt, je aanvulling is binnen.']);
}

/* ---------- tonen ---------- */
$e = fn(string $s): string => hm_e($s);
if ($geldig) $o = order_afronden($id) ?: $o;
$status = $geldig ? $o['status'] : 'onbekend';
$q = $geldig ? '?o=' . rawurlencode($o['id']) . '&amp;t=' . rawurlencode($o['token']) : '';
hm_pagina_kop($geldig ? 'Lever je verhaal en beeld aan' : 'Link niet gevonden');
?><main class="breed">
<img class="logo" src="media/logo.png?v=2" alt="Haven Media" width="242" height="36">
<?php if (!$geldig): ?>
<h1>Deze link klopt niet of is verlopen.</h1>
<p>Open de link uit je bevestigingsmail opnieuw, of mail naar <?= $e((string)cfg('MAIL_NAAR')) ?>.</p>
<a class="btn" href="/">Terug naar de site</a>
<?php elseif (!in_array($status, ['betaald', 'aanvraag'], true)): ?>
<h1>Deze bestelling is nog niet betaald.</h1>
<p>Aanleveren kan zodra de betaling binnen is.</p>
<a class="btn" href="bedankt.php<?= $q ?>">Bekijk je bestelling</a>
<p class="nr">Bestelnummer <?= $e($o['id']) ?></p>
<?php else: $klaar = is_aangeleverd($o); ?>
<h1><?= $klaar ? 'Nog iets aanleveren?' : 'Lever je verhaal en beeld aan' ?></h1>
<p><?= $klaar ? 'We hebben je verhaal al. Stuur hier extra beeld of een aanvulling.' : 'Een paar zinnen is genoeg. Wij schrijven de tekst en maken er een video van. Je video is klaar binnen 2 tot 3 werkdagen nadat wij je materiaal hebben.' ?></p>
<form id="aanlever" novalidate>
<input type="hidden" name="o" value="<?= $e($o['id']) ?>"><input type="hidden" name="t" value="<?= $e($o['token']) ?>">
<label class="veld"><span>Wat wil je onder de aandacht brengen?<?= $klaar ? ' <small>(aanpassen mag)</small>' : '' ?></span>
<textarea name="onderwerp" id="onderwerp" <?= $klaar ? '' : 'required' ?> placeholder="Bijvoorbeeld een nieuwe aanbieding, een vacature of een evenement. Wat moeten mensen weten, en wat wil je dat ze daarna doen?"><?= $e((string)($o['onderwerp'] ?? '')) ?></textarea></label>
<label class="veld"><span>Je website <small>(dan kijken wij daar voor je logo, kleuren en toon)</small></span>
<input type="text" name="webadres" value="<?= $e((string)($o['webadres'] ?? '')) ?>" placeholder="www.jouwbedrijf.nl" autocomplete="url"></label>
<div class="veld" style="margin-top:18px"><span id="uploadlabel" style="display:block;font:600 16px/1.3 'Hanken Grotesk',system-ui,sans-serif;color:var(--inkt);margin-bottom:6px">Foto's en video's <small style="font-weight:400;color:var(--zacht)">(foto's van je telefoon zijn ook goed)</small></span>
<div class="sleep" id="sleep"><label for="bestanden" style="cursor:pointer;color:var(--inkt)"><u><b>Kies bestanden</b></u> of sleep ze hierheen</label>
<input class="sr" type="file" id="bestanden" name="bestanden[]" multiple accept="image/*,video/*,.heic,.pdf" aria-labelledby="uploadlabel">
<p class="klein" style="margin:6px 0 0">Foto's, korte video's en je logo. Samen maximaal 200 MB per keer. Meer? Verstuur het in delen.</p></div>
<ul class="lijst" id="gekozen"></ul></div>
<?php if ($o['bestanden']): ?><p class="klein" style="margin-top:14px">Al binnen: <?= count($o['bestanden']) ?> bestand<?= count($o['bestanden']) === 1 ? '' : 'en' ?>.</p><?php endif; ?>
<label class="veld"><span>Wensen of huisstijl <small>(optioneel)</small></span>
<textarea name="wensen" style="min-height:84px" placeholder="Bijvoorbeeld: gebruik onze kleuren, noem het telefoonnummer, of juist iets wat er niet in mag."><?= $e((string)($o['wensen'] ?? '')) ?></textarea></label>
<label class="vink"><input type="checkbox" name="toestemming" value="ja" id="toestemming" required><span>Ik geef Haven Media toestemming om mijn aangeleverde materialen, teksten, afbeeldingen en foto's te gebruiken voor het maken van de video. Ik verklaar dat ik dit materiaal mag gebruiken en dat de personen die herkenbaar in beeld zijn daarmee akkoord zijn.</span></label>
<label class="vink"><input type="checkbox" name="promotie" value="ja"<?= !empty($o['promotie']) ? ' checked' : '' ?>><span>Haven Media mag mijn video als voorbeeld laten zien, bijvoorbeeld op de website. <small>Niet verplicht.</small></span></label>
<div class="rij"><button class="btn" type="submit" id="verstuur"><?= $klaar ? 'Verstuur aanvulling' : 'Verstuur naar Haven Media' ?></button></div>
<p class="melding" id="melding" role="status" aria-live="polite"></p>
</form>
<p class="nr">Bestelnummer <?= $e($o['id']) ?> · <?= $e($o['pakket_naam']) ?></p>
<script>
(function () {
  var form = document.getElementById('aanlever'), inp = document.getElementById('bestanden'), lijst = document.getElementById('gekozen'), m = document.getElementById('melding'), knop = document.getElementById('verstuur'), sleep = document.getElementById('sleep');
  var gekozen = [], MAX = 200 * 1048576, NIET = /\.(php\d?|phtml|phar|exe|msi|bat|cmd|com|scr|sh|js|mjs|html?|jar|py|pl|cgi|aspx?|jsp|htaccess)$/i;
  /* een melding over een veld komt direct onder dat veld te staan, andere meldingen onder de knop; altijd in beeld */
  var rij = knop.parentNode;
  function zeg(soort, tekst, bij) {
    m.className = 'melding ' + soort; m.textContent = tekst;
    if (!tekst) return;
    var na = bij || rij; na.parentNode.insertBefore(m, na.nextSibling);
    if (m.scrollIntoView) m.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  function toon() {
    lijst.textContent = '';
    gekozen.forEach(function (f, i) {
      var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('button');
      a.textContent = f.name + ' (' + (f.size / 1048576).toFixed(1).replace('.', ',') + ' MB)';
      b.type = 'button'; b.textContent = 'Weghalen'; b.style.cssText = 'background:none;border:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer;padding:0';
      b.setAttribute('aria-label', f.name + ' weghalen');
      b.addEventListener('click', function () { gekozen.splice(i, 1); toon(); });
      li.appendChild(a); li.appendChild(b); lijst.appendChild(li);
    });
  }
  function erbij(files) {
    var geweigerd = [];
    Array.prototype.forEach.call(files, function (f) { if (NIET.test(f.name)) geweigerd.push(f.name); else if (!gekozen.some(function (g) { return g.name === f.name && g.size === f.size; })) gekozen.push(f); });
    toon();
    zeg(geweigerd.length ? 'fout' : '', geweigerd.length ? 'Niet toegevoegd, dit is geen beeld: ' + geweigerd.join(', ') : '');
  }
  inp.addEventListener('change', function () { erbij(inp.files); inp.value = ''; });
  ['dragenter', 'dragover'].forEach(function (n) { sleep.addEventListener(n, function (e) { e.preventDefault(); sleep.style.background = '#F8EDCD'; }); });
  ['dragleave', 'drop'].forEach(function (n) { sleep.addEventListener(n, function (e) { e.preventDefault(); sleep.style.background = ''; }); });
  sleep.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) erbij(e.dataTransfer.files); });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var o = form.elements.onderwerp, t = form.elements.toestemming;
    [o, t].forEach(function (el) { el.removeAttribute('aria-invalid'); });
    if (o.required && !o.value.trim()) { o.setAttribute('aria-invalid', 'true'); o.focus({ preventScroll: true }); zeg('fout', 'Vertel in een paar zinnen waar de video over moet gaan.', o.parentNode); return; }
    if (!t.checked) { t.setAttribute('aria-invalid', 'true'); t.focus({ preventScroll: true }); zeg('fout', 'Vink aan dat je dit materiaal mag gebruiken.', t.parentNode); return; }
    var som = gekozen.reduce(function (s, f) { return s + f.size; }, 0);
    if (som > MAX) { zeg('fout', 'Dit is samen ' + Math.round(som / 1048576) + ' MB. Het maximum per keer is 200 MB: haal een paar bestanden weg en stuur die daarna.'); return; }
    var d = new FormData(form); d.delete('bestanden[]');
    gekozen.forEach(function (f) { d.append('bestanden[]', f, f.name); });
    var tekst = knop.textContent; knop.disabled = true; zeg('', '');
    var x = new XMLHttpRequest(); x.open('POST', 'aanleveren.php');
    x.upload.onprogress = function (ev) { if (ev.lengthComputable) { var pct = Math.round(ev.loaded / ev.total * 100); knop.textContent = pct < 100 ? 'Uploaden ' + pct + '%' : 'Bezig met verwerken'; } };
    x.onerror = function () { knop.disabled = false; knop.textContent = tekst; zeg('fout', 'Versturen is niet gelukt. Controleer je verbinding en probeer het opnieuw.'); };
    x.onload = function () {
      var r = null; try { r = JSON.parse(x.responseText); } catch (err) { }
      knop.disabled = false; knop.textContent = tekst;
      if (x.status === 200 && r && r.ok) {
        gekozen = []; toon(); o.required = false; knop.textContent = 'Verstuur aanvulling';
        zeg('goed', r.melding + (r.geweigerd && r.geweigerd.length ? ' Niet opgeslagen: ' + r.geweigerd.join(', ') + '.' : '') + ' We hebben nu ' + r.aantal + ' bestand' + (r.aantal === 1 ? '' : 'en') + ' van je.');
        m.focus && m.setAttribute('tabindex', '-1'); m.focus();
        return;
      }
      zeg('fout', (r && r.fout) || 'Versturen is niet gelukt. Probeer het later opnieuw.');
      if (r && r.veld && form.elements[r.veld]) { form.elements[r.veld].setAttribute('aria-invalid', 'true'); form.elements[r.veld].focus(); }
    };
    knop.textContent = 'Bezig met versturen'; x.send(d);
  });
})();
</script>
<?php endif; ?>
</main>
<?php hm_pagina_voet();
