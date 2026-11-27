// Maakt de vier typografische proefpagina's uit één sjabloon.
// Gebruik: node bouw.mjs
// Teksten, kleuren, beelden en indeling zijn in alle varianten gelijk (proef.css).
// Per variant verschillen alleen de lettertypen en hun afstelling.

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const hier = dirname(fileURLToPath(import.meta.url));

const face = (naam, bestand, gewicht, stijl = "normal") =>
  `@font-face{font-family:"${naam}";src:url(../fonts/${bestand}) format("woff2");font-weight:${gewicht};font-style:${stijl};font-display:swap}`;

const varianten = [
  {
    nr: 1,
    naam: "Bricolage Grotesque + Source Sans 3",
    fonts: [face("Bricolage Grotesque", "bricolage-grotesque.woff2", "200 800"), face("Source Sans 3", "source-sans-3.woff2", "200 900")],
    css: `
  --f-kop:"Bricolage Grotesque",system-ui,sans-serif; --f-tekst:"Source Sans 3",system-ui,sans-serif; --f-knop:"Source Sans 3",system-ui,sans-serif;
  --h1:clamp(35px,4.55vw,62px); --h1-gewicht:660; --h1-gewicht-licht:340; --h1-spatie:-.024em; --h1-lh:1.05;
  --h2:clamp(30px,3.1vw,42px); --h2-gewicht:640; --h2-spatie:-.02em; --h2-lh:1.1;
  --h3:clamp(22px,1.8vw,25px); --h3-gewicht:640; --h3-spatie:-.012em;
  --tekst:19px; --tekst-lh:1.58; --lead:clamp(19.5px,1.6vw,22px); --lead-lh:1.5;
  --knop:18px; --knop-gewicht:600; --knop-spatie:0; --nav:17px; --nav-gewicht:500;
  --klein:16px; --feit:20px; --prijs:clamp(34px,3.2vw,44px);`,
  },
  {
    nr: 2,
    naam: "Newsreader + Hanken Grotesk",
    fonts: [face("Newsreader", "newsreader.woff2", "200 800"), face("Hanken Grotesk", "hanken-grotesk.woff2", "100 900")],
    css: `
  --f-kop:"Newsreader",Georgia,serif; --f-tekst:"Hanken Grotesk",system-ui,sans-serif; --f-knop:"Hanken Grotesk",system-ui,sans-serif;
  --h1:clamp(37px,4.9vw,67px); --h1-gewicht:560; --h1-gewicht-licht:360; --h1-spatie:-.022em; --h1-lh:1.04;
  --h2:clamp(32px,3.4vw,45px); --h2-gewicht:460; --h2-spatie:-.018em; --h2-lh:1.1;
  --h3:clamp(23px,1.9vw,26px); --h3-gewicht:520; --h3-spatie:-.01em;
  --tekst:17.5px; --tekst-lh:1.62; --lead:clamp(18.5px,1.5vw,20.5px); --lead-lh:1.55;
  --knop:16.5px; --knop-gewicht:600; --knop-spatie:0; --nav:16px; --nav-gewicht:500;
  --klein:15px; --feit:21px; --prijs:clamp(36px,3.4vw,48px);`,
  },
  {
    nr: 3,
    naam: "Instrument Sans + Source Serif 4",
    fonts: [face("Instrument Sans", "instrument-sans.woff2", "400 700"), face("Source Serif 4", "source-serif-4.woff2", "200 900")],
    css: `
  --f-kop:"Instrument Sans",system-ui,sans-serif; --f-tekst:"Source Serif 4",Georgia,serif; --f-knop:"Instrument Sans",system-ui,sans-serif;
  --h1:clamp(34px,4.4vw,60px); --h1-gewicht:660; --h1-gewicht-licht:400; --h1-spatie:-.032em; --h1-lh:1.06;
  --h2:clamp(29px,3vw,41px); --h2-gewicht:620; --h2-spatie:-.026em; --h2-lh:1.12;
  --h3:clamp(21px,1.75vw,24px); --h3-gewicht:620; --h3-spatie:-.018em;
  --tekst:18.5px; --tekst-lh:1.62; --lead:clamp(19.5px,1.6vw,21.5px); --lead-lh:1.52;
  --knop:16.5px; --knop-gewicht:600; --knop-spatie:-.005em; --nav:16px; --nav-gewicht:500;
  --klein:15px; --feit:19px; --prijs:clamp(33px,3.1vw,43px);`,
  },
  {
    nr: 4,
    naam: "Schibsted Grotesk + Karla",
    fonts: [face("Schibsted Grotesk", "schibsted-grotesk.woff2", "400 900"), face("Karla", "karla.woff2", "200 800")],
    css: `
  --f-kop:"Schibsted Grotesk",system-ui,sans-serif; --f-tekst:"Karla",system-ui,sans-serif; --f-knop:"Karla",system-ui,sans-serif;
  --h1:clamp(34px,4.4vw,60px); --h1-gewicht:700; --h1-gewicht-licht:400; --h1-spatie:-.026em; --h1-lh:1.06;
  --h2:clamp(29px,3vw,41px); --h2-gewicht:680; --h2-spatie:-.022em; --h2-lh:1.12;
  --h3:clamp(21px,1.75vw,24px); --h3-gewicht:680; --h3-spatie:-.014em;
  --tekst:18px; --tekst-lh:1.6; --lead:clamp(19px,1.55vw,21px); --lead-lh:1.52;
  --knop:17px; --knop-gewicht:650; --knop-spatie:-.005em; --nav:16.5px; --nav-gewicht:500;
  --klein:15.5px; --feit:19px; --prijs:clamp(33px,3.1vw,43px);`,
  },
];

const pagina = (v) => `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Proef ${v.nr}: ${v.naam} | Haven Media</title>
<link rel="stylesheet" href="proef.css">
<style>
${v.fonts.join("\n")}
:root{${v.css}
}
</style>
</head>
<body>
<div class="proeflabel"><div class="maat"><span>Proef ${v.nr} van 4</span><span>${v.naam}</span></div></div>

<header class="kop">
  <div class="maat">
    <a class="merk" href="#"><img src="../media/logo.png" alt="Haven Media" width="283" height="42"></a>
    <nav aria-label="Hoofdmenu">
      <a href="#">Voorbeelden</a>
      <a href="#">Toepassingen</a>
      <a href="#">Tarieven</a>
      <a href="#">Zo werkt het</a>
      <a class="knop klein" href="#">Bestel je video</a>
    </nav>
  </div>
</header>

<main>
<section class="opening">
  <div class="maat">
    <div class="opening-tekst">
      <p class="aanhef">Marketingvideo's voor ondernemers</p>
      <h1><span class="vraag">Iets te vertellen over je bedrijf?</span> <span class="antwoord">Wij maken er een video van.</span></h1>
      <p class="lead">Een nieuwe aanbieding, een vacature of een evenement. Jij stuurt je foto's en video's, wij schrijven de tekst en maken er een marketingvideo van die bij je bedrijf past.</p>
      <div class="acties">
        <a class="knop" href="#">Bestel je video</a>
        <a class="tekstlink" href="#">Bekijk eerst voorbeelden</a>
      </div>
    </div>
    <figure class="opening-beeld">
      <div class="straal" aria-hidden="true"></div>
      <div class="films">
        <div class="film film-feed"><img src="../media/feed.jpg" alt="Beeld uit de video voor Sinterfair Zeist" width="864" height="1080"><span class="speel" aria-hidden="true"></span></div>
        <div class="film film-liggend"><img src="../media/muziekwinkel.jpg" alt="Beeld uit de video voor Muziekwinkel Zeist" width="1280" height="720"></div>
      </div>
      <figcaption>Sinterfair Zeist, evenementenvideo van 27 seconden. Links: Muziekwinkel Zeist, 22 seconden.</figcaption>
    </figure>
    <dl class="feiten">
      <div><dt>vaste prijs, excl. btw</dt><dd>Vanaf € 149</dd></div>
      <div><dt>wij werken met jouw beeld</dt><dd>Geen draaidag</dd></div>
      <div><dt>van bestelling tot video</dt><dd>2 tot 3 werkdagen</dd></div>
    </dl>
  </div>
</section>

<section class="toepassingen">
  <div class="maat">
    <div class="inleiding">
      <h2>Wat wil jij onder de aandacht brengen?</h2>
      <p>Je zoekt geen video van dertig seconden. Je wilt dat mensen weten van je actie, je vacature of je open dag. Vertel waar het over gaat, dan maken wij de video.</p>
    </div>
    <ul class="rijen">
      <li>
        <h3>Actievideo</h3>
        <div><p>Een aanbieding of seizoensactie die mensen deze week nog moeten zien. Voor Instagram, Facebook en je nieuwsbrief.</p><span class="past">Past in <b>15 of 30 seconden</b></span></div>
      </li>
      <li>
        <h3>Vacaturevideo</h3>
        <div><p>Laat zien wie je zoekt en hoe het is om bij je te werken. Voor je vacaturepagina, LinkedIn en vacaturesites.</p><span class="past">Past in <b>30 seconden</b></span></div>
      </li>
      <li>
        <h3>Evenementen&shy;video</h3>
        <div><p>Kondig je open dag, proeverij of braderie aan, met datum, plek en wat er te doen is.</p><span class="past">Past in <b>15 of 30 seconden</b></span></div>
      </li>
      <li>
        <h3>Productvideo</h3>
        <div><p>Een nieuw product of een nieuwe dienst in beeld, zodat klanten meteen begrijpen wat ze eraan hebben.</p><span class="past">Past in <b>30 of 60 seconden</b></span></div>
      </li>
    </ul>
  </div>
</section>

<section class="tarieven">
  <div class="maat">
    <div class="inleiding">
      <h2>Drie vaste tarieven</h2>
      <p>Je betaalt per video. Geen offerte, geen abonnement en geen verrassingen achteraf.</p>
      <a class="knop" href="#">Bestel je video</a>
    </div>
    <ul class="kaart">
      <li>
        <h3>15 seconden</h3>
        <p>Eén boodschap: een actie, een aankondiging of een advertentie.</p>
        <span class="prijs">€ 149</span>
      </li>
      <li class="aanbevolen">
        <h3>30 seconden<span class="keuze">Onze aanrader</span></h3>
        <p>Past bij de meeste marketingvideo's: actie, vacature, product of kennismaking.</p>
        <span class="prijs">€ 199</span>
      </li>
      <li>
        <h3>60 seconden</h3>
        <p>Meer ruimte voor uitleg, je team of een rondgang door de zaak.</p>
        <span class="prijs">€ 299</span>
      </li>
    </ul>
    <p class="voetnoot">Prijzen per video in één beeldformaat, exclusief btw en inclusief één correctieronde. Dezelfde video in een extra beeldformaat: € 49.</p>
  </div>
</section>
</main>
</body>
</html>
`;

for (const v of varianten) {
  writeFileSync(join(hier, `variant-${v.nr}.html`), pagina(v));
  console.log(`variant-${v.nr}.html  ${v.naam}`);
}
