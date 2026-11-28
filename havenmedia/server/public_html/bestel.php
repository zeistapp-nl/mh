<?php
/* Ontvangt het bestelformulier, maakt de bestelling aan en start de betaling bij Mollie.
   De klant hoeft bij het bestellen alleen te kiezen en zijn gegevens te geven. Wat er in de video moet
   komen en het beeld mogen later, via de persoonlijke aanleverlink (aanleveren.php). Direct meesturen kan ook. */
declare(strict_types=1);
require dirname(__DIR__) . '/hm-data/lib.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') json_uit(405, ['fout' => 'Alleen via het formulier.']);

/* Rem tegen misbruik: hooguit 10 verzendingen per 10 minuten en 40 per dag per verbinding. Voorkomt het raden
   van kortingscodes, het vollopen van de schijf en het versturen van mails naar willekeurige adressen. */
require_once __DIR__ . '/hm-rem.php';
hm_rem('bestel', 10, 600);
hm_rem('besteldag', 40, 86400, 'Te veel pogingen vandaag. Probeer het morgen opnieuw of mail naar ' . cfg('MAIL_NAAR') . '.');

/* Te grote upload: PHP gooit dan alle velden weg. */
$max_post = ini_bytes((string)ini_get('post_max_size'));
if (!$_POST && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    json_uit(413, ['fout' => 'Je bestanden zijn samen te groot. Het maximum is ' . floor($max_post / 1048576) . ' MB. Bestel zonder bestanden; je stuurt ze daarna via je persoonlijke link.']);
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
$toepassing   = (string)($_POST['toepassing'] ?? '');
if (!isset(toepassingen()[$toepassing])) $toepassing = '';
$beschrijving = schoon((string)($_POST['beschrijving'] ?? ''), 4000);
$onderwerp    = schoon((string)($_POST['onderwerp'] ?? ''), 6000);
$wensen       = schoon((string)($_POST['wensen'] ?? ''), 4000);
$gekozen      = (array)($_POST['formaat'] ?? []);
$formaten     = array_values(array_intersect(['Liggend 16:9', 'Feed 4:5', 'Staand 9:16'], $gekozen));
/* wie het formaat niet weet, vraagt advies: dat telt als het ene formaat dat bij de video hoort */
if (!$formaten && in_array('Advies gevraagd', $gekozen, true)) $formaten = ['Advies gevraagd'];
$pakketten    = cfg('PAKKETTEN');
$f            = $_FILES['bestanden'] ?? null;
$stuurt_bestanden = $f && is_array($f['name'] ?? null) && count(array_filter((array)$f['error'], fn($e) => $e !== UPLOAD_ERR_NO_FILE)) > 0;

if ($bedrijf === '' || $naam === '' || $adres === '' || $postcode === '' || $plaats === '') json_uit(422, ['fout' => 'Vul alle verplichte velden in.']);
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) json_uit(422, ['fout' => 'Het e-mailadres klopt niet.']);
if ($pakket !== 'anders' && !isset($pakketten[$pakket])) json_uit(422, ['fout' => 'Kies een pakket.']);
if (!$formaten) json_uit(422, ['fout' => 'Kies minimaal één formaat, of vraag ons om advies.']);
/* wie nu al tekst of beeld meestuurt, verklaart dat hij dat materiaal mag gebruiken */
if (($stuurt_bestanden || $onderwerp !== '') && ($_POST['toestemming'] ?? '') !== 'ja') json_uit(422, ['fout' => 'Geef toestemming voor het gebruik van je materiaal.']);
if ($pakket !== 'anders' && strpos((string)cfg('MOLLIE_KEY'), '_') === false) json_uit(503, ['fout' => 'Betalen is nog niet ingesteld. Probeer het later opnieuw of mail naar ' . cfg('MAIL_NAAR') . '.']);

/* ---- vanaf hier een bestelling tegelijk ---- */
$slot = bestel_slot();

/* Dezelfde verzending nog een keer: geen tweede bestelling. Dat gebeurt bij een dubbele klik of een haperende
   verbinding, en als de klant vanaf de betaalpagina teruggaat en opnieuw op bestellen tikt. */
$sleutel = strtolower((string)($_POST['sleutel'] ?? ''));
if ($sleutel !== '' && ($eerder = order_met_sleutel($sleutel))) {
    bestel_slot_los($slot);
    if ($eerder['status'] === 'aanvraag') json_uit(200, ['ok' => true, 'melding' => 'Bedankt, je aanvraag is binnen. Je ontvangt eerst een voorstel met prijs per e-mail.']);
    /* de eerste verzending kan nog bezig zijn met het starten van de betaling: even wachten */
    for ($i = 0; $i < 12 && empty($eerder['betaal_url']) && empty($eerder['betaal_fout']); $i++) { usleep(500000); $eerder = order_lees($eerder['id']) ?: $eerder; }
    /* de laatste stand bij de betaaldienst: misschien is er intussen betaald, of is de betaling verlopen */
    if (!empty($eerder['mollie_id'])) $eerder = order_afronden($eerder['id']) ?: $eerder;
    if ($eerder['status'] === 'betaald') json_uit(200, ['ok' => true, 'betaal' => cfg('SITE_URL') . '/bedankt.php?o=' . $eerder['id'] . '&t=' . $eerder['token'], 'geweigerd' => []]);
    /* de betaling staat nog open: verder met dezelfde betaling */
    if ($eerder['status'] === 'open' && !empty($eerder['betaal_url']) && empty($eerder['betaal_fout'])) json_uit(200, ['ok' => true, 'betaal' => $eerder['betaal_url'], 'geweigerd' => []]);
    /* verlopen, mislukt of geannuleerd, of starten lukte eerder niet: een nieuwe betaling voor dezelfde bestelling */
    if ($eerder['status'] === 'niet_betaald' || !empty($eerder['betaal_fout'])) {
        $naar = order_betaling_opnieuw($eerder['id']);
        if ($naar === '') json_uit(502, ['fout' => 'De betaling kon nog niet gestart worden. Je gegevens zijn bewaard onder nummer ' . $eerder['id'] . '. Mail naar ' . cfg('MAIL_NAAR') . ' of probeer het later opnieuw.']);
        json_uit(200, ['ok' => true, 'betaal' => $naar, 'geweigerd' => []]);
    }
    json_uit(409, ['fout' => 'Je bestelling is al ontvangen onder nummer ' . $eerder['id'] . '. Kijk in je mail of mail naar ' . cfg('MAIL_NAAR') . '.']);
}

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
        if (!$k['ok']) { bestel_slot_los($slot); json_uit(422, ['fout' => $k['fout'] . ' Haal de code weg of probeer een andere.']); }
        /* een code met een maximum mag niet tegelijk in meerdere open bestellingen zitten */
        $max = (int)(korting_lijst()[$k['code']]['max'] ?? 0);
        if ($max > 0 && (int)(korting_gebruik()[$k['code']] ?? 0) + korting_gereserveerd($k['code']) >= $max) { bestel_slot_los($slot); json_uit(422, ['fout' => 'Deze kortingscode is op. Haal de code weg of probeer een andere.']); }
        $korting = ['code' => $k['code'], 'label' => $k['label'], 'bedrag' => korting_bedrag($k, $excl)];
        $excl = round($excl - $korting['bedrag'], 2);
    }
    $incl = round($excl * (1 + (float)cfg('BTW') / 100), 2);
}

$id = 'HM-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
$dir = order_dir($id);
if (!is_dir(HM_ORDERS)) @mkdir(HM_ORDERS, 0700, true);
if (!@mkdir($dir . '/bestanden', 0700, true)) { bestel_slot_los($slot); error_log('Haven Media: kan ordermap niet maken'); json_uit(500, ['fout' => 'Opslaan is niet gelukt. Probeer het later opnieuw.']); }

$o = [
    'id' => $id, 'token' => bin2hex(random_bytes(16)), 'gemaakt' => date('c'),
    'status' => $pakket === 'anders' ? 'aanvraag' : 'open',
    'sleutel' => preg_match('/^[a-f0-9]{16,64}$/', $sleutel) ? $sleutel : '',
    'bedrijf' => $bedrijf, 'webadres' => $webadres, 'naam' => $naam, 'email' => $email,
    'adres' => $adres, 'postcode' => $postcode, 'plaats' => $plaats, 'btwnummer' => $btwnummer,
    'pakket' => $pakket, 'pakket_naam' => $pakket === 'anders' ? 'Andere lengte of formaten, prijs op aanvraag' : $pakketten[$pakket]['naam'] . (!empty($actienaam) ? ' (' . $actienaam . ')' : ''),
    'toepassing' => $toepassing,
    'formaten' => $formaten, 'videoprijs' => $videoprijs ?? null, 'actie' => $actienaam ?? '', 'excl' => $excl, 'incl' => $incl, 'korting' => $korting ?? null,
    'beschrijving' => $beschrijving, 'onderwerp' => $onderwerp, 'wensen' => $wensen,
    /* de video als voorbeeld gebruiken: alleen als de klant dat zelf aanvinkt */
    'promotie' => ($_POST['promotie'] ?? '') === 'ja',
    'herkomst' => herkomst_schoon((string)($_POST['herkomst'] ?? '')),
    'bestanden' => [], 'geweigerd' => [],
];
/* Meten voor advertenties: alleen als de bezoeker daar op de site toestemming voor gaf. */
if (($_POST['meten'] ?? '') === 'ja') {
    $o['meten'] = ['toestemming' => true, 'ip' => (string)($_SERVER['REMOTE_ADDR'] ?? ''), 'ua' => substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300)];
    if (preg_match('/^fb\.\d\.\d+\.[A-Za-z0-9_\-]{1,200}$/', (string)($_POST['fbc'] ?? ''))) $o['meten']['fbc'] = (string)$_POST['fbc'];
    if (preg_match('/^fb\.\d\.\d+\.\d+$/', (string)($_POST['fbp'] ?? ''))) $o['meten']['fbp'] = (string)$_POST['fbp'];
}
$o['geweigerd'] = upload_verwerk($o, $f);
if ($o['bestanden'] || $onderwerp !== '') $o['aangeleverd_op'] = date('c');
order_schrijf($o);
bestel_slot_los($slot);
$geweigerd = $o['geweigerd'];

if ($pakket === 'anders') {
    order_mails($o, false);
    $o['gemaild'] = date('c'); order_schrijf($o);
    json_uit(200, ['ok' => true, 'melding' => 'Bedankt, je aanvraag is binnen. Je ontvangt eerst een voorstel met prijs per e-mail. Geen bevestiging gezien? Kijk dan even in je spammap.', 'geweigerd' => $geweigerd]);
}

$naar = mollie_start($o);
if ($naar === '') {
    $o['betaal_fout'] = date('c'); order_schrijf($o);
    /* de klant ziet een melding; Haven Media krijgt een seintje, zodat de bestelling niet ongemerkt strandt */
    hm_mail((string)cfg('MAIL_NAAR'), 'Bestelling gestrand op de betaaldienst: ' . $o['bedrijf'] . ' (' . $id . ')',
        "Deze klant wilde bestellen, maar de betaling kon niet gestart worden. Er is niets betaald.\nNeem zelf contact op.\n\n" . order_tekst($o) . "\n\nHerkomst: " . herkomst_tekst($o['herkomst']), $o['email']);
    json_uit(502, ['fout' => 'De betaling kon niet gestart worden. Je gegevens zijn bewaard onder nummer ' . $id . '. Probeer het over een paar minuten opnieuw, of mail naar ' . cfg('MAIL_NAAR') . '.']);
}
order_schrijf($o);
json_uit(200, ['ok' => true, 'betaal' => $naar, 'geweigerd' => $geweigerd]);
