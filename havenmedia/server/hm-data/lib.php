<?php
/* Gedeelde functies voor het bestelformulier van Haven Media. */
declare(strict_types=1);

date_default_timezone_set('Europe/Amsterdam');
define('HM_DATA', __DIR__);
define('HM_ORDERS', HM_DATA . '/orders');
$GLOBALS['HM'] = require HM_DATA . '/config.php';
foreach (['wefact-config.php', 'config.lokaal.php'] as $extra) {
    if (is_file(HM_DATA . '/' . $extra)) $GLOBALS['HM'] = array_merge($GLOBALS['HM'], require HM_DATA . '/' . $extra);
}

function cfg(string $k) { return $GLOBALS['HM'][$k] ?? null; }

function json_uit(int $code, array $data): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function euro(float $bedrag): string { return '€ ' . number_format($bedrag, 2, ',', '.'); }

function ini_bytes(string $v): int {
    $v = trim($v); if ($v === '') return 0;
    $n = (float)$v;
    switch (strtolower(substr($v, -1))) { case 'g': $n *= 1024; case 'm': $n *= 1024; case 'k': $n *= 1024; }
    return (int)$n;
}

function order_id_ok(string $id): bool { return (bool)preg_match('/^HM-[0-9]{6}-[A-F0-9]{6}$/', $id); }
function order_dir(string $id): string { return HM_ORDERS . '/' . $id; }

function order_lees(string $id): ?array {
    if (!order_id_ok($id)) return null;
    $f = order_dir($id) . '/order.json';
    if (!is_file($f)) return null;
    $o = json_decode((string)file_get_contents($f), true);
    return is_array($o) ? $o : null;
}

function order_schrijf(array $o): void {
    $f = order_dir($o['id']) . '/order.json';
    file_put_contents($f, json_encode($o, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
    @chmod($f, 0600);
}

/* Aanroep van de Mollie API zonder externe bibliotheek. */
function mollie(string $methode, string $pad, ?array $body = null): array {
    $basis = cfg('MOLLIE_API') ?: 'https://api.mollie.com/v2';
    $ch = curl_init($basis . $pad);
    $kop = ['Authorization: Bearer ' . cfg('MOLLIE_KEY'), 'Accept: application/json'];
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_CUSTOMREQUEST => $methode]);
    if ($body !== null) {
        $kop[] = 'Content-Type: application/json';
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
    curl_setopt($ch, CURLOPT_HTTPHEADER, $kop);
    $antwoord = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $fout = curl_error($ch);
    curl_close($ch);
    $data = is_string($antwoord) ? json_decode($antwoord, true) : null;
    if ($code < 200 || $code >= 300 || !is_array($data)) {
        error_log('Mollie fout ' . $code . ' ' . $fout . ' ' . (is_string($antwoord) ? substr($antwoord, 0, 300) : ''));
        return ['_fout' => true, '_code' => $code];
    }
    return $data;
}

function hm_mail(string $naar, string $onderwerp, string $tekst, ?string $antwoord_aan = null): bool {
    $van = (string)cfg('MAIL_VAN');
    $kop = [
        'From: Haven Media <' . $van . '>',
        'Reply-To: ' . ($antwoord_aan ?: $van),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ];
    if (cfg('MAIL_LOG')) {   /* alleen voor lokaal testen */
        file_put_contents((string)cfg('MAIL_LOG'), "AAN: $naar\nONDERWERP: $onderwerp\n$tekst\n-----\n", FILE_APPEND);
        return true;
    }
    return @mail($naar, '=?UTF-8?B?' . base64_encode($onderwerp) . '?=', $tekst, implode("\r\n", $kop), '-f' . $van);
}

/* Aanroep van de WeFact API (formulier-POST, antwoord in JSON). */
function wefact(string $controller, string $actie, array $params = []): array {
    $params = ['api_key' => cfg('WEFACT_KEY'), 'controller' => $controller, 'action' => $actie] + $params;
    $ch = curl_init(cfg('WEFACT_API') ?: 'https://api.mijnwefact.nl/v2/');
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query($params), CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4]);
    $antwoord = curl_exec($ch); $fout = curl_error($ch); curl_close($ch);
    $data = is_string($antwoord) ? json_decode($antwoord, true) : null;
    if (!is_array($data)) return ['status' => 'error', 'errors' => [$fout ?: 'Geen geldig antwoord van WeFact']];
    return $data;
}

/* Maakt klant (indien nieuw) en conceptfactuur aan in WeFact. Geeft altijd een melding terug. */
function order_factuur(array $o): array {
    $log = function (string $t) use ($o) { file_put_contents(HM_DATA . '/wefact.log', date('c') . ' ' . $o['id'] . ' ' . $t . "\n", FILE_APPEND | LOCK_EX); };
    $fouten = fn(array $r): string => implode('; ', array_map('strval', (array)($r['errors'] ?? ['onbekende fout'])));

    /* Bestaande klant zoeken op e-mailadres */
    $code = '';
    $z = wefact('debtor', 'list', ['searchat' => 'EmailAddress', 'searchfor' => $o['email']]);
    if (($z['status'] ?? '') === 'success') {
        foreach ((array)($z['debtors'] ?? []) as $d) {
            if (strcasecmp((string)($d['EmailAddress'] ?? ''), $o['email']) === 0) { $code = (string)$d['DebtorCode']; break; }
        }
    } else { $log('zoeken mislukt: ' . $fouten($z)); return ['ok' => false, 'melding' => 'factuur NIET aangemaakt (' . $fouten($z) . '). Maak hem handmatig aan.']; }

    if ($code === '') {
        $n = wefact('debtor', 'add', array_filter([
            'CompanyName' => $o['bedrijf'], 'SurName' => $o['naam'], 'Address' => $o['adres'], 'ZipCode' => $o['postcode'],
            'City' => $o['plaats'], 'Country' => 'NL', 'EmailAddress' => $o['email'], 'TaxNumber' => $o['btwnummer'] ?? '',
        ], fn($v) => $v !== ''));
        if (($n['status'] ?? '') !== 'success') { $log('klant mislukt: ' . $fouten($n)); return ['ok' => false, 'melding' => 'factuur NIET aangemaakt, klant aanmaken mislukt (' . $fouten($n) . '). Maak hem handmatig aan.']; }
        $code = (string)$n['debtor']['DebtorCode'];
    }

    $pk = cfg('PAKKETTEN')[$o['pakket']];
    $btw = (string)cfg('WEFACT_BTWCODE');
    $regel = fn(string $tekst, float $prijs): array => array_filter(['Description' => $tekst, 'Number' => 1, 'PriceExcl' => number_format($prijs, 2, '.', ''), 'TaxCode' => $btw], fn($v) => $v !== '');
    $regels = [$regel('Bedrijfsvideo ' . $pk['naam'] . (!empty($o['actie']) ? ' (' . $o['actie'] . ')' : '') . ', formaat ' . $o['formaten'][0], (float)($o['videoprijs'] ?? $pk['prijs']))];
    foreach (array_slice($o['formaten'], 1) as $f) $regels[] = $regel('Extra formaat ' . $f, (float)cfg('EXTRA_FORMAAT'));
    if (!empty($o['korting'])) $regels[] = $regel('Korting ' . $o['korting']['code'] . ' (' . $o['korting']['label'] . ')', -(float)$o['korting']['bedrag']);

    $f = wefact('invoice', 'add', [
        'DebtorCode' => $code, 'ReferenceNumber' => $o['id'],
        'Comment' => 'Online bestelling ' . $o['id'] . ', betaald via Mollie (' . ($o['mollie_id'] ?? '') . ') op ' . date('d-m-Y') . ': ' . euro($o['incl']) . ' incl. btw',
        'InvoiceLines' => $regels,
    ]);
    if (($f['status'] ?? '') !== 'success') { $log('factuur mislukt: ' . $fouten($f)); return ['ok' => false, 'klant' => $code, 'melding' => 'factuur NIET aangemaakt (' . $fouten($f) . '). Klant ' . $code . ' staat er wel in.']; }
    $nr = (string)($f['invoice']['InvoiceCode'] ?? '');
    $log('concept ' . $nr . ' voor ' . $code);
    return ['ok' => true, 'klant' => $code, 'factuur' => $nr,
            'melding' => 'conceptfactuur ' . $nr . ' staat klaar voor klant ' . $code . '. Controleer, verstuur en markeer als betaald in WeFact.'];
}

/* ---------- Tijdelijke actieprijs (hm-data/actie.php) ---------- */
/* Geeft ['pakket','prijs','tot','naam'] zolang de actie loopt, anders null. */
function actie(): ?array {
    $f = HM_DATA . '/actie.php';
    $a = is_file($f) ? require $f : null;
    if (!is_array($a) || empty($a['actief']) || empty($a['pakket']) || empty($a['tot'])) return null;
    if (date('Y-m-d') > (string)$a['tot']) return null;
    return $a;
}
function videoprijs(string $pakket): float {
    $a = actie();
    if ($a && $a['pakket'] === $pakket) return (float)$a['prijs'];
    return (float)(cfg('PAKKETTEN')[$pakket]['prijs'] ?? 0);
}

/* ---------- Kortingscodes ---------- */
function korting_lijst(): array {
    $f = HM_DATA . '/kortingscodes.php';
    $l = is_file($f) ? require $f : [];
    $uit = [];
    foreach ((array)$l as $k => $v) $uit[strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)$k))] = (array)$v;
    return $uit;
}
function korting_gebruik(): array {
    $f = HM_DATA . '/kortingsgebruik.json';
    $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : [];
    return is_array($d) ? $d : [];
}
/* Geeft ['ok'=>true, 'code', 'type', 'waarde', 'label'] of ['ok'=>false, 'fout'] */
function korting_zoek(string $invoer): array {
    $code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $invoer) ?? '');
    if ($code === '') return ['ok' => false, 'fout' => 'Vul een kortingscode in.'];
    $c = korting_lijst()[$code] ?? null;
    if (!$c || empty($c['actief'])) return ['ok' => false, 'fout' => 'Deze kortingscode bestaat niet of is niet meer geldig.'];
    if (!empty($c['tot']) && date('Y-m-d') > (string)$c['tot']) return ['ok' => false, 'fout' => 'Deze kortingscode is verlopen.'];
    if (!empty($c['max']) && (int)(korting_gebruik()[$code] ?? 0) >= (int)$c['max']) return ['ok' => false, 'fout' => 'Deze kortingscode is op.'];
    $type = ($c['type'] ?? '') === 'bedrag' ? 'bedrag' : 'procent';
    $waarde = max(0, (float)($c['waarde'] ?? 0));
    if ($waarde <= 0) return ['ok' => false, 'fout' => 'Deze kortingscode is niet geldig.'];
    $label = $type === 'procent' ? rtrim(rtrim(number_format($waarde, 2, ',', ''), '0'), ',') . '% korting' : euro($waarde) . ' korting';
    return ['ok' => true, 'code' => $code, 'type' => $type, 'waarde' => $waarde, 'label' => $label];
}
/* Korting in euro's excl. btw op een subtotaal. Laat altijd minstens 1 euro over. */
function korting_bedrag(array $k, float $subtotaal): float {
    $b = $k['type'] === 'procent' ? round($subtotaal * $k['waarde'] / 100, 2) : (float)$k['waarde'];
    return max(0.0, min($b, $subtotaal - 1));
}
function korting_tel(string $code): void {
    $f = HM_DATA . '/kortingsgebruik.json';
    $h = fopen($f, 'c+'); if (!$h) return;
    flock($h, LOCK_EX);
    $d = json_decode((string)stream_get_contents($h), true); if (!is_array($d)) $d = [];
    $d[$code] = (int)($d[$code] ?? 0) + 1;
    ftruncate($h, 0); rewind($h); fwrite($h, json_encode($d, JSON_PRETTY_PRINT));
    flock($h, LOCK_UN); fclose($h); @chmod($f, 0600);
}

function schoon(string $v, int $max): string {
    $v = trim(str_replace(["\r\n", "\r"], "\n", $v));
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $v) ?? '';
    return mb_substr($v, 0, $max);
}
function regel(string $v, int $max): string { return schoon(str_replace("\n", ' ', $v), $max); }

function order_tekst(array $o): string {
    $r = [];
    $r[] = 'Bestelnummer: ' . $o['id'];
    $r[] = 'Bedrijf:      ' . $o['bedrijf'];
    $r[] = 'Webadres:     ' . ($o['webadres'] ?: '-');
    $r[] = 'Naam:         ' . $o['naam'];
    $r[] = 'E-mail:       ' . $o['email'];
    $r[] = 'Factuuradres: ' . $o['adres'] . ', ' . $o['postcode'] . ' ' . $o['plaats'];
    if (!empty($o['btwnummer'])) $r[] = 'Btw-nummer:   ' . $o['btwnummer'];
    $r[] = 'Pakket:       ' . $o['pakket_naam'];
    $r[] = 'Formaten:     ' . implode(', ', $o['formaten']);
    if ($o['pakket'] !== 'anders') {
        if (!empty($o['korting'])) $r[] = 'Kortingscode: ' . $o['korting']['code'] . ' (' . $o['korting']['label'] . ', - ' . euro($o['korting']['bedrag']) . ' excl. btw)';
        $r[] = 'Bedrag:       ' . euro($o['excl']) . ' excl. btw, ' . euro($o['incl']) . ' incl. btw';
    }
    $r[] = 'Promotie:     ' . ($o['promotie'] ? 'ja, video mag als voorbeeld gebruikt worden' : 'nee');
    $r[] = '';
    $r[] = 'Over het bedrijf:';
    $r[] = $o['beschrijving'];
    $r[] = '';
    $r[] = 'Waar de video over moet gaan:';
    $r[] = $o['onderwerp'];
    return implode("\n", $r);
}

/* Verwerkt een bestelling zodra de betaling binnen is. Mag vaker aangeroepen worden. */
function order_afronden(string $id): ?array {
    $slot = fopen(order_dir($id) . '/.slot', 'c');
    if (!$slot) return null;
    flock($slot, LOCK_EX);
    $o = order_lees($id);
    if ($o && $o['status'] !== 'betaald' && !empty($o['mollie_id'])) {
        $p = mollie('GET', '/payments/' . rawurlencode($o['mollie_id']));
        if (empty($p['_fout'])) {
            $o['mollie_status'] = (string)($p['status'] ?? '');
            if ($o['mollie_status'] === 'paid') { $o['status'] = 'betaald'; $o['betaald_op'] = date('c'); }
            elseif (in_array($o['mollie_status'], ['canceled', 'expired', 'failed'], true)) { $o['status'] = 'niet_betaald'; }
            order_schrijf($o);
        }
    }
    if ($o && $o['status'] === 'betaald' && !empty($o['korting']) && empty($o['korting_geteld'])) {
        korting_tel($o['korting']['code']);
        $o['korting_geteld'] = date('c');
        order_schrijf($o);
    }
    if ($o && $o['status'] === 'betaald' && empty($o['wefact']) && (string)cfg('WEFACT_KEY') !== '') {
        $o['wefact'] = order_factuur($o);
        order_schrijf($o);
    }
    if ($o && $o['status'] === 'betaald' && empty($o['gemaild'])) {
        order_mails($o, true);
        $o['gemaild'] = date('c');
        order_schrijf($o);
    }
    flock($slot, LOCK_UN); fclose($slot);
    return $o;
}

function order_mails(array $o, bool $betaald): void {
    $links = [];
    foreach ($o['bestanden'] as $i => $b) {
        $links[] = '- ' . $b['naam'] . ' (' . number_format($b['bytes'] / 1048576, 1, ',', '.') . ' MB)' . "\n  "
                 . cfg('SITE_URL') . '/download.php?o=' . $o['id'] . '&t=' . $o['token'] . '&f=' . $i;
    }
    $kop = $betaald ? 'Nieuwe betaalde bestelling' : 'Nieuwe aanvraag op maat (nog geen betaling)';
    $tekst = $kop . "\n\n" . order_tekst($o) . "\n\n"
           . ($links ? "Aangeleverde bestanden (" . count($links) . "):\n" . implode("\n", $links) : 'Geen bestanden aangeleverd.')
           . (!empty($o['geweigerd']) ? "\n\nNiet opgeslagen (verkeerd type of mislukt): " . implode(', ', $o['geweigerd']) : '')
           . (!empty($o['wefact']) ? "\n\nWeFact: " . $o['wefact']['melding'] : '')
           . "\n\nDe bestanden worden " . cfg('BEWAAR_DAGEN') . " dagen na de bestelling automatisch gewist.";
    hm_mail((string)cfg('MAIL_NAAR'), $kop . ': ' . $o['bedrijf'] . ' (' . $o['id'] . ')', $tekst, $o['email']);

    if ($betaald) {
        $klant = "Beste " . $o['naam'] . ",\n\nBedankt voor je bestelling bij Haven Media. Je betaling is binnen.\n"
               . "Je ontvangt je video binnen 2 tot 3 werkdagen per e-mail. Eén correctieronde is inbegrepen.\n\n"
               . order_tekst($o) . "\n\nAangeleverde bestanden: " . count($o['bestanden'])
               . "\n\nVragen of nog iets vergeten? Beantwoord deze mail.\n\nHaven Media\n" . cfg('SITE_URL');
        hm_mail($o['email'], 'Je bestelling bij Haven Media (' . $o['id'] . ')', $klant);
    } else {
        $klant = "Beste " . $o['naam'] . ",\n\nBedankt voor je aanvraag bij Haven Media. Je ontvangt eerst een voorstel met prijs per e-mail.\n\n"
               . order_tekst($o) . "\n\nHaven Media\n" . cfg('SITE_URL');
        hm_mail($o['email'], 'Je aanvraag bij Haven Media (' . $o['id'] . ')', $klant);
    }
}
