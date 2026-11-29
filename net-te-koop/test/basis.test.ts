import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kiesGebied, pdokUrl, splitsAdres } from '../src/gebied.js';
import { kiesGemeente } from '../src/gemeente.js';
import { werkdagenTussen } from '../src/tijd.js';
import { testDb } from './hulp.js';

test('database, gemeenten en kantoren worden aangemaakt', async () => {
  const { db, zeist, gemeenten } = await testDb();
  assert.equal(gemeenten.length, 2);
  assert.equal(zeist.instellingen.gebieden.length, 8);
  const k = await db.query<any>("select naam, partner_tot from makelaar where gemeente_id = 'zeist' order by id");
  assert.equal(k.rows.length, 13);
  assert.equal(k.rows[0].naam, 'Patist Makelaardij');
  assert.equal(k.rows[0].partner_tot, '2099-12-31');
  assert.equal(k.rows[1].partner_tot, null);
  const geb = await db.query<any>("select count(*)::int as n from gebied where gemeente_id = 'zeist'");
  assert.equal(geb.rows[0].n, 8);
  assert.equal(kiesGemeente(gemeenten, 'onbekend.example', 'zeist').id, 'zeist');
  await db.sluit();
});

test('de woonplaats bepaalt de kern, binnen Zeist bepaalt de wijk', async () => {
  const { db, zeist, gemeenten } = await testDb();
  assert.equal(kiesGebied(zeist, { woonplaats: 'Austerlitz', wijkcode: 'WK035504' }), 'austerlitz');
  assert.equal(kiesGebied(zeist, { woonplaats: 'Zeist', wijkcode: 'WK035504' }), 'oost');
  assert.equal(kiesGebied(zeist, { woonplaats: 'Zeist', wijkcode: 'WK035501' }), 'centrum');
  assert.equal(kiesGebied(zeist, { woonplaats: 'Huis ter Heide', wijkcode: 'WK035505' }), 'huis-ter-heide');
  assert.equal(kiesGebied(zeist, { woonplaats: 'Bosch en Duin', wijkcode: 'WK035505' }), 'bosch-en-duin');
  assert.equal(kiesGebied(zeist, { woonplaats: 'Den Dolder', wijkcode: 'WK035505' }), 'den-dolder');
  assert.equal(kiesGebied(zeist, { woonplaats: 'Utrecht', wijkcode: 'WK034401' }), null);
  const gm = gemeenten.find((g) => g.id === 'gooise-meren')!;
  assert.equal(kiesGebied(gm, { woonplaats: 'Naarden', wijkcode: 'WK194202' }), 'naarden');
  await db.sluit();
});

test('adressen splitsen en PDOK-adres opbouwen', () => {
  assert.deepEqual(splitsAdres('Slotlaan 12 A'), { straat: 'Slotlaan', huisnummer: '12 A' });
  assert.deepEqual(splitsAdres('Laan van Vollenhove 1017'), { straat: 'Laan van Vollenhove', huisnummer: '1017' });
  assert.deepEqual(splitsAdres('1e Hogeweg 2'), { straat: '1e Hogeweg', huisnummer: '2' });
  assert.deepEqual(splitsAdres('Het Rond'), { straat: 'Het Rond' });
  const u = pdokUrl('Zeist', { postcode: '3701 hs', huisnummer: '1A' })!;
  assert.match(u, /postcode%3A3701HS/);
  assert.match(u, /huisnummer%3A1/);
});

test('werkdagen tellen zonder weekend', () => {
  const vrijdag = new Date('2026-11-27T10:00:00Z');
  assert.equal(werkdagenTussen(vrijdag, new Date('2026-11-28T10:00:00Z')), 0);
  assert.equal(werkdagenTussen(vrijdag, new Date('2026-11-30T10:00:00Z')), 1);
  assert.equal(werkdagenTussen(vrijdag, new Date('2026-12-01T10:00:00Z')), 2);
});
