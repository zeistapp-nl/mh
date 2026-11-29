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
  .aanvraag { border: 2px solid var(--kleur); border-radius: 14px; padding: 14px 16px; margin-top: 14px; }
  .aanvraag h2 { margin: 0 0 4px; font-size: 1.05rem; }
  .veld { margin-top: 12px; font-weight: 600; font-size: 0.92rem; }
  .veld input, .veld textarea { display: block; width: 100%; font: inherit; font-weight: 400; padding: 10px 12px; border: 2px solid var(--rand); border-radius: 10px; margin-top: 4px; }
  .veld textarea { min-height: 80px; }
  .veld.weg { position: absolute; left: -9999px; height: 0; overflow: hidden; }
  .vink { display: flex; gap: 10px; align-items: flex-start; font-weight: 400; font-size: 0.92rem; margin-top: 12px; }
  .vink input { width: 22px; height: 22px; flex: none; margin: 2px 0 0; }
  .waarschuwing { background: var(--zacht); border-radius: 10px; padding: 10px 12px; font-size: 0.88rem; margin-top: 12px; }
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
  var basis = '/api/${g.sleutel}';
  var adres = basis + '/vraag';
  var laatsteVraag = '';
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

  function link(tekst, adresLink, kaartId, soort) {
    var a = maak('a', '', tekst);
    a.href = adresLink;
    a.target = '_blank';
    a.rel = 'noopener';
    if (kaartId && soort) {
      a.addEventListener('click', function () {
        try {
          fetch(basis + '/klik', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: kaartId, soort: soort, kanaal: kanaal }) });
        } catch (e) { /* tellen mag nooit de knop tegenhouden */ }
      });
    }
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
      if (k.telefoon) knoppen.appendChild(link('Bellen', 'tel:' + k.telefoon, k.id, 'bellen'));
      if (k.website) knoppen.appendChild(link('Website', /^https?:/i.test(k.website) ? k.website : 'https://' + k.website, k.id, 'website'));
      if (k.adres) knoppen.appendChild(link('Route', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(k.soort === 'activiteit' ? k.adres : k.naam + ' ' + k.adres), k.id, 'route'));
      if (knoppen.childNodes.length) kaart.appendChild(knoppen);
      uit.appendChild(kaart);
    }
    if (d.doorsturen) {
      var partners = [];
      for (var j = 0; j < kaarten.length; j++) { if (kaarten[j].lid) partners.push(kaarten[j]); }
      var knopDoor = maak('button', 'knop doorsturen', partners.length === 1 ? 'Stuur mijn vraag naar ' + partners[0].naam : 'Stuur mijn vraag naar deze bedrijven');
      knopDoor.type = 'button';
      knopDoor.addEventListener('click', function () {
        knopDoor.style.display = 'none';
        toonFormulier(d, partners);
      });
      uit.appendChild(knopDoor);
    }
    if (heeftLid) uit.appendChild(maak('p', 'uitleg', 'Partners van de app staan bij gelijke geschiktheid bovenaan.'));
  }

  function veldRij(tekst, soort, naam, max) {
    var l = maak('label', 'veld', tekst);
    var i = document.createElement(soort === 'textarea' ? 'textarea' : 'input');
    if (soort !== 'textarea') i.type = soort;
    i.name = naam;
    i.maxLength = max;
    l.appendChild(i);
    return { rij: l, veld: i };
  }

  function vink(tekst, aan) {
    var l = maak('label', 'vink', '');
    var i = document.createElement('input');
    i.type = 'checkbox';
    i.checked = !!aan;
    l.appendChild(i);
    l.appendChild(maak('span', '', tekst));
    return { rij: l, veld: i };
  }

  // Het formulier om de vraag door te sturen. Alleen partners staan erin.
  function toonFormulier(d, partners) {
    var f = maak('form', 'aanvraag', '');
    f.autocomplete = 'on';
    f.appendChild(maak('h2', '', 'Stuur je vraag door'));
    f.appendChild(maak('p', 'uitleg', 'Je vraag: ' + laatsteVraag));
    var keuzes = [];
    for (var i = 0; i < partners.length; i++) {
      var v = vink(partners[i].naam, true);
      v.veld.value = partners[i].id;
      keuzes.push(v.veld);
      f.appendChild(v.rij);
    }
    var naam = veldRij('Je naam', 'text', 'naam', 80);
    var mail = veldRij('Je e-mailadres', 'email', 'email', 160);
    var tel = veldRij('Of je telefoonnummer', 'tel', 'telefoon', 30);
    var extra = veldRij('Wil je nog iets toevoegen? (hoeft niet)', 'textarea', 'toelichting', 600);
    f.appendChild(naam.rij); f.appendChild(mail.rij); f.appendChild(tel.rij); f.appendChild(extra.rij);
    var val = veldRij('Website', 'text', 'website', 100);
    val.rij.className = 'veld weg';
    val.veld.tabIndex = -1;
    val.veld.autocomplete = 'off';
    f.appendChild(val.rij);
    var zorgVink = null;
    if (d.zorg) {
      f.appendChild(maak('p', 'waarschuwing', 'Let op: zet geen medische gegevens in je bericht als dat niet nodig is. Bij spoed bel je de huisarts of 112.'));
      zorgVink = vink('Ik geef toestemming om wat ik hier over mijn gezondheid schrijf te sturen naar de gekozen zorgverlener.', false);
      f.appendChild(zorgVink.rij);
    }
    var ok = vink('Ik geef toestemming om mijn vraag, naam en contactgegevens te sturen naar de aangevinkte bedrijven. Zij mogen mij hierover benaderen.', false);
    f.appendChild(ok.rij);
    f.appendChild(maak('p', 'uitleg', 'We bewaren je gegevens ${g.bewaarDagen} dagen en gebruiken ze alleen hiervoor. Je kunt ze daarna zelf laten wissen. Vragen: ${esc(g.privacyAdres)}.'));
    var melding = maak('p', 'fout', '');
    f.appendChild(melding);
    var verstuur = maak('button', 'knop doorsturen', 'Verstuur');
    verstuur.type = 'submit';
    f.appendChild(verstuur);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var gekozen = [];
      for (var i = 0; i < keuzes.length; i++) { if (keuzes[i].checked) gekozen.push(keuzes[i].value); }
      melding.textContent = '';
      verstuur.disabled = true;
      fetch(basis + '/aanvraag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vraag: laatsteVraag, naam: naam.veld.value, email: mail.veld.value, telefoon: tel.veld.value, toelichting: extra.veld.value,
          bedrijven: gekozen, toestemming: ok.veld.checked, zorg_toestemming: zorgVink ? zorgVink.veld.checked : false, website: val.veld.value, kanaal: kanaal })
      }).then(function (r) {
        return r.json().then(function (x) { return { ok: r.ok, d: x }; });
      }).then(function (x) {
        if (!x.ok) { melding.textContent = x.d && x.d.melding ? x.d.melding : 'Dat lukte niet. Probeer het nog eens.'; verstuur.disabled = false; return; }
        f.textContent = '';
        f.appendChild(maak('p', 'antwoord', x.d.melding || 'Je vraag is verstuurd.'));
        if (x.d.bedrijven && x.d.bedrijven.length) f.appendChild(maak('p', 'uitleg', 'Verstuurd naar: ' + x.d.bedrijven.join(', ') + '. Reageren ze niet, dan krijg je na twee dagen een bericht als je een e-mailadres hebt ingevuld.'));
        if (x.d.verwijderlink) {
          var p = maak('p', 'uitleg', 'Wil je je gegevens laten wissen? ');
          p.appendChild(link('Verwijder mijn aanvraag', x.d.verwijderlink));
          f.appendChild(p);
        }
      }).catch(function () {
        melding.textContent = 'Geen verbinding. Probeer het nog eens.';
        verstuur.disabled = false;
      });
    });
    uit.appendChild(f);
    naam.veld.focus();
  }

  function stuur() {
    var tekst = veld.value.replace(/\\s+/g, ' ').trim();
    if (!tekst) { veld.focus(); return; }
    knop.disabled = true;
    laatsteVraag = tekst;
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
