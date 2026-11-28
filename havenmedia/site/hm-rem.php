<?php
/* Rem op herhaalde pogingen. Tegen het raden van kortingscodes en tegen misbruik van het
   bestelformulier.

   Plaatsen: zet dit bestand naast korting.php en voeg in korting.php deze twee regels toe,
   direct na de regel declare(strict_types=1); (die regel moet de eerste opdracht blijven;
   staat hij er niet, dan direct na de regel met <?php):

       require_once __DIR__ . '/hm-rem.php';
       hm_rem('korting', 15, 600);

   Dat betekent: hooguit 15 pogingen per 10 minuten vanaf dezelfde verbinding. Daarna krijgt
   de bezoeker de melding "Te veel pogingen" en stopt korting.php.

   bestel.php controleert de kortingscode ook en verstuurt e-mails. Daar staat dezelfde rem,
   na de controle dat het om een verzonden formulier gaat:

       require_once __DIR__ . '/hm-rem.php';
       hm_rem('bestel', 10, 600);
       hm_rem('besteldag', 40, 86400, 'Te veel pogingen vandaag. Probeer het morgen opnieuw.');

   Wat er wordt bijgehouden: geen IP-adres, alleen een onomkeerbare code ervan, met de
   tijdstippen van de pogingen. Dat vervalt vanzelf na afloop van de periode.

   Bij een storing in dit bestand wordt de bezoeker altijd doorgelaten: de rem mag nooit
   een klant tegenhouden doordat hij zelf stuk is. */

declare(strict_types=1);

function hm_rem(string $naam, int $max, int $seconden, ?string $melding = null): void
{
    $teVeel = false;
    try {
        /* liefst buiten de webmap, naast hm-data; anders in de webmap, afgesloten met .htaccess */
        $boven = dirname(__DIR__);
        $basis = $boven . '/hm-meting';
        if (!is_dir($basis) && !(is_dir($boven . '/hm-data') && is_writable($boven) && @mkdir($basis, 0755))) {
            $basis = __DIR__ . '/hm-meting';
            if (!is_dir($basis) && @mkdir($basis, 0755)) {
                @file_put_contents($basis . '/.htaccess', "Require all denied\n");
                @file_put_contents($basis . '/index.html', '');
            }
        }
        $map = $basis . '/rem';
        if (!is_dir($map) && !@mkdir($map, 0755) && !is_dir($map)) {
            return;
        }
        /* eigen geheim per site, zodat de codes niet terug te rekenen zijn naar een adres */
        $zoutBestand = $map . '/.zout';
        $zout = is_file($zoutBestand) ? (string) @file_get_contents($zoutBestand) : '';
        if (strlen($zout) < 32) {
            $zout = bin2hex(random_bytes(32));
            @file_put_contents($zoutBestand, $zout, LOCK_EX);
        }
        $sleutel = hash('sha256', $zout . '|' . preg_replace('/[^a-z0-9]/', '', strtolower($naam)) . '|' . ($_SERVER['REMOTE_ADDR'] ?? ''));
        $nu = time();
        $f = @fopen($map . '/' . $sleutel, 'c+');
        if (!$f) {
            return;
        }
        if (flock($f, LOCK_EX)) {
            $tijden = array_values(array_filter(
                array_map('intval', explode("\n", (string) stream_get_contents($f))),
                static fn(int $t): bool => $t > $nu - $seconden
            ));
            $teVeel = count($tijden) >= $max;
            if (!$teVeel) {
                $tijden[] = $nu;
            }
            ftruncate($f, 0);
            rewind($f);
            fwrite($f, implode("\n", $tijden));
            flock($f, LOCK_UN);
        }
        fclose($f);
        /* af en toe opruimen wat ouder is dan een dag */
        if (random_int(1, 50) === 1) {
            foreach (glob($map . '/*') ?: [] as $oud) {
                if (is_file($oud) && filemtime($oud) < $nu - 86400) {
                    @unlink($oud);
                }
            }
        }
    } catch (\Throwable $e) {
        return;
    }
    if ($teVeel) {
        http_response_code(429);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        header('Retry-After: ' . $seconden);
        echo json_encode(['ok' => false, 'fout' => $melding ?? 'Te veel pogingen. Probeer het over tien minuten opnieuw.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}
