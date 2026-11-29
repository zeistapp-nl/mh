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
      toon('antwoord', String(x.d.antwoord || ''));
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
