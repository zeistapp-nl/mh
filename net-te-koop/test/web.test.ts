import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leesInstellingen } from '../src/instellingen.js';
import { draaiRonde } from '../src/ronde.js';
import { maakApp } from '../src/web.js';
import { nepOphaler, nepPdok, sluitAan, testDb, woning, zetAanbod } from './hulp.js';

const inst = leesInstellingen({ BASIS_URL: 'https://test.example', BEHEER_TOKEN: 'beheer-geheim', TAKEN_TOKEN: 'taken-geheim', GEHEIM: 'x' } as any);
const dag = (n: number, uur = 6) => new Date(Date.UTC(2026, 10, n, uur - 1, 0, 0));
const mens = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' };
const formulier = (velden: Record<string, string>) => ({
  headers: { ...mens, 'content-type': 'application/x-www-form-urlencoded' },
  payload: new URLSearchParams(velden).toString(),
});

async function metAanbod() {
  const basis = await testDb();
  const { db, gemeenten } = basis;
  const patist = await sluitAan(db, 'Patist Makelaardij', { onderdelen: { aanbod: true, foto_tekst: true }, aanvraagEmail: 'aanvragen@patist.example', woningen: [] });
  const molenbeek = await sluitAan(db, 'Molenbeek Makelaars', { woningen: [] });
  await draaiRonde(db, gemeenten, { nu: dag(2), ophaler: nepOphaler, pdok: nepPdok });
  await zetAanbod(db, patist.bronId, [woning(1, { adres: 'Slotlaan 12', tekst: 'Ruim hoekhuis met tuin.', fotoUrl: 'https://kantoor.example/f.jpg', vraagprijs: 595000 })]);
  await zetAanbod(db, molenbeek.bronId, [
    woning(2, { adres: 'Dorpsstraat 5', postcode: '3711 AB', plaats: 'Austerlitz', vraagprijs: 450000 }),
    woning(3, { adres: 'Bergweg 8', postcode: '3705 AA' }),
  ]);
  await draaiRonde(db, gemeenten, { nu: dag(3), ophaler: nepOphaler, pdok: nepPdok });
  await zetAanbod(db, molenbeek.bronId, [woning(2, { adres: 'Dorpsstraat 5', postcode: '3711 AB', plaats: 'Austerlitz', vraagprijs: 450000 }), woning(3, { adres: 'Bergweg 8', postcode: '3705 AA', status: 'verkocht_ov' })]);
  await draaiRonde(db, gemeenten, { nu: dag(4), ophaler: nepOphaler, pdok: nepPdok });
  const app = await maakApp({ db, inst, nu: () => dag(4, 12), pdok: nepPdok });
  return { ...basis, app, patist, molenbeek };
}

test('leeg overzicht: eerlijke melding, niet vindbaar, geen knop voor waardebepaling', async () => {
  const { db } = await testDb();
  const app = await maakApp({ db, inst, nu: () => dag(4, 12) });
  const r = await app.inject({ url: '/', headers: mens });
  assert.equal(r.statusCode, 200);
  assert.match(r.body, /Nog geen kantoren aangesloten/);
  assert.match(String(r.headers['x-robots-tag']), /noindex/);
  assert.ok(!r.body.includes('Wat is mijn huis waard?'));
  assert.equal((await app.inject({ url: '/health' })).json().ok, true);
  await app.close();
  await db.sluit();
});

test('overzicht: partner met foto en beschrijving, niet-lid alleen titel met korte tekst, verkocht zonder link', async () => {
  const { db, app } = await metAanbod();
  const r = await app.inject({ url: '/', headers: mens });
  const b = r.body;
  assert.match(b, /Aanbod van 2 van de ± 20 kantoren: Molenbeek Makelaars en Patist Makelaardij\. Bijgewerkt vandaag 06:00\./);
  // Partner
  assert.match(b, /<li class="kaart">[\s\S]*Slotlaan 12 · Zeist-Centrum[\s\S]*€ 595\.000 k\.k\.[\s\S]*Ruim hoekhuis met tuin\.[\s\S]*Partner[\s\S]*Bezichtiging aanvragen/);
  assert.match(b, /<img class="foto" src="\/foto\/\d+"/);
  // Niet-lid: prijs staat in de korte tekst, niet in de titel
  assert.match(b, /<a class="titel" href="\/w\/\d+" rel="nofollow noopener">Dorpsstraat 5 · Austerlitz<\/a><p>Te koop voor € 450\.000 k\.k\. bij Molenbeek Makelaars\. Sinds gisteren\.<\/p>/);
  // Verkocht: geen link, geen prijs
  assert.match(b, /<span class="titel">Bergweg 8 · Zeist-Noord<\/span><p>Verkocht onder voorbehoud via Molenbeek Makelaars, vandaag\.<\/p>/);
  assert.match(b, /Wat is mijn huis waard\?/);
  // Filter
  const f = await app.inject({ url: '/?gebied=austerlitz', headers: mens });
  assert.ok(f.body.includes('Dorpsstraat 5') && !f.body.includes('Slotlaan 12'));
  assert.match((await app.inject({ url: '/?gebied=bosch-en-duin', headers: mens })).body, /Deze week niets nieuws in Bosch en Duin/);

  // Tellen: mensen wel, robots niet
  await app.inject({ url: '/', headers: { 'user-agent': 'Googlebot/2.1' } });
  const t = await db.query<any>("select sum(aantal)::int as n, count(*)::int as rijen from telling where soort = 'weergave'");
  assert.equal(t.rows[0].rijen, 3);
  assert.equal(t.rows[0].n, 3 + 1, 'eerste bezoek telt drie woningen, het gefilterde bezoek één');
  await app.close();
  await db.sluit();
});

test('doorklik gaat naar de site van de makelaar en wordt geteld', async () => {
  const { db, app } = await metAanbod();
  const id = (await db.query<any>("select id from woning where straat = 'Dorpsstraat'")).rows[0].id;
  const r = await app.inject({ url: `/w/${id}`, headers: mens });
  assert.equal(r.statusCode, 302);
  assert.equal(r.headers.location, 'https://kantoor.example/woning/2');
  assert.equal((await db.query<any>("select aantal from telling where soort = 'doorklik' and woning_id = $1", [id])).rows[0].aantal, 1);
  assert.equal((await app.inject({ url: '/w/99999', headers: mens })).statusCode, 404);
  await app.close();
  await db.sluit();
});

test('waardebepaling: toestemming met naam van de makelaar is verplicht; aanvraag komt bij de makelaar', async () => {
  const { db, app } = await metAanbod();
  const leeg = await app.inject({ url: '/waardebepaling', headers: mens });
  assert.match(leeg.body, /Ik wil dat Patist Makelaardij contact met mij opneemt over een waardebepaling van mijn woning\./);
  assert.ok(!/name="toestemming"[^>]*checked/.test(leeg.body), 'vakje staat niet vooraf aan');

  const fout = await app.inject({ method: 'POST', url: '/waardebepaling', ...formulier({ postcode: '3701AA', huisnummer: '12', naam: 'Jan Jansen', telefoon: '0612345678', makelaar: '1' }) });
  assert.equal(fout.statusCode, 422);
  assert.match(fout.body, /Zonder dat mogen wij je gegevens niet doorsturen/);
  assert.equal((await db.query('select 1 from aanvraag')).rows.length, 0);

  const buiten = await app.inject({ method: 'POST', url: '/waardebepaling', ...formulier({ postcode: '1011AB', huisnummer: '1', naam: 'Jan Jansen', telefoon: '0612345678', makelaar: '1', toestemming: 'ja' }) });
  assert.match(buiten.body, /vinden wij niet in de gemeente Zeist/);

  const goed = await app.inject({ method: 'POST', url: '/waardebepaling', ...formulier({ postcode: '3701 aa', huisnummer: '12', naam: 'Jan Jansen', telefoon: '0612345678', email: 'jan@voorbeeld.example', makelaar: '1', toestemming: 'ja' }) });
  assert.equal(goed.statusCode, 200);
  assert.match(goed.body, /Patist Makelaardij neemt contact met je op/);
  const a = (await db.query<any>('select * from aanvraag')).rows[0];
  assert.equal(a.gebied_id, 'zeist:centrum');
  assert.equal(a.postcode, '3701AA');
  assert.match(a.toestemming_tekst, /Patist Makelaardij/);

  // Robot vult het verborgen veld in: geen aanvraag.
  await app.inject({ method: 'POST', url: '/waardebepaling', ...formulier({ postcode: '3701AA', huisnummer: '1', naam: 'Bot', telefoon: '0612345678', makelaar: '1', toestemming: 'ja', website: 'http://spam.example' }) });
  assert.equal((await db.query('select 1 from aanvraag')).rows.length, 1);

  // De makelaar: link openen telt niet als bekeken, de knop wel.
  const mail = (await db.query<any>("select tekst from mail_uit where soort = 'makelaar-nieuw'")).rows[0].tekst;
  const token = mail.match(/\/a\/([\w-]+)/)[1];
  const eerste = await app.inject({ url: `/a/${token}`, headers: mens });
  assert.ok(!eerste.body.includes('Jan Jansen'));
  assert.equal((await db.query<any>('select bekeken_op from aanvraag_ontvanger')).rows[0].bekeken_op, null);
  assert.equal((await app.inject({ method: 'POST', url: `/a/${token}/bekijk`, ...formulier({}) })).statusCode, 303);
  const tweede = await app.inject({ url: `/a/${token}`, headers: mens });
  assert.match(tweede.body, /Jan Jansen[\s\S]*0612345678[\s\S]*Ik heb contact opgenomen/);
  await app.inject({ method: 'POST', url: `/a/${token}/gereageerd`, ...formulier({}) });
  assert.ok((await db.query<any>('select gereageerd_op from aanvraag_ontvanger')).rows[0].gereageerd_op);

  // De inwoner trekt de aanvraag in: gegevens weg.
  await app.inject({ method: 'POST', url: `/mijn-aanvraag/${a.inwoner_token}/intrekken`, ...formulier({}) });
  assert.equal((await db.query<any>('select naam from aanvraag')).rows[0].naam, null);
  assert.match((await app.inject({ url: `/a/${token}`, headers: mens })).body, /gegevens gewist/);
  await app.close();
  await db.sluit();
});

test('bezichtiging kan alleen bij een woning van een partner', async () => {
  const { db, app } = await metAanbod();
  const partnerWoning = (await db.query<any>("select id from woning where straat = 'Slotlaan'")).rows[0].id;
  const andere = (await db.query<any>("select id from woning where straat = 'Dorpsstraat'")).rows[0].id;
  assert.equal((await app.inject({ url: `/bezichtiging/${andere}`, headers: mens })).statusCode, 404);
  assert.match((await app.inject({ url: `/bezichtiging/${partnerWoning}`, headers: mens })).body, /bezichtiging van Slotlaan 12/);
  const r = await app.inject({ method: 'POST', url: `/bezichtiging/${partnerWoning}`, ...formulier({ naam: 'Piet', email: 'piet@voorbeeld.example', toestemming: 'ja' }) });
  assert.equal(r.statusCode, 200);
  const a = (await db.query<any>('select soort, woning_id, gebied_id from aanvraag')).rows[0];
  assert.deepEqual([a.soort, a.woning_id, a.gebied_id], ['bezichtiging', partnerWoning, 'zeist:centrum']);
  assert.match((await db.query<any>("select onderwerp from mail_uit where soort = 'makelaar-nieuw'")).rows[0].onderwerp, /bezichtiging voor Slotlaan 12/);
  await app.close();
  await db.sluit();
});

test('kantoor geeft digitaal toestemming; de bron staat daarna klaar maar nog uit', async () => {
  const { db } = await testDb();
  const app = await maakApp({ db, inst, nu: () => dag(4, 12) });
  const m = (await db.query<any>("select id, uitnodiging_token from makelaar where naam = 'Van Pas Makelaars'")).rows[0];
  const pagina = await app.inject({ url: `/aansluiten/${m.uitnodiging_token}`, headers: mens });
  assert.match(pagina.body, /Van Pas Makelaars: meedoen met Net te koop/);
  assert.ok(!pagina.body.includes('name="foto_tekst"'), 'alleen een partner krijgt het vakje voor foto en tekst');
  const fout = await app.inject({ method: 'POST', url: `/aansluiten/${m.uitnodiging_token}`, ...formulier({ naam: 'A. de Vries', email: 'a@vanpas.example', aanbod_url: 'https://vanpas.example/aanbod' }) });
  assert.equal(fout.statusCode, 422);
  const goed = await app.inject({ method: 'POST', url: `/aansluiten/${m.uitnodiging_token}`, ...formulier({ naam: 'A. de Vries', email: 'a@vanpas.example', aanbod_url: 'https://vanpas.example/aanbod', aanbod: 'ja', foto_tekst: 'ja' }) });
  assert.match(goed.body, /toestemming van Van Pas Makelaars is vastgelegd/);
  const t = (await db.query<any>('select * from toestemming where makelaar_id = $1', [m.id])).rows[0];
  const o = typeof t.onderdelen === 'string' ? JSON.parse(t.onderdelen) : t.onderdelen;
  assert.deepEqual(o, { aanbod: true, foto_tekst: false, verkoopprijs: false }, 'niet-lid kan geen foto en tekst aanzetten');
  const b = (await db.query<any>('select soort, adres, actief from bron where makelaar_id = $1', [m.id])).rows[0];
  assert.deepEqual([b.adres, b.actief], ['https://vanpas.example/aanbod', false]);
  assert.equal((await db.query("select 1 from melding where soort like 'toestemming-%'")).rows.length, 1);
  assert.equal((await app.inject({ url: '/aansluiten/onzin', headers: mens })).statusCode, 404);
  await app.close();
  await db.sluit();
});

test('beheer: alleen met sleutel, formulieren alleen met kenmerk', async () => {
  const { db, app } = await metAanbod();
  assert.equal((await app.inject({ url: '/beheer' })).statusCode, 303);
  assert.equal((await app.inject({ method: 'POST', url: '/beheer/inloggen', ...formulier({ sleutel: 'fout' }) })).statusCode, 403);
  const in1 = await app.inject({ method: 'POST', url: '/beheer/inloggen', ...formulier({ sleutel: 'beheer-geheim' }) });
  const koek = String(in1.headers['set-cookie']).split(';')[0];
  const dash = await app.inject({ url: '/beheer', headers: { cookie: koek } });
  assert.equal(dash.statusCode, 200);
  assert.match(dash.body, /Kantoren[\s\S]*Patist Makelaardij[\s\S]*Cijfers per kantoor/);
  const csrf = dash.body.match(/name="csrf" value="([^"]+)"/)![1];
  assert.equal((await app.inject({ method: 'POST', url: '/beheer/kantoor', headers: { cookie: koek, 'content-type': 'application/x-www-form-urlencoded' }, payload: 'naam=Nieuw+Kantoor' })).statusCode, 403);
  const ok = await app.inject({ method: 'POST', url: '/beheer/kantoor', headers: { cookie: koek, 'content-type': 'application/x-www-form-urlencoded' }, payload: new URLSearchParams({ naam: 'Nieuw Kantoor', csrf }).toString() });
  assert.equal(ok.statusCode, 303);
  assert.equal((await db.query("select 1 from makelaar where naam = 'Nieuw Kantoor'")).rows.length, 1);
  const csv = await app.inject({ url: '/beheer/cijfers.csv?maand=2026-11', headers: { cookie: koek } });
  assert.match(csv.body, /"kantoor";"partner"/);
  const kantoorId = (await db.query<any>("select id from makelaar where naam = 'Molenbeek Makelaars'")).rows[0].id;
  assert.equal((await app.inject({ url: `/beheer/kantoor/${kantoorId}`, headers: { cookie: koek } })).statusCode, 200);
  await app.close();
  await db.sluit();
});

test('tweede gemeente is alleen configuratie: ander webadres, andere gebieden', async () => {
  const { db } = await testDb();
  await db.query("update gemeente set hosts = '{koopwoningen.gooisemeren.example}' where id = 'gooise-meren'");
  const app = await maakApp({ db, inst, nu: () => dag(4, 12) });
  const r = await app.inject({ url: '/', headers: { ...mens, host: 'koopwoningen.gooisemeren.example' } });
  assert.match(r.body, /bij makelaars in Gooise Meren/);
  assert.match(r.body, /Bussum[\s\S]*Naarden[\s\S]*Muiden[\s\S]*Muiderberg/);
  assert.ok(!r.body.includes('Austerlitz'));
  assert.match((await app.inject({ url: '/', headers: mens })).body, /bij Zeister makelaars/);
  assert.equal((await app.inject({ url: '/api/weekregel?sleutel=fout' })).statusCode, 403);
  assert.equal((await app.inject({ url: '/api/weekregel?sleutel=taken-geheim' })).json().gemeente, 'zeist');
  await app.close();
  await db.sluit();
});

test('ingebed in de app: geen vastgeplakte knop, links openen buiten het kader, filter blijft erin', async () => {
  const { db, app } = await metAanbod();
  const r = await app.inject({ url: '/', headers: { ...mens, 'sec-fetch-dest': 'iframe' } });
  assert.ok(!r.body.includes('class="vast"'), 'geen vastgeplakte balk');
  assert.match(r.body, /<a class="knop" href="\/waardebepaling" target="_blank">Wat is mijn huis waard\?<\/a>/);
  assert.match(r.body, /<a class="titel" href="\/w\/\d+" rel="nofollow noopener" target="_blank">/);
  assert.match(r.body, /href="\/\?gebied=austerlitz&amp;ingebed=1"/);
  assert.ok(!/class="chip[^"]*"[^>]*target=/.test(r.body), 'het filter blijft in het kader');
  const los = await app.inject({ url: '/', headers: mens });
  assert.ok(los.body.includes('class="vast"') && !los.body.includes('target="_blank"'));
  assert.match((await app.inject({ url: '/?ingebed=1', headers: mens })).body, /target="_blank"/);
  await app.close();
  await db.sluit();
});

test('beheer legt toestemming vast die buiten het formulier is gegeven, met wie, hoe en door wie', async () => {
  const { db } = await testDb();
  const app = await maakApp({ db, inst, nu: () => dag(4, 12) });
  const in1 = await app.inject({ method: 'POST', url: '/beheer/inloggen', ...formulier({ sleutel: 'beheer-geheim' }) });
  const koek = String(in1.headers['set-cookie']).split(';')[0];
  const dash = await app.inject({ url: '/beheer', headers: { cookie: koek } });
  const csrf = dash.body.match(/name="csrf" value="([^"]+)"/)![1];
  const post = (url: string, velden: string) => app.inject({ method: 'POST', url, headers: { cookie: koek, 'content-type': 'application/x-www-form-urlencoded' }, payload: `${velden}&csrf=${encodeURIComponent(csrf)}` });
  const id = async (naam: string) => (await db.query<any>('select id from makelaar where naam = $1', [naam])).rows[0].id;
  const molenbeek = await id('Molenbeek Makelaars');
  const vanpas = await id('Van Pas Makelaars');
  const patist = await id('Patist Makelaardij');

  const bulk = await post('/beheer/toestemmingen', `kantoor=${molenbeek}&kantoor=${vanpas}&wijze=telefoon&toelichting=gebeld+op+29-11`);
  assert.equal(bulk.statusCode, 303);
  const rijen = (await db.query<any>('select * from toestemming order by id')).rows;
  assert.equal(rijen.length, 2);
  assert.deepEqual([rijen[0].vastgelegd_door, rijen[0].wijze, rijen[0].toelichting, rijen[0].naam_ondertekenaar], ['beheerder', 'telefoon', 'gebeld op 29-11', '(niet opgegeven)']);
  const o0 = typeof rijen[0].onderdelen === 'string' ? JSON.parse(rijen[0].onderdelen) : rijen[0].onderdelen;
  assert.deepEqual(o0, { aanbod: true, foto_tekst: false, verkoopprijs: false });
  assert.equal((await db.query<any>('select actief from bron where makelaar_id = $1', [molenbeek])).rows[0].actief, false, 'bron staat klaar maar uit');

  // Partner: foto en tekst kan alleen hier, met naam van de contactpersoon.
  await post(`/beheer/kantoor/${patist}/toestemming`, 'contact=J.+Patist&wijze=e-mail&foto_tekst=ja');
  const p = (await db.query<any>('select * from toestemming where makelaar_id = $1', [patist])).rows[0];
  const op = typeof p.onderdelen === 'string' ? JSON.parse(p.onderdelen) : p.onderdelen;
  assert.deepEqual([p.naam_ondertekenaar, p.wijze, op.foto_tekst], ['J. Patist', 'e-mail', true]);
  // Niet-lid kan foto en tekst niet aanzetten.
  await post(`/beheer/kantoor/${molenbeek}/toestemming`, 'contact=M.+Jansen&wijze=gesprek&foto_tekst=ja');
  const m2 = (await db.query<any>('select * from toestemming where makelaar_id = $1 and ingetrokken_op is null', [molenbeek])).rows;
  assert.equal(m2.length, 1, 'de eerdere toestemming is vervangen');
  const om = typeof m2[0].onderdelen === 'string' ? JSON.parse(m2[0].onderdelen) : m2[0].onderdelen;
  assert.equal(om.foto_tekst, false);
  assert.match((await app.inject({ url: `/beheer/kantoor/${molenbeek}`, headers: { cookie: koek } })).body, /vastgelegd door de beheerder \(akkoord via gesprek; contact: M\. Jansen\)/);
  await app.close();
  await db.sluit();
});
