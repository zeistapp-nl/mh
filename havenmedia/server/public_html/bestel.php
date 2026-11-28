<?php
/* Ontvangt het bestelformulier, slaat de bestanden op en start de betaling bij Mollie. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_uit(405, ['fout' => 'Alleen via het formulier.']);

/* Rem tegen misbruik, toegevoegd op 28 november 2026. Hooguit 10 verzendingen per 10 minuten en 40 per dag
   per verbinding. Voorkomt het raden van kortingscodes, het vollopen van de schijf en het versturen van
   bevestigingsmails naar willekeurige adressen. Deze drie regels kunnen zonder gevolgen weer weg. */
require_once __DIR__ . '/hm-rem.php';
hm_rem('bestel', 10, 600);
hm_rem('besteldag', 40, 86400, 'Te veel pogingen vandaag. Probeer het morgen opnieuw of mail naar ' . cfg('MAIL_NAAR') . '.');

/* Te grote upload: PHP gooit dan alle velden weg. */
$max_post = ini_bytes((string)ini_get('post_max_size'));
if (!$_POST && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    json_uit(413, ['fout' => 'Je bestanden zijn samen te groot. Het maximum is ' . floor($max_post / 1048576) . ' MB. Stuur minder of kleinere bestanden mee; de rest kun je daarna mailen.']);
}
if (!empty($_POST['website'])) json_uit(200, ['ok' => true]);   /* spamfilter */

$bedrijf      = regel((string)($_POST['bedrijf'] ?? ''), 120);
$webadres     = regel((string)($_POST['webadres'] ?? ''), 200);
$naam         = regel((string)($_POST['naam'] ?? ''), 120);
$email        = regel((string)($_POST['email'] ?? ''), 200);
$adres        = regel((string)($_POST['adres'] ?? ''), 150);
$postcode     = regel((string)($_POST['postcode'] ?? ''), 12);
$plaats       = regel((string)($_POST['plaats'] ?? ''), 80);
$btwnummer    = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', regel((string)($_POST['btwnummer'] ?? ''), 20)) ?? '');
$pakket       = (string)($_POST['pakket'] ?? '');
$beschrijving = schoon((string)($_POST['beschrijving'] ?? ''), 4000);
$onderwerp    = schoon((string)($_POST['onderwerp'] ?? ''), 6000);
$formaten     = array_values(array_intersect(['Liggend 16:9', 'Feed 4:5', 'Staand 9:16'], (array)($_POST['formaat'] ?? [])));
$pakketten    = cfg('PAKKETTEN');

if ($bedrijf === '' || $naam === '' || $adres === '' || $postcode === '' || $plaats === '' || $beschrijving === '' || $onderwerp === '') json_uit(422, ['fout' => 'Vul alle verplichte velden in.']);
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) json_uit(422, ['fout' => 'Het e-mailadres klopt niet.']);
if ($pakket !== 'anders' && !isset($pakketten[$pakket])) json_uit(422, ['fout' => 'Kies een pakket.']);
if (!$formaten) json_uit(422, ['fout' => 'Kies minimaal één formaat.']);
if (($_POST['toestemming'] ?? '') !== 'ja') json_uit(422, ['fout' => 'Geef toestemming voor het gebruik van je materiaal.']);
if ($pakket !== 'anders' && strpos((string)cfg('MOLLIE_KEY'), '_') === false) json_uit(503, ['fout' => 'Betalen is nog niet ingesteld. Probeer het later opnieuw of mail naar ' . cfg('MAIL_NAAR') . '.']);

/* Bedrag altijd hier berekenen, nooit overnemen uit de browser. */
$excl = $incl = 0.0;
if ($pakket !== 'anders') {
    $videoprijs = videoprijs($pakket);
    $act = actie();
    $actienaam = ($act && $act['pakket'] === $pakket) ? (string)($act['naam'] ?? 'Actie') : '';
    $excl = $videoprijs + (count($formaten) - 1) * (float)cfg('EXTRA_FORMAAT');
    $korting = null;
    if (trim((string)($_POST['kortingscode'] ?? '')) !== '') {
        $k = korting_zoek((string)$_POST['kortingscode']);
        if (!$k['ok']) json_uit(422, ['fout' => $k['fout'] . ' Haal de code weg of probeer een andere.']);
        $korting = ['code' => $k['code'], 'label' => $k['label'], 'bedrag' => korting_bedrag($k, $excl)];
        $excl = round($excl - $korting['bedrag'], 2);
    }
    $incl = round($excl * (1 + (float)cfg('BTW') / 100), 2);
}

$id = 'HM-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
$dir = order_dir($id);
if (!is_dir(HM_ORDERS)) @mkdir(HM_ORDERS, 0700, true);
if (!@mkdir($dir . '/bestanden', 0700, true)) { error_log('Haven Media: kan ordermap niet maken'); json_uit(500, ['fout' => 'Opslaan is niet gelukt. Probeer het later opnieuw.']); }

/* Bestanden */
$bestanden = []; $geweigerd = [];
$f = $_FILES['bestanden'] ?? null;
if ($f && is_array($f['name'])) {
    foreach ($f['name'] as $i => $origineel) {
        if ($f['error'][$i] === UPLOAD_ERR_NO_FILE) continue;
        $origineel = (string)$origineel;
        if (count($bestanden) >= (int)cfg('MAX_BESTANDEN')) { $geweigerd[] = $origineel; continue; }
        $ext = strtolower(pathinfo($origineel, PATHINFO_EXTENSION));
        if ($f['error'][$i] !== UPLOAD_ERR_OK || !in_array($ext, cfg('TOEGESTAAN'), true)) { $geweigerd[] = $origineel; continue; }
        $basis = preg_replace('/[^A-Za-z0-9._-]+/', '_', pathinfo($origineel, PATHINFO_FILENAME)) ?: 'bestand';
        $doel = sprintf('%02d_%s.%s', count($bestanden) + 1, substr($basis, 0, 60), $ext);
        if (!move_uploaded_file($f['tmp_name'][$i], $dir . '/bestanden/' . $doel)) { $geweigerd[] = $origineel; continue; }
        @chmod($dir . '/bestanden/' . $doel, 0600);
        $bestanden[] = ['naam' => regel($origineel, 150), 'opslag' => $doel, 'bytes' => (int)$f['size'][$i]];
    }
}

$o = [
    'id' => $id, 'token' => bin2hex(random_bytes(16)), 'gemaakt' => date('c'),
    'status' => $pakket === 'anders' ? 'aanvraag' : 'open',
    'bedrijf' => $bedrijf, 'webadres' => $webadres, 'naam' => $naam, 'email' => $email,
    'adres' => $adres, 'postcode' => $postcode, 'plaats' => $plaats, 'btwnummer' => $btwnummer,
    'pakket' => $pakket, 'pakket_naam' => $pakket === 'anders' ? 'Andere lengte of formaten, prijs op aanvraag' : $pakketten[$pakket]['naam'] . (!empty($actienaam) ? ' (' . $actienaam . ')' : ''),
    'formaten' => $formaten, 'videoprijs' => $videoprijs ?? null, 'actie' => $actienaam ?? '', 'excl' => $excl, 'incl' => $incl, 'korting' => $korting ?? null,
    'beschrijving' => $beschrijving, 'onderwerp' => $onderwerp,
    'promotie' => ($_POST['promotie'] ?? '') === 'ja',
    'bestanden' => $bestanden, 'geweigerd' => $geweigerd,
];
order_schrijf($o);

if ($pakket === 'anders') {
    order_mails($o, false);
    $o['gemaild'] = date('c'); order_schrijf($o);
    json_uit(200, ['ok' => true, 'melding' => 'Bedankt, je aanvraag is binnen. Je ontvangt eerst een voorstel met prijs per e-mail. Geen bevestiging gezien? Kijk dan even in je spammap.', 'geweigerd' => $geweigerd]);
}

$p = mollie('POST', '/payments', [
    'amount'      => ['currency' => 'EUR', 'value' => number_format($incl, 2, '.', '')],
    'description' => 'Haven Media bestelling ' . $id,
    'redirectUrl' => cfg('SITE_URL') . '/bedankt.php?o=' . $id . '&t=' . $o['token'],
    'webhookUrl'  => cfg('SITE_URL') . '/webhook.php',
    'locale'      => 'nl_NL',
    'metadata'    => ['order' => $id],
]);
$naar = $p['_links']['checkout']['href'] ?? '';
if (!empty($p['_fout']) || $naar === '') {
    json_uit(502, ['fout' => 'De betaling kon niet gestart worden. Je gegevens zijn wel bewaard onder nummer ' . $id . '. Mail naar ' . cfg('MAIL_NAAR') . ' of probeer het later opnieuw.']);
}
$o['mollie_id'] = (string)$p['id']; order_schrijf($o);
json_uit(200, ['ok' => true, 'betaal' => $naar, 'geweigerd' => $geweigerd]);
