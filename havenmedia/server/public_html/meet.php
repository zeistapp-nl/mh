<?php
/* Anonieme telling voor havenmedia.nl.

   Wat dit doet: elke keer dat de pagina een gebeurtenis meldt (bezoek, video afgespeeld,
   tarieven bekeken, klik op een bestelknop, pakket gekozen, bestelstap bereikt, formulier
   verstuurd, klik op WhatsApp) komt er één regel bij in hm-meting/JJJJ-MM.csv. De server
   voegt zelf een regel toe bij een bevestigde betaling en bij aangeleverd materiaal.

   Wat dit niet doet: geen cookies, geen IP-adres, geen browserkenmerken, geen gegevens
   uit het bestelformulier. Een regel is niet naar een persoon te herleiden.

   Kolommen: datum; uur; gebeurtenis; detail; utm_source; utm_medium; utm_campaign; utm_content;
             utm_term; variant; waarde
   (regels van voor december 2026 hebben alleen de eerste acht kolommen)

   Aankopen tellen: een aankoop telt alleen als de betaaldienst de betaling heeft bevestigd.
   Dat gebeurt op de server, in order_afronden() in hm-data/lib.php, en maar een keer per bestelling.
   De waarde is het bedrag exclusief btw, in hele euro's.

   De map hm-meting wordt bij de eerste regel aangemaakt. Staat er naast de webmap een map
   hm-data, dan komt hm-meting daar ook naast te staan en is hij van buitenaf niet bereikbaar.
   Anders komt hij in de webmap en wordt hij met .htaccess afgesloten. */

declare(strict_types=1);

const HM_MEET_BROWSER = ['bezoek', 'video', 'tarieven', 'voorbeeldknop', 'bestelknop', 'pakket', 'stap2', 'verstuurd', 'aanvraag', 'whatsapp', 'toestemming'];
const HM_MEET_SERVER = ['aankoop', 'aangeleverd'];
const HM_MEET_MAX_BYTES = 5 * 1024 * 1024;   // per maandbestand, als rem op misbruik

function hm_meet_schoon($waarde): string
{
    $tekst = preg_replace('/[^\p{L}\p{N} ._\-]/u', '', (string) $waarde) ?? '';
    /* een waarde begint altijd met een letter of cijfer, zodat een rekenblad hem nooit als formule leest */
    $tekst = ltrim($tekst, " ._-");
    return mb_substr(trim($tekst), 0, 60);
}

function hm_meet_map(): string
{
    $boven = dirname(__DIR__);
    $buiten = $boven . '/hm-meting';
    if (is_dir($buiten) || (is_dir($boven . '/hm-data') && is_writable($boven) && @mkdir($buiten, 0755))) {
        return $buiten;
    }
    $binnen = __DIR__ . '/hm-meting';
    if (!is_dir($binnen) && @mkdir($binnen, 0755)) {
        @file_put_contents($binnen . '/.htaccess', "Require all denied\n");
        @file_put_contents($binnen . '/index.html', '');
    }
    return $binnen;
}

function hm_meet(string $gebeurtenis, string $detail = '', array $utm = [], string $variant = '', string $waarde = ''): bool
{
    if (!in_array($gebeurtenis, HM_MEET_BROWSER, true) && !in_array($gebeurtenis, HM_MEET_SERVER, true)) {
        return false;
    }
    $map = hm_meet_map();
    if (!is_dir($map)) {
        return false;
    }
    $bestand = $map . '/' . date('Y-m') . '.csv';
    if (is_file($bestand) && filesize($bestand) > HM_MEET_MAX_BYTES) {
        return false;
    }
    $regel = [
        date('Y-m-d'),
        date('H'),
        $gebeurtenis,
        hm_meet_schoon($detail),
        hm_meet_schoon($utm['utm_source'] ?? ''),
        hm_meet_schoon($utm['utm_medium'] ?? ''),
        hm_meet_schoon($utm['utm_campaign'] ?? ''),
        hm_meet_schoon($utm['utm_content'] ?? ''),
        hm_meet_schoon($utm['utm_term'] ?? ''),
        hm_meet_schoon($variant),
        hm_meet_schoon($waarde),
    ];
    $f = @fopen($bestand, 'ab');
    if (!$f) {
        return false;
    }
    $ok = false;
    if (flock($f, LOCK_EX)) {
        $ok = fputcsv($f, $regel, ';', '"', '') !== false;
        flock($f, LOCK_UN);
    }
    fclose($f);
    return $ok;
}

/* Alleen als dit bestand rechtstreeks wordt aangeroepen door de pagina. */
if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex');

    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        http_response_code(405);
        exit;
    }
    /* alleen meldingen van de eigen site: de browser moet zeggen dat het verzoek van deze site komt */
    $eigen = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '');
    $herkomst = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
    if ($herkomst === '' || parse_url($herkomst, PHP_URL_HOST) !== $eigen) {
        http_response_code(204);
        exit;
    }
    /* zoekmachines en controleprogramma's tellen niet mee */
    $ua = $_SERVER['HTTP_USER_AGENT'] ?? '';
    if ($ua === '' || preg_match('/bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|headless|lighthouse/i', $ua)) {
        http_response_code(204);
        exit;
    }
    $gebeurtenis = (string) ($_POST['e'] ?? '');
    if (in_array($gebeurtenis, HM_MEET_BROWSER, true)) {
        hm_meet($gebeurtenis, (string) ($_POST['d'] ?? ''), $_POST, (string) ($_POST['v'] ?? ''));
    }
    http_response_code(204);
}
