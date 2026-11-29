import type { Gemeente } from './gemeenten.js';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// De pagina met het vraagveld. 'venster' is de versie die in een app-pagina wordt ingesloten.
export function pagina(g: Gemeente, opties: { venster: boolean }): string {
  const kanaal = opties.venster ? 'venster' : 'los';
  const voorbeelden = g.voorbeelden
    .map((v) => `<button type="button" class="voorbeeld" data-vraag="${esc(v)}">${esc(v)}</button>`)
    .join('');
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(g.titel)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  :root { --kleur: ${g.kleur}; --donker: ${g.kleurDonker}; --tekst: #1a1a1a; --grijs: #666; --rand: #e5e2dc; --zacht: #fff7e8; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: 'Poppins', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: var(--tekst); background: #fff; font-size: 16px; line-height: 1.5; }
  .kop { background: var(--kleur); padding: 20px 16px 18px; }
  .kop h1 { margin: 0; font-size: 1.4rem; font-weight: 700; }
  .kop p { margin: 4px 0 0; font-size: 0.9rem; }
  main { max-width: 640px; margin: 0 auto; padding: 16px; }
  label { display: block; font-weight: 600; margin-bottom: 8px; }
  .rij { display: flex; gap: 8px; }
  input[type=text] { flex: 1; min-width: 0; font: inherit; padding: 12px 14px; border: 2px solid var(--rand); border-radius: 12px; }
  input[type=text]:focus { outline: none; border-color: var(--donker); }
  .knop { font: inherit; font-weight: 700; color: #fff; background: var(--donker); border: 0; border-radius: 12px; padding: 12px 18px; }
  .knop[disabled] { opacity: 0.6; }
  .voorbeelden { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 0; }
  .voorbeeld { font: inherit; font-size: 0.85rem; color: var(--tekst); background: var(--zacht); border: 1px solid var(--rand); border-radius: 999px; padding: 8px 12px; }
  #uit { margin-top: 18px; }
  .antwoord { background: var(--zacht); border-radius: 14px; padding: 14px 16px; }
  .fout { color: var(--donker); font-weight: 600; }
  .klein { color: var(--grijs); font-size: 0.8rem; margin-top: 18px; }
  .kaart { border: 1px solid var(--rand); border-radius: 14px; padding: 14px 16px; margin-top: 12px; }
  .kaart h2 { margin: 0; font-size: 1.05rem; font-weight: 700; }
  .lid { display: inline-block; font-size: 0.72rem; font-weight: 600; color: var(--donker); background: var(--zacht); border: 1px solid var(--kleur); border-radius: 999px; padding: 2px 9px; margin: 6px 0 0; }
  .plek { color: var(--grijs); font-size: 0.8rem; margin: 4px 0 0; }
  .kaart p { margin: 8px 0 0; font-size: 0.92rem; }
  .knoppen { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  .knoppen a { font-size: 0.88rem; font-weight: 600; text-decoration: none; color: var(--tekst); border: 1.5px solid var(--kleur); border-radius: 10px; padding: 8px 12px; }
  .doorsturen { margin-top: 14px; width: 100%; }
  .uitleg { color: var(--grijs); font-size: 0.8rem; margin-top: 10px; }
  .kaart p.wanneer { font-weight: 600; }
  .kaart p.tijden { color: var(--grijs); font-size: 0.82rem; }
</style>
</head>
<body>
${opties.venster ? '' : `<div class="kop"><h1>${esc(g.titel)}</h1><p>Typ je vraag. Je krijgt antwoord uit de ${esc(g.appNaam)}.</p></div>`}
<main>
  <form id="formulier" autocomplete="off">
    <label for="vraag">${opties.venster ? esc(g.titel) + ': wat zoek je?' : 'Wat zoek je?'}</label>
    <div class="rij">
      <input id="vraag" name="vraag" type="text" maxlength="300" enterkeyhint="search" placeholder="Bijvoorbeeld: wie kan mijn cv-ketel nakijken?">
      <button id="knop" class="knop" type="submit">Vraag</button>
    </div>
  </form>
  <div class="voorbeelden">${voorbeelden}</div>
  <div id="uit" aria-live="polite"></div>
  <p class="klein">Testversie. We bewaren je vraag zonder naam of adres.</p>
</main>
<script>
(function () {
  var adres = '/api/${g.sleutel}/vraag';
  var kanaal = '${kanaal}';
  var formulier = document.getElementById('formulier');
  var veld = document.getElementById('vraag');
  var knop = document.getElementById('knop');
  var uit = document.getElementById('uit');

  function toon(klasse, tekst) {
    uit.textContent = '';
    var p = document.createElement('p');
    p.className = klasse;
    p.textContent = tekst;
    uit.appendChild(p);
  }

  function maak(soort, klasse, tekst) {
    var el = document.createElement(soort);
    if (klasse) el.className = klasse;
    if (tekst) el.textContent = tekst;
    return el;
  }

  function link(tekst, adresLink) {
    var a = maak('a', '', tekst);
    a.href = adresLink;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }

  function toonAntwoord(d) {
    uit.textContent = '';
    uit.appendChild(maak('p', 'antwoord', String(d.antwoord || '')));
    var kaarten = d.kaarten || [];
    var heeftLid = false;
    for (var i = 0; i < kaarten.length; i++) {
      var k = kaarten[i];
      var kaart = maak('div', 'kaart', '');
      kaart.appendChild(maak('h2', '', k.naam));
      if (k.lid) { heeftLid = true; kaart.appendChild(maak('span', 'lid', d.lidLabel || 'Partner')); }
      if (k.plek) kaart.appendChild(maak('div', 'plek', k.plek));
      if (k.wanneer) kaart.appendChild(maak('p', 'wanneer', k.wanneer));
      if (k.reden) kaart.appendChild(maak('p', '', k.reden));
      if (k.omschrijving) kaart.appendChild(maak('p', '', k.omschrijving.length > 180 ? k.omschrijving.slice(0, 177) + '...' : k.omschrijving));
      if (k.adres) kaart.appendChild(maak('p', '', k.adres));
      if (k.openingstijden) kaart.appendChild(maak('p', 'tijden', 'Openingstijden volgens de app: ' + k.openingstijden.split('; ').join(' · ')));
      var knoppen = maak('div', 'knoppen', '');
      if (k.telefoon) knoppen.appendChild(link('Bellen', 'tel:' + k.telefoon));
      if (k.website) knoppen.appendChild(link('Website', /^https?:/i.test(k.website) ? k.website : 'https://' + k.website));
      if (k.adres) knoppen.appendChild(link('Route', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(k.naam + ' ' + k.adres)));
      if (knoppen.childNodes.length) kaart.appendChild(knoppen);
      uit.appendChild(kaart);
    }
    if (d.doorsturen) {
      var knopDoor = maak('button', 'knop doorsturen', 'Stuur mijn vraag naar deze bedrijven');
      knopDoor.type = 'button';
      knopDoor.addEventListener('click', function () {
        knopDoor.disabled = true;
        knopDoor.textContent = 'Doorsturen komt in de volgende testversie';
      });
      uit.appendChild(knopDoor);
    }
    if (heeftLid) uit.appendChild(maak('p', 'uitleg', 'Partners van de app staan bij gelijke geschiktheid bovenaan.'));
  }

  function stuur() {
    var tekst = veld.value.replace(/\\s+/g, ' ').trim();
    if (!tekst) { veld.focus(); return; }
    knop.disabled = true;
    toon('antwoord', 'Even zoeken...');
    fetch(adres, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vraag: tekst, kanaal: kanaal })
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, d: d }; });
    }).then(function (x) {
      if (!x.ok) { toon('fout', x.d && x.d.melding ? x.d.melding : 'Dat lukte niet. Probeer het nog eens.'); return; }
      toonAntwoord(x.d);
    }).catch(function () {
      toon('fout', 'Geen verbinding. Probeer het nog eens.');
    }).then(function () {
      knop.disabled = false;
    });
  }

  formulier.addEventListener('submit', function (e) { e.preventDefault(); stuur(); });
  var knoppen = document.querySelectorAll('.voorbeeld');
  for (var i = 0; i < knoppen.length; i++) {
    knoppen[i].addEventListener('click', function () {
      veld.value = this.getAttribute('data-vraag') || '';
      stuur();
    });
  }
})();
</script>
</body>
</html>`;
}
