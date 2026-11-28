<?php
/* Eenmalige pagina voor de proefomgeving van havenmedia.nl: zet de TESTSLEUTEL van Mollie in de instellingen
   van de proef en verwijdert zichzelf daarna. Werkt alleen voor een sleutel die met test_ begint, raakt alleen
   het instellingenbestand van de proef aan en verloopt vanzelf na een uur. */
declare(strict_types=1);
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
header('Content-Type: text/html; charset=utf-8');
$doel = dirname(__DIR__) . '/hm-data/config.php';
$leeg = "'MOLLIE_KEY'    => '',";
$melding = ''; $klaar = false;
if (time() - (int)filemtime(__FILE__) > 3600) { @unlink(__FILE__); http_response_code(410); exit('Deze pagina is verlopen en verwijderd.'); }
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $k = trim((string)($_POST['sleutel'] ?? ''));
    $t = (string)@file_get_contents($doel);
    if (!preg_match('/^test_[A-Za-z0-9]{20,80}$/', $k)) {
        $melding = 'Dit is geen testsleutel. Hij begint met test_ en bevat alleen letters en cijfers. Er is niets gewijzigd.';
    } elseif (substr_count($t, $leeg) !== 1) {
        $melding = 'Er staat al een sleutel in de proef, of het bestand is anders dan verwacht. Er is niets gewijzigd.';
    } elseif (@file_put_contents($doel, str_replace($leeg, "'MOLLIE_KEY'    => '" . $k . "',", $t), LOCK_EX) === false) {
        $melding = 'Opslaan is niet gelukt. Er is niets gewijzigd.';
    } else {
        if (function_exists('opcache_invalidate')) @opcache_invalidate($doel, true);
        $klaar = true; @unlink(__FILE__);
    }
}
?><!DOCTYPE html>
<html lang='nl'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width, initial-scale=1'>
<meta name='robots' content='noindex'><title>Testsleutel voor de proef | Haven Media</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#F5F1E8;color:#44536B;font:17px/1.6 system-ui,sans-serif}
main{background:#fff;border:1.5px solid #0B2545;padding:34px 32px;max-width:560px;width:100%;box-sizing:border-box}
h1{margin:0 0 12px;color:#0B2545;font:600 28px/1.15 Georgia,serif}
p{margin:0 0 12px}label{display:block;margin-top:18px;font-weight:600;color:#0B2545}
input{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:13px 14px;border:1.5px solid #0B2545;font:16px/1.3 ui-monospace,Menlo,Consolas,monospace;color:#0B2545}
button{margin-top:18px;padding:15px 26px;background:#E9C96B;color:#0B2545;border:1.5px solid #0B2545;font:600 16.5px/1.2 system-ui,sans-serif;cursor:pointer}
.fout{color:#A3301B;font-weight:600}.goed{color:#1F6B3A;font-weight:600}.klein{font-size:15px}
</style></head><body><main>
<?php if ($klaar): ?>
<h1>Opgeslagen</h1>
<p class='goed'>De testsleutel staat in de proefomgeving.</p>
<p>Deze pagina heeft zichzelf verwijderd. Je kunt dit tabblad sluiten en in de chat laten weten dat het gelukt is.</p>
<?php else: ?>
<h1>Testsleutel voor de proef</h1>
<p>Plak hier de <b>Test API-key</b> die Mollie je net liet zien. Hij begint met <b>test_</b>.</p>
<p class='klein'>De sleutel gaat rechtstreeks van jouw browser naar je eigen server. Hij komt alleen in de proefomgeving, niet op de echte site. Een live-sleutel wordt geweigerd.</p>
<?php if ($melding !== ''): ?><p class='fout' role='alert'><?= htmlspecialchars($melding, ENT_QUOTES, 'UTF-8') ?></p><?php endif; ?>
<form method='post' autocomplete='off'>
<label for='sleutel'>Test API-key</label>
<input id='sleutel' name='sleutel' type='text' required autocomplete='off' autocapitalize='off' spellcheck='false' placeholder='test_...'>
<button type='submit'>Opslaan</button>
</form>
<?php endif; ?>
</main></body></html>
