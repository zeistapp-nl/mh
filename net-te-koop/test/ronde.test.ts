import assert from 'node:assert/strict';
import { test } from 'node:test';
import { haalOverzicht } from '../src/overzicht.js';
import { draaiRonde } from '../src/ronde.js';
import { nepOphaler, nepPdok, sluitAan, testDb, woning, zetAanbod } from './hulp.js';

const dag = (n: number, uur = 6) => new Date(Date.UTC(2026, 10, n, uur - 1, 0, 0)); // november 2026, Nederlandse tijd
const ronde = (db: any, gemeenten: any, nu: Date) => draaiRonde(db, gemeenten, { nu, ophaler: nepOphaler, pdok: nepPdok });

test('zonder toestemming wordt niets uitgelezen of getoond', async () => {
  const { db, zeist, gemeenten } = await testDb();
  await sluitAan(db, 'Molenbeek Makelaars', { woningen: [woning(1)], zonderToestemming: true });
  const uit = await ronde(db, gemeenten, dag(2));
  assert.equal(uit[0].overgeslagen, 'geen geldige toestemming');
  assert.equal((await db.query('select 1 from woning')).rows.length, 0);
  assert.equal((await haalOverzicht(db, zeist, dag(2, 9))).nieuw.length, 0);
  await db.sluit();
});

test('bestaand aanbod van een net aangesloten kantoor telt niet als nieuw; daarna wel', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { bronId } = await sluitAan(db, 'Molenbeek Makelaars', { woningen: [woning(1), woning(2)] });
  await ronde(db, gemeenten, dag(2));
  let o = await haalOverzicht(db, zeist, dag(2, 9));
  assert.equal(o.nieuw.length, 0, 'basisaanbod is niet nieuw');
  assert.deepEqual(o.kantoren.map((k) => k.naam), ['Molenbeek Makelaars']);

  await zetAanbod(db, bronId, [woning(1), woning(2), woning(3, { postcode: '3711 AB', plaats: 'Austerlitz' })]);
  const uit = await ronde(db, gemeenten, dag(3));
  assert.equal(uit[0].nieuw, 1);
  o = await haalOverzicht(db, zeist, dag(3, 9));
  assert.equal(o.nieuw.length, 1);
  assert.equal(o.nieuw[0].straat, 'Teststraat');
  assert.equal(o.nieuw[0].gebiedSleutel, 'austerlitz');
  assert.equal(o.gebieden.find((x) => x.sleutel === 'austerlitz')!.aantal, 1);
  assert.equal((await haalOverzicht(db, zeist, dag(3, 9), 'centrum')).nieuw.length, 0, 'filter op gebied');

  // Na zeven dagen is de woning niet meer nieuw.
  await ronde(db, gemeenten, dag(11));
  assert.equal((await haalOverzicht(db, zeist, dag(11, 9))).nieuw.length, 0);
  await db.sluit();
});

test('een recente aanmelddatum uit de bron telt ook bij de eerste ronde', async () => {
  const { db, zeist, gemeenten } = await testDb();
  await sluitAan(db, 'Van Pas Makelaars', { woningen: [woning(1, { aangemeldOp: '2026-11-01' }), woning(2, { aangemeldOp: '2026-09-01' })] });
  await ronde(db, gemeenten, dag(2));
  const o = await haalOverzicht(db, zeist, dag(2, 9));
  assert.deepEqual(o.nieuw.map((w) => w.huisnummer), ['1']);
  await db.sluit();
});

test('verkocht staat zeven dagen, zonder foto; koop niet doorgegaan telt niet opnieuw als nieuw', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { bronId } = await sluitAan(db, 'Patist Makelaardij', {
    onderdelen: { aanbod: true, foto_tekst: true },
    woningen: [woning(1, { tekst: 'Ruime tussenwoning.', fotoUrl: 'https://kantoor.example/f1.jpg' })],
  });
  await ronde(db, gemeenten, dag(2));
  await zetAanbod(db, bronId, [woning(1, { tekst: 'Ruime tussenwoning.', fotoUrl: 'https://kantoor.example/f1.jpg' }), woning(2, { tekst: 'Hoekhuis.', fotoUrl: 'https://kantoor.example/f2.jpg' })]);
  await ronde(db, gemeenten, dag(3));
  let o = await haalOverzicht(db, zeist, dag(3, 9));
  assert.equal(o.nieuw.length, 1);
  assert.equal(o.nieuw[0].partner, true);
  assert.equal(o.nieuw[0].tekst, 'Hoekhuis.');
  assert.ok(o.nieuw[0].fotoId, 'partner krijgt een foto');

  await zetAanbod(db, bronId, [woning(1), woning(2, { status: 'verkocht_ov' })]);
  const uit = await ronde(db, gemeenten, dag(5));
  assert.equal(uit[0].verkocht, 1);
  o = await haalOverzicht(db, zeist, dag(5, 9));
  assert.equal(o.nieuw.length, 0);
  assert.equal(o.verkocht.length, 1);
  assert.equal(o.verkocht[0].fotoId, null, 'foto weg bij verkoop');
  assert.equal((await db.query('select 1 from foto')).rows.length, 1, 'alleen de foto van de woning die nog te koop staat');

  // Koop gaat niet door.
  await zetAanbod(db, bronId, [woning(1), woning(2)]);
  await ronde(db, gemeenten, dag(6));
  o = await haalOverzicht(db, zeist, dag(6, 9));
  assert.equal(o.verkocht.length, 0);
  assert.equal(o.nieuw.length, 1, 'nog binnen zeven dagen na aanmelding, dus nog nieuw');

  await zetAanbod(db, bronId, [woning(1), woning(2, { status: 'verkocht' })]);
  await ronde(db, gemeenten, dag(7));
  assert.equal((await haalOverzicht(db, zeist, dag(7, 9))).verkocht.length, 1);
  await ronde(db, gemeenten, dag(15));
  assert.equal((await haalOverzicht(db, zeist, dag(15, 9))).verkocht.length, 0, 'na zeven dagen weg');
  await db.sluit();
});

test('niet-leden: geen tekst en geen foto opgeslagen', async () => {
  const { db, gemeenten } = await testDb();
  const { bronId } = await sluitAan(db, 'Molenbeek Makelaars', { onderdelen: { aanbod: true, foto_tekst: true }, woningen: [] });
  await ronde(db, gemeenten, dag(2));
  await zetAanbod(db, bronId, [woning(1, { tekst: 'Tekst van het kantoor', fotoUrl: 'https://kantoor.example/f.jpg' })]);
  await ronde(db, gemeenten, dag(3));
  const w = (await db.query<any>('select tekst, foto_id from woning')).rows[0];
  assert.equal(w.tekst, null);
  assert.equal(w.foto_id, null);
  await db.sluit();
});

test('uit de bron verdwenen is dezelfde dag weg en telt niet als verkocht', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { bronId } = await sluitAan(db, 'Molenbeek Makelaars', { woningen: [woning(1)] });
  await ronde(db, gemeenten, dag(2));
  await zetAanbod(db, bronId, [woning(1), woning(2)]);
  await ronde(db, gemeenten, dag(3));
  assert.equal((await haalOverzicht(db, zeist, dag(3, 9))).nieuw.length, 1);
  await zetAanbod(db, bronId, [woning(1)]);
  const uit = await ronde(db, gemeenten, dag(4));
  assert.equal(uit[0].verdwenen, 1);
  const o = await haalOverzicht(db, zeist, dag(4, 9));
  assert.equal(o.nieuw.length, 0);
  assert.equal(o.verkocht.length, 0);
  await db.sluit();
});

test('plotseling nul woningen is een storing; na twee dagen stilte is het kantoor verborgen', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { bronId } = await sluitAan(db, 'Molenbeek Makelaars', { woningen: [woning(1), woning(2), woning(3)] });
  await ronde(db, gemeenten, dag(2));
  await zetAanbod(db, bronId, [woning(1), woning(2), woning(3), woning(4)]);
  await ronde(db, gemeenten, dag(3));
  await zetAanbod(db, bronId, []);
  let uit = await ronde(db, gemeenten, dag(4));
  assert.equal(uit[0].gelukt, false);
  assert.match(uit[0].fout!, /plotseling nul/);
  assert.equal((await db.query("select 1 from woning where status = 'verdwenen'")).rows.length, 0, 'niets als verdwenen gemarkeerd');
  assert.equal((await haalOverzicht(db, zeist, dag(4, 9))).nieuw.length, 1, 'laatste goede gegevens blijven nog staan');

  uit = await ronde(db, gemeenten, dag(5));
  uit = await ronde(db, gemeenten, dag(6));
  const o = await haalOverzicht(db, zeist, dag(6, 9));
  assert.equal(o.nieuw.length, 0, 'kantoor verborgen na twee dagen zonder geslaagde ronde');
  assert.equal(o.kantoren.length, 0);
  const m = await db.query<any>('select tekst from melding where afgehandeld_op is null');
  assert.equal(m.rows.length, 1);
  assert.match(m.rows[0].tekst, /Molenbeek Makelaars/);

  await zetAanbod(db, bronId, [woning(1), woning(2), woning(3), woning(4)]);
  await ronde(db, gemeenten, dag(7));
  assert.equal((await haalOverzicht(db, zeist, dag(7, 9))).kantoren.length, 1, 'na herstel weer zichtbaar');
  assert.equal((await db.query('select 1 from melding where afgehandeld_op is null')).rows.length, 0);
  await db.sluit();
});

test('ingetrokken toestemming: direct niets meer te zien', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { bronId, makelaarId } = await sluitAan(db, 'Molenbeek Makelaars', { woningen: [] });
  await ronde(db, gemeenten, dag(2));
  await zetAanbod(db, bronId, [woning(1)]);
  await ronde(db, gemeenten, dag(3));
  assert.equal((await haalOverzicht(db, zeist, dag(3, 9))).nieuw.length, 1);
  await db.query('update toestemming set ingetrokken_op = now() where makelaar_id = $1', [makelaarId]);
  assert.equal((await haalOverzicht(db, zeist, dag(3, 10))).nieuw.length, 0);
  const uit = await ronde(db, gemeenten, dag(4));
  assert.equal(uit[0].overgeslagen, 'geen geldige toestemming');
  await db.sluit();
});
