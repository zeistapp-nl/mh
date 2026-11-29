import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aanvraagVoorMakelaar, inwonerAntwoord, maakAanvraag, meldBekeken, meldGereageerd, opvolging } from '../src/aanvraag.js';
import { leesInstellingen } from '../src/instellingen.js';
import { verstuurWachtrij } from '../src/mail.js';
import { maandCijfers } from '../src/overzicht.js';
import { sluitAan, testDb } from './hulp.js';

const inst = leesInstellingen({ BASIS_URL: 'https://test.example', BEHEER_MAIL: 'beheer@test.example' } as any);
const ma = new Date('2026-11-02T09:00:00Z'); // maandag

test('aanvraag: mail naar makelaar zonder persoonsgegevens, bekeken en gereageerd worden gemeten', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { makelaarId } = await sluitAan(db, 'Patist Makelaardij', { aanvraagEmail: 'aanvragen@patist.example' });
  const { aanvraagId } = await maakAanvraag(db, zeist, inst, {
    soort: 'waardebepaling', makelaarId, naam: 'Jan Jansen', email: 'jan@voorbeeld.example', telefoon: '0612345678',
    postcode: '3701AA', huisnummer: '12', gebiedId: 'zeist:centrum',
  }, ma);

  const mails = (await db.query<any>('select * from mail_uit order by id')).rows;
  assert.equal(mails.length, 2);
  const naarMakelaar = mails.find((m) => m.soort === 'makelaar-nieuw');
  assert.equal(naarMakelaar.aan, 'aanvragen@patist.example');
  assert.match(naarMakelaar.onderwerp, /waardebepaling in Zeist-Centrum/);
  for (const geheim of ['Jan Jansen', 'jan@voorbeeld.example', '0612345678', '3701AA']) {
    assert.ok(!naarMakelaar.html.includes(geheim) && !naarMakelaar.tekst.includes(geheim), `mail aan makelaar bevat geen ${geheim}`);
  }
  const token = naarMakelaar.tekst.match(/\/a\/([\w-]+)/)[1];
  assert.match(mails.find((m) => m.soort === 'inwoner-bevestiging').tekst, /doorgestuurd naar Patist Makelaardij/);

  let a = (await aanvraagVoorMakelaar(db, token))!;
  assert.equal(a.naam, 'Jan Jansen');
  assert.equal(a.bekekenOp, null);
  await meldBekeken(db, token, new Date('2026-11-02T10:00:00Z'));
  await meldGereageerd(db, token, new Date('2026-11-02T13:00:00Z'));
  a = (await aanvraagVoorMakelaar(db, token))!;
  assert.ok(a.bekekenOp && a.gereageerdOp);

  // Na een reactie volgt geen herinnering en geen melding.
  const o = await opvolging(db, gemeenten, inst, new Date('2026-11-05T09:00:00Z'));
  assert.deepEqual([o.herinnerd, o.gemeld], [0, 0]);

  const cijfers = (await maandCijfers(db, zeist, '2026-11', ma)).find((c) => c.makelaarId === makelaarId)!;
  assert.equal(cijfers.waardebepalingen, 1);
  assert.equal(cijfers.bekeken, 1);
  assert.equal(cijfers.gereageerd, 1);
  assert.equal(cijfers.reactieUren, 4);

  // Na de bewaartermijn zijn de persoonsgegevens weg, de telling blijft.
  const later = await opvolging(db, gemeenten, inst, new Date('2027-02-05T09:00:00Z'));
  assert.equal(later.gewist, 1);
  const rij = (await db.query<any>('select naam, email, telefoon, postcode, gewist_op, soort from aanvraag where id = $1', [aanvraagId])).rows[0];
  assert.deepEqual([rij.naam, rij.email, rij.telefoon, rij.postcode], [null, null, null, null]);
  assert.ok(rij.gewist_op);
  assert.equal(rij.soort, 'waardebepaling');
  assert.equal((await db.query('select 1 from mail_uit where aanvraag_id = $1', [aanvraagId])).rows.length, 0);
  assert.equal((await aanvraagVoorMakelaar(db, token))!.gewist, true);
  await db.sluit();
});

test('opvolging: herinnering na 1 werkdag, melding na 2, vraag aan inwoner na 5 dagen', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { makelaarId } = await sluitAan(db, 'Patist Makelaardij', { aanvraagEmail: 'aanvragen@patist.example' });
  const vrijdag = new Date('2026-11-06T15:00:00Z');
  const { inwonerToken } = await maakAanvraag(db, zeist, inst, { soort: 'waardebepaling', makelaarId, naam: 'Piet', email: 'piet@voorbeeld.example' }, vrijdag);

  let o = await opvolging(db, gemeenten, inst, new Date('2026-11-08T15:00:00Z')); // zondag: nog geen werkdag voorbij
  assert.deepEqual([o.herinnerd, o.gemeld], [0, 0]);
  o = await opvolging(db, gemeenten, inst, new Date('2026-11-09T15:00:00Z')); // maandag
  assert.deepEqual([o.herinnerd, o.gemeld], [1, 0]);
  o = await opvolging(db, gemeenten, inst, new Date('2026-11-09T16:00:00Z'));
  assert.equal(o.herinnerd, 0, 'niet twee keer herinneren');
  o = await opvolging(db, gemeenten, inst, new Date('2026-11-10T15:00:00Z')); // dinsdag
  assert.equal(o.gemeld, 1);
  assert.equal((await db.query("select 1 from melding where soort like 'aanvraag-stil-%'")).rows.length, 1);
  assert.equal((await db.query("select 1 from mail_uit where soort = 'beheer-melding'")).rows.length, 1);

  o = await opvolging(db, gemeenten, inst, new Date('2026-11-11T16:00:00Z'));
  assert.equal(o.gevraagd, 1);
  assert.equal(await inwonerAntwoord(db, inwonerToken, 'nee', new Date('2026-11-11T18:00:00Z')), true);
  const c = (await maandCijfers(db, zeist, '2026-11', vrijdag)).find((x) => x.makelaarId === makelaarId)!;
  assert.deepEqual([c.inwonerJa, c.inwonerNee, c.gereageerd], [0, 1, 0]);
  await db.sluit();
});

test('geen partner of geen aanvraagadres: aanvraag wordt geweigerd', async () => {
  const { db, zeist } = await testDb();
  const { makelaarId: molenbeek } = await sluitAan(db, 'Molenbeek Makelaars', { aanvraagEmail: 'info@molenbeek.example' });
  await assert.rejects(maakAanvraag(db, zeist, inst, { soort: 'waardebepaling', makelaarId: molenbeek, naam: 'X' }, ma), /geen aanvragen ontvangen/);
  const { makelaarId: patist } = await sluitAan(db, 'Patist Makelaardij');
  await assert.rejects(maakAanvraag(db, zeist, inst, { soort: 'waardebepaling', makelaarId: patist, naam: 'X' }, ma), /geen aanvragen ontvangen/);
  await db.sluit();
});

test('versturen: zonder sleutel blijft de mail wachten; met testadres gaat alles naar dat adres', async () => {
  const { db, zeist, gemeenten } = await testDb();
  const { makelaarId } = await sluitAan(db, 'Patist Makelaardij', { aanvraagEmail: 'aanvragen@patist.example' });
  await maakAanvraag(db, zeist, inst, { soort: 'waardebepaling', makelaarId, naam: 'Jan', telefoon: '0612345678' }, ma);
  assert.equal((await verstuurWachtrij(db, inst, gemeenten)).wacht, 1);

  const verzonden: any[] = [];
  const nepFetch = (async (_url: string, init: any) => {
    verzonden.push({ sleutel: init.headers['api-key'], ...JSON.parse(init.body) });
    return { ok: true, status: 201, text: async () => '' };
  }) as any;
  const metSleutel = { ...inst, brevoSleutel: 'test-sleutel', mailTestadres: 'test@zeistapp.example' };
  const uit = await verstuurWachtrij(db, metSleutel, gemeenten, nepFetch);
  assert.equal(uit.verstuurd, 1);
  assert.equal(verzonden[0].to[0].email, 'test@zeistapp.example');
  assert.match(verzonden[0].subject, /^\[test, bedoeld voor aanvragen@patist\.example\]/);
  assert.equal(verzonden[0].sender.email, 'info@zeistapp.nl');
  assert.equal((await db.query('select 1 from mail_uit where verstuurd_op is null')).rows.length, 0);
  await db.sluit();
});
