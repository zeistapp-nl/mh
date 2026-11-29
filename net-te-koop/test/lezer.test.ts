import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lezers } from '../src/lezers/index.js';
import { leesRobots, maakOphaler } from '../src/lezers/ophaler.js';
import { kortTekst, leesPrijs, leesStatus } from '../src/lezers/soorten.js';

// Zelfgemaakte pagina's die op een makelaarssite lijken. Er wordt niets van internet gehaald.
const lijst1 = `<html><body><div class="aanbod">
<article class="object"><a class="link" href="/woningen/slotlaan-12-zeist-1001/"><h3 class="adres">Slotlaan 12</h3></a><span class="plaats">3701 GL Zeist</span><span class="prijs">€ 595.000 k.k.</span><span class="status"></span></article>
<article class="object"><a class="link" href="/woningen/bergweg-8-zeist-1002/"><h3 class="adres">Bergweg 8</h3></a><span class="plaats">3705 AA Zeist</span><span class="prijs">€ 1.250.000 v.o.n.</span><span class="status">Verkocht onder voorbehoud</span></article>
</div><a class="volgende" href="/aanbod/?pagina=2">Volgende</a></body></html>`;
const lijst2 = `<html><body><div class="aanbod">
<article class="object"><a class="link" href="/woningen/dorpsstraat-5-austerlitz-1003/"><h3 class="adres">Dorpsstraat 5</h3></a><span class="plaats">3711 AB Austerlitz</span><span class="prijs">Prijs op aanvraag</span><span class="status">Onder bod</span></article>
</div></body></html>`;
const detail = `<html><head><meta property="og:image" content="https://kantoor.example/media/1001.jpg"></head><body><div class="omschrijving">Ruim hoekhuis met een diepe tuin op het zuiden. De woning ligt op loopafstand van het centrum en is in 2019 geheel verbouwd, met een nieuwe keuken, badkamer en vloerverwarming.</div></body></html>`;

function nepFetch(paginas: Record<string, string>, opgevraagd: string[]) {
  return (async (url: string) => {
    opgevraagd.push(url);
    const tekst = paginas[url];
    return { ok: tekst !== undefined, status: tekst === undefined ? 404 : 200, url, text: async () => tekst ?? '', headers: new Map() } as any;
  }) as any;
}

const instellingen = {
  lijsten: ['https://kantoor.example/aanbod/'],
  item: 'article.object', link: 'a.link', adres: '.adres', postcode: '.plaats', plaats: '.plaats', prijs: '.prijs', status: '.status', volgende: 'a.volgende',
  detail: { tekst: '.omschrijving', foto: 'meta[property="og:image"]' },
};

test('lezer "site": leest lijst met vervolgpagina, prijs, status en plaats', async () => {
  const opgevraagd: string[] = [];
  const ophaler = maakOphaler({
    naam: 'test', pauzeMs: 0,
    fetch: nepFetch({ 'https://kantoor.example/robots.txt': 'User-agent: *\nDisallow: /admin/', 'https://kantoor.example/aanbod/': lijst1, 'https://kantoor.example/aanbod/?pagina=2': lijst2 }, opgevraagd),
  });
  const uit = await lezers.site.lees({ id: 1, makelaar_id: 1, soort: 'site', adres: null, instellingen }, ophaler);
  assert.equal(uit.length, 3);
  assert.deepEqual(uit.map((w) => [w.adres, w.postcode, w.plaats, w.vraagprijs, w.prijsToevoeging, w.status]), [
    ['Slotlaan 12', '3701 GL', 'Zeist', 595000, 'k.k.', 'beschikbaar'],
    ['Bergweg 8', '3705 AA', 'Zeist', 1250000, 'v.o.n.', 'verkocht_ov'],
    ['Dorpsstraat 5', '3711 AB', 'Austerlitz', undefined, undefined, 'onder_bod'],
  ]);
  assert.equal(uit[0].url, 'https://kantoor.example/woningen/slotlaan-12-zeist-1001/');
  assert.equal(uit[0].tekst, undefined, 'zonder metDetail worden geen woningpagina\'s opgehaald');
  assert.equal(opgevraagd.filter((u) => u.includes('/woningen/')).length, 0);
});

test('lezer "site" bij een partner: korte tekst en foto van de woningpagina, alleen voor wat te koop staat', async () => {
  const opgevraagd: string[] = [];
  const ophaler = maakOphaler({
    naam: 'test', pauzeMs: 0,
    fetch: nepFetch({ 'https://kantoor.example/aanbod/': lijst1, 'https://kantoor.example/aanbod/?pagina=2': lijst2, 'https://kantoor.example/woningen/slotlaan-12-zeist-1001/': detail, 'https://kantoor.example/woningen/dorpsstraat-5-austerlitz-1003/': detail }, opgevraagd),
  });
  const uit = await lezers.site.lees({ id: 1, makelaar_id: 1, soort: 'site', adres: null, instellingen: { ...instellingen, metDetail: true } }, ophaler);
  assert.equal(uit[0].fotoUrl, 'https://kantoor.example/media/1001.jpg');
  assert.ok(uit[0].tekst!.startsWith('Ruim hoekhuis met een diepe tuin op het zuiden.') && uit[0].tekst!.length <= 161, 'korte beschrijving van hooguit ongeveer 160 tekens');
  assert.equal(uit[1].tekst, undefined, 'verkochte woning: geen woningpagina opgehaald');
  assert.ok(!opgevraagd.includes('https://kantoor.example/woningen/bergweg-8-zeist-1002/'));
});

test('robots.txt wordt gevolgd en er is een plafond per ronde', async () => {
  const opgevraagd: string[] = [];
  const ophaler = maakOphaler({ naam: 'test', pauzeMs: 0, maxPaginas: 3, fetch: nepFetch({ 'https://kantoor.example/robots.txt': 'User-agent: *\nDisallow: /aanbod/', 'https://kantoor.example/vrij': 'ok' }, opgevraagd) });
  await assert.rejects(ophaler.pagina('https://kantoor.example/aanbod/'), /robots\.txt sluit/);
  assert.equal((await ophaler.pagina('https://kantoor.example/vrij')).tekst, 'ok');
  await ophaler.pagina('https://kantoor.example/vrij');
  await assert.rejects(ophaler.pagina('https://kantoor.example/vrij'), /plafond van 3/);
  assert.deepEqual(leesRobots('User-agent: Googlebot\nDisallow: /a\n\nUser-agent: *\nDisallow: /b\nDisallow:\n'), ['/b', '']);
});

test('prijs, status en korte tekst', () => {
  assert.deepEqual(leesPrijs('Vraagprijs € 1.095.000,- k.k.'), { bedrag: 1095000, toevoeging: 'k.k.' });
  assert.deepEqual(leesPrijs('Prijs op aanvraag'), { bedrag: undefined, toevoeging: undefined });
  assert.equal(leesStatus('VERKOCHT o.v.'), 'verkocht_ov');
  assert.equal(leesStatus('Verkocht'), 'verkocht');
  assert.equal(leesStatus('Nieuw in verkoop'), 'beschikbaar');
  assert.ok(kortTekst('a '.repeat(200))!.length <= 161);
});
