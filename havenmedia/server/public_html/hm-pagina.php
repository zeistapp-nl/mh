<?php
/* Gedeelde opmaak voor de pagina's na het bestellen (bedankt, aanleveren). Zelfde letters en vorm als de homepage. */
declare(strict_types=1);

function hm_e(string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }

function hm_pagina_kop(string $titel, string $extra_kop = ''): void {
    header('X-Robots-Tag: noindex');
    header('Cache-Control: no-store');
    ?><!DOCTYPE html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title><?= hm_e($titel) ?> | Haven Media</title>
<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png?v=2">
<link rel="icon" type="image/png" sizes="192x192" href="favicon.png?v=2">
<style>
@font-face{font-family:"Newsreader";src:url(fonts/newsreader.woff2) format("woff2");font-weight:200 800;font-display:swap}
@font-face{font-family:"Hanken Grotesk";src:url(fonts/hanken-grotesk.woff2) format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box;margin:0}
:root{--inkt:#0B2545;--zacht:#44536B;--licht:#E9C96B;--fout:#A3301B;--goed:#1F6B3A;--lijn:rgba(11,37,69,.2)}
body{min-height:100vh;display:grid;place-items:center;padding:24px;background:#fff linear-gradient(104deg,#fff 0 56%,#E9C96B 56% 100%);color:var(--zacht);font:17.5px/1.62 "Hanken Grotesk",system-ui,sans-serif;font-optical-sizing:auto;-webkit-font-smoothing:antialiased}
main{background:#fff;border:1.5px solid var(--inkt);padding:44px 40px 40px;max-width:600px;width:100%}
main.breed{max-width:720px}
.logo{height:36px;width:auto;margin-bottom:30px;display:block}
h1{font:560 clamp(30px,6vw,38px)/1.1 "Newsreader",Georgia,serif;letter-spacing:-.02em;color:var(--inkt);margin-bottom:16px;text-wrap:balance}
h2{font:520 23px/1.2 "Newsreader",Georgia,serif;letter-spacing:-.01em;color:var(--inkt);margin:26px 0 8px}
p{margin-bottom:12px;overflow-wrap:anywhere}
a{color:var(--inkt);text-underline-offset:4px}
.nr{font-size:15px;font-weight:600;color:var(--inkt);margin-top:22px;padding-top:14px;border-top:1px solid var(--lijn)}
.btn{display:inline-block;margin-top:8px;background:var(--licht);color:var(--inkt);border:1.5px solid var(--inkt);border-radius:0;text-decoration:none;font:600 16.5px/1.2 "Hanken Grotesk",system-ui,sans-serif;padding:15px 26px;cursor:pointer}
.btn:hover{background:var(--inkt);color:var(--licht)}
.btn.open{background:#fff}
.btn:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid var(--inkt);outline-offset:3px}
.btn[disabled]{opacity:.6;cursor:default}
.stap{margin-top:22px;padding:20px 22px;border:1.5px solid var(--inkt);background:#F8EDCD}
.stap h2{margin-top:0}
.klein{font-size:15px;line-height:1.5}
.rij{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;margin-top:14px}
label.veld{display:block;margin-top:18px}
label.veld>span{display:block;font:600 16px/1.3 "Hanken Grotesk",system-ui,sans-serif;color:var(--inkt);margin-bottom:6px}
label.veld small{font-weight:400;color:var(--zacht)}
input[type=text],textarea{width:100%;border:1.5px solid var(--inkt);border-radius:0;background:#fff;color:var(--inkt);font:400 16.5px/1.4 "Hanken Grotesk",system-ui,sans-serif;padding:12px 14px}
textarea{min-height:120px;resize:vertical}
.vink{display:grid;grid-template-columns:26px 1fr;gap:10px;margin-top:16px;font-size:15px;line-height:1.5;color:var(--inkt)}
.vink input{width:22px;height:22px;margin-top:1px;accent-color:var(--inkt)}
.sleep{margin-top:6px;border:1.5px dashed var(--inkt);padding:18px}
.lijst{list-style:none;padding:0;margin:10px 0 0;font-size:15px;color:var(--inkt)}
.lijst li{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-top:1px solid var(--lijn)}
.melding{margin-top:14px;font-weight:600}
.melding.fout{color:var(--fout)}.melding.goed{color:var(--goed)}
[aria-invalid="true"]{border-color:var(--fout)!important;box-shadow:inset 3px 0 0 var(--fout)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (max-width:520px){body{padding:16px}main{padding:30px 22px 28px}}
</style><?= $extra_kop ?></head><body><?php
}

function hm_pagina_voet(): void {
    ?></body></html>
<?php
}
