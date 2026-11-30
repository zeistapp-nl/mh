import type { FastifyInstance } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { pool } from './db.js';
import { gemeenten, vindGemeente, type Gemeente } from './gemeenten.js';
import { laad, norm } from './gegevens.js';
import { mailStand, stuurTestmail } from './mail.js';
import { pasKoppelingenToe } from './leden.js';

// Een inwoner stuurt zijn vraag door naar bedrijven die partner zijn. Contactgegevens staan alleen in de tabel aanvraag.

const basis = (process.env.BASIS_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '')).replace(/\/$/, '');
const OPVOLG_UREN = Number(process.env.OPVOLG_UREN || 48);
const MAX_PER_DAG = 3;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function nieuweSleutel(): string {
  return randomBytes(18).toString('base64url');
}

const zout = randomBytes(16).toString('hex');
const tellers = new Map<string, { n: number; start: number }>();

function binnenLimiet(ip: string): boolean {
  const afdruk = createHash('sha256').update(zout + ip).digest('hex').slice(0, 24);
  const nu = Date.now();
  let t = tellers.get(afdruk);
  if (!t || nu - t.start > 24 * 3600 * 1000) {
    t = { n: 0, start: nu };
    tellers.set(afdruk, t);
  }
  if (t.n >= MAX_PER_DAG) return false;
  t.n += 1;
  if (tellers.size > 50000) tellers.clear();
  return true;
}

function schil(g: Gemeente, titel: string, inhoud: string, script = ''): string {
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(titel)}</title>
<style>
body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; margin: 0; color: #1a1a1a; font-size: 16px; line-height: 1.5; }
.kop { background: ${g.kleur}; padding: 18px 16px; } .kop h1 { margin: 0; font-size: 1.3rem; }
main { max-width: 640px; margin: 0 auto; padding: 16px; }
.blok { border: 1px solid #e5e2dc; border-radius: 14px; padding: 14px 16px; margin: 12px 0; }
.knop { font: inherit; font-weight: 700; color: #fff; background: ${g.kleurDonker}; border: 0; border-radius: 12px; padding: 12px 18px; margin: 6px 6px 0 0; }
.knop.licht { color: #1a1a1a; background: #fff; border: 1.5px solid ${g.kleur}; }
.klein { color: #666; font-size: 0.85rem; } a { color: ${g.kleurDonker}; }
</style></head><body><div class="kop"><h1>${esc(titel)}</h1></div><main>${inhoud}</main>${script}</body></html>`;
}

interface Invoer {
  vraag?: unknown;
  naam?: unknown;
  email?: unknown;
  telefoon?: unknown;
  toelichting?: unknown;
  bedrijven?: unknown;
  toestemming?: unknown;
  zorg_toestemming?: unknown;
  kanaal?: unknown;
  website?: unknown;
}

const schoon = (v: unknown, max: number): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

interface AanvraagRij {
  id: string;
  sleutel: string;
  gemeente: string;
  tijd: Date;
  vraag: string;
  toelichting: string;
  naam: string;
  email: string;
  telefoon: string;
  zorg: boolean;
  verwijderd: Date | null;
}

interface OntvangerRij {
  id: string;
  aanvraag_id: string;
  sleutel: string;
  naam: string;
  telefoon: string;
  bekeken: Date | null;
  reactie: string;
}

function mailAanBedrijf(g: Gemeente, vraag: string, toelichting: string, link: string): string {
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">
<p>Een inwoner van ${esc(g.naam)} stelde een vraag in de ${esc(g.appNaam)} en koos jouw bedrijf.</p>
<p style="border-left:4px solid ${g.kleur};padding:6px 12px;margin:14px 0"><strong>${esc(vraag)}</strong>${toelichting ? `<br>${esc(toelichting)}` : ''}</p>
<p><a href="${esc(link)}" style="display:inline-block;background:${g.kleurDonker};color:#fff;font-weight:bold;text-decoration:none;border-radius:10px;padding:11px 16px">Bekijk de aanvraag en de contactgegevens</a></p>
<p style="color:#666;font-size:13px">Laat op die pagina weten of je contact opneemt. De inwoner ziet anders na ${OPVOLG_UREN} uur dat er nog geen reactie is.<br>Je krijgt deze mail omdat je partner bent van de ${esc(g.appNaam)}.</p></div>`;
}

export async function opvolgen(uren: number = OPVOLG_UREN): Promise<{ gevonden: number; verstuurd: number }> {
  if (!pool) return { gevonden: 0, verstuurd: 0 };
  const r = await pool.query(
    `select a.id, a.sleutel, a.gemeente, a.tijd, a.vraag, a.email from aanvraag a
      where a.verwijderd is null and a.opvolging_verstuurd is null and a.email <> '' and a.tijd < now() - make_interval(hours => $1::int)
        and not exists (select 1 from aanvraag_ontvanger o where o.aanvraag_id = a.id and o.reactie <> '')
      order by a.tijd limit 50`,
    [Math.max(0, Math.round(uren))],
  );
  let verstuurd = 0;
  for (const a of r.rows as (AanvraagRij & { email: string })[]) {
    const g = vindGemeente(a.gemeente);
    if (!g) continue;
    const o = await pool.query('select naam, telefoon from aanvraag_ontvanger where aanvraag_id = $1 order by id', [a.id]);
    const lijst = (o.rows as { naam: string; telefoon: string }[])
      .map((x) => `<li>${esc(x.naam)}${x.telefoon ? `: <a href="tel:${esc(x.telefoon)}">${esc(x.telefoon)}</a>` : ''}</li>`)
      .join('');
    const uit = await stuurTestmail({
      bedoeldVoor: 'de inwoner die de vraag stelde',
      onderwerp: `Nog geen reactie op je vraag in de ${g.appNaam}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">
<p>Je stuurde deze vraag via de ${esc(g.appNaam)}:</p>
<p style="border-left:4px solid ${g.kleur};padding:6px 12px"><strong>${esc(a.vraag)}</strong></p>
<p>Deze bedrijven hebben nog niet laten weten dat ze contact opnemen. Je kunt ze ook zelf bellen:</p><ul>${lijst}</ul>
<p style="color:#666;font-size:13px">Wil je dat we je gegevens verwijderen? <a href="${esc(`${basis}/v/${a.sleutel}`)}">Verwijder mijn aanvraag</a>.</p></div>`,
    });
    if (uit.verstuurd) {
      verstuurd += 1;
      await pool.query('update aanvraag set opvolging_verstuurd = now() where id = $1', [a.id]);
    }
  }
  return { gevonden: r.rows.length, verstuurd };
}

// Verwijdert alles wat ouder is dan de bewaartermijn van de gemeente.
export async function ruimOp(): Promise<void> {
  if (!pool) return;
  for (const g of Object.values(gemeenten)) {
    await pool.query('delete from aanvraag where gemeente = $1 and tijd < now() - make_interval(days => $2::int)', [g.sleutel, g.bewaarDagen]);
    await pool.query('delete from vraag where gemeente = $1 and tijd < now() - make_interval(days => $2::int)', [g.sleutel, g.bewaarDagen]);
  }
}

export function registreerAanvraag(app: FastifyInstance, sleutelKlopt: (gegeven: unknown) => boolean): void {
  app.post<{ Params: { gemeente: string }; Body: Invoer }>('/api/:gemeente/aanvraag', async (verzoek, antwoord) => {
    const g = vindGemeente(verzoek.params.gemeente);
    if (!g) return antwoord.code(404).send({ melding: 'Onbekende gemeente.' });
    if (!pool) return antwoord.code(503).send({ melding: 'Het lukt nu even niet. Probeer het straks nog eens.' });
    const b = verzoek.body || {};
    // Een veld dat mensen niet zien. Wie het invult is een robot; die krijgt een gewoon antwoord en er gebeurt niets.
    if (schoon(b.website, 100)) return { ok: true, verstuurd: 0, test: true, melding: 'Je vraag is verstuurd.' };

    const vraag = schoon(b.vraag, 300);
    const naam = schoon(b.naam, 80);
    const email = schoon(b.email, 160).toLowerCase();
    const telefoon = schoon(b.telefoon, 30);
    const toelichting = schoon(b.toelichting, 600);
    const gekozen = Array.isArray(b.bedrijven) ? [...new Set(b.bedrijven.filter((x): x is string => typeof x === 'string'))].slice(0, 3) : [];
    if (vraag.length < 3) return antwoord.code(400).send({ melding: 'Je vraag ontbreekt.' });
    if (naam.length < 2) return antwoord.code(400).send({ melding: 'Vul je naam in.' });
    const emailGoed = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email);
    const telefoonGoed = telefoon.replace(/\D/g, '').length >= 9;
    if (email && !emailGoed) return antwoord.code(400).send({ melding: 'Dit e-mailadres klopt niet.' });
    if (telefoon && !telefoonGoed) return antwoord.code(400).send({ melding: 'Dit telefoonnummer klopt niet.' });
    if (!emailGoed && !telefoonGoed) return antwoord.code(400).send({ melding: 'Vul een e-mailadres of telefoonnummer in.' });
    if (b.toestemming !== true) return antwoord.code(400).send({ melding: 'Geef eerst toestemming om je gegevens te sturen.' });
    if (!gekozen.length) return antwoord.code(400).send({ melding: 'Kies minstens één bedrijf.' });

    // Alleen partners krijgen een aanvraag. Dat wordt hier opnieuw nagekeken, niet overgenomen van het scherm.
    const v = await laad(g.sleutel);
    const ledenNamen = new Set(v.rijen.filter((r) => r.lid).map((r) => norm(r.naam)));
    const bedrijven = v.rijen.filter((r) => gekozen.includes(r.sleutel) && ledenNamen.has(norm(r.naam)));
    if (!bedrijven.length) return antwoord.code(400).send({ melding: 'Naar deze bedrijven kunnen we je vraag niet sturen.' });
    const zorg = bedrijven.some((r) => r.rubriek === 'Zorgverleners');
    if (zorg && b.zorg_toestemming !== true) {
      return antwoord.code(400).send({ melding: 'Geef eerst toestemming om gegevens over je gezondheid te sturen.', zorg: true });
    }

    const beheer = sleutelKlopt(verzoek.headers['x-import-sleutel']);
    if (!beheer && !binnenLimiet(verzoek.ip)) {
      return antwoord.code(429).send({ melding: 'Je hebt vandaag al een paar aanvragen gestuurd. Probeer het morgen weer.' });
    }

    const sleutel = nieuweSleutel();
    const a = await pool.query(
      'insert into aanvraag (sleutel, gemeente, vraag, toelichting, naam, email, telefoon, zorg, kanaal) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id',
      [sleutel, g.sleutel, vraag, toelichting, naam, emailGoed ? email : '', telefoonGoed ? telefoon : '', zorg, schoon(b.kanaal, 20)],
    );
    const id = (a.rows[0] as { id: string }).id;
    let verstuurd = 0;
    const fouten: string[] = [];
    for (const bedrijf of bedrijven) {
      const os = nieuweSleutel();
      // Het adres uit de ledenlijst. In deze versie wordt er niet naartoe gemaild; het staat alleen in de testmail en in de tabel.
      const klant = bedrijf.lid_klant || v.rijen.find((r) => r.lid && r.lid_klant && norm(r.naam) === norm(bedrijf.naam))?.lid_klant || '';
      const adres = klant ? ((await pool.query('select email from lid_adres where gemeente = $1 and klant = $2', [g.sleutel, klant])).rows[0] as { email: string } | undefined)?.email || '' : '';
      await pool.query('insert into aanvraag_ontvanger (aanvraag_id, sleutel, aanbieder, naam, telefoon, bedoeld_adres) values ($1,$2,$3,$4,$5,$6)', [
        id, os, bedrijf.sleutel, bedrijf.naam, bedrijf.telefoon, adres,
      ]);
      const uit = await stuurTestmail({
        bedoeldVoor: `${bedrijf.naam} (${adres || 'nog geen aanvraagadres bekend'})`,
        onderwerp: `Nieuwe vraag via de ${g.appNaam}: ${vraag.slice(0, 80)}`,
        html: mailAanBedrijf(g, vraag, toelichting, `${basis}/a/${os}`),
      });
      if (uit.verstuurd) {
        verstuurd += 1;
        await pool.query('update aanvraag_ontvanger set verstuurd = now(), verstuurd_aan = $2 where sleutel = $1', [os, 'testadres']);
      } else {
        fouten.push(uit.fout);
        await pool.query('update aanvraag_ontvanger set mail_fout = $2 where sleutel = $1', [os, uit.fout.slice(0, 300)]);
      }
    }
    const stand = mailStand();
    return {
      ok: true,
      test: true,
      verstuurd,
      bedrijven: bedrijven.map((r) => r.naam),
      verwijderlink: `${basis}/v/${sleutel}`,
      melding: stand.klaar
        ? verstuurd === bedrijven.length
          ? 'Je vraag is verstuurd. (Testversie: de mail ging naar het testadres, niet naar het bedrijf.)'
          : 'Je vraag is opgeslagen, maar de mail is niet goed verstuurd.'
        : 'Je vraag is opgeslagen. (Testversie: er is nog geen mail ingesteld, er is niets verstuurd.)',
      ...(beheer ? { beheer: { mail: stand, fouten, links: undefined } } : {}),
    };
  });

  // De pagina voor het bedrijf: de aanvraag met contactgegevens en twee knoppen.
  app.get<{ Params: { sleutel: string } }>('/a/:sleutel', async (verzoek, antwoord) => {
    if (!pool) return antwoord.code(503).type('text/plain; charset=utf-8').send('Het lukt nu even niet.');
    const o = await pool.query('select id, aanvraag_id, sleutel, naam, telefoon, bekeken, reactie from aanvraag_ontvanger where sleutel = $1', [verzoek.params.sleutel]);
    const ontvanger = o.rows[0] as OntvangerRij | undefined;
    if (!ontvanger) return antwoord.code(404).type('text/plain; charset=utf-8').send('Deze aanvraag bestaat niet (meer).');
    const a = await pool.query('select id, sleutel, gemeente, tijd, vraag, toelichting, naam, email, telefoon, zorg, verwijderd from aanvraag where id = $1', [ontvanger.aanvraag_id]);
    const aanvraag = a.rows[0] as AanvraagRij | undefined;
    const g = aanvraag ? vindGemeente(aanvraag.gemeente) : undefined;
    if (!aanvraag || !g) return antwoord.code(404).type('text/plain; charset=utf-8').send('Deze aanvraag bestaat niet (meer).');
    antwoord.type('text/html; charset=utf-8');
    if (aanvraag.verwijderd) return schil(g, 'Aanvraag verwijderd', '<p>De inwoner heeft deze aanvraag verwijderd. De gegevens zijn gewist.</p>');
    if (!ontvanger.bekeken) await pool.query('update aanvraag_ontvanger set bekeken = now() where id = $1', [ontvanger.id]);
    const datum = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', dateStyle: 'long', timeStyle: 'short' }).format(aanvraag.tijd);
    const stand = ontvanger.reactie === 'neemt_contact_op' ? 'Je gaf aan dat je contact opneemt.' : ontvanger.reactie === 'kan_niet_helpen' ? 'Je gaf aan dat je niet kunt helpen.' : '';
    const inhoud = `<p>Voor <strong>${esc(ontvanger.naam)}</strong>, gestuurd op ${esc(datum)}.</p>
<div class="blok"><strong>${esc(aanvraag.vraag)}</strong>${aanvraag.toelichting ? `<p>${esc(aanvraag.toelichting)}</p>` : ''}</div>
<div class="blok"><strong>${esc(aanvraag.naam)}</strong>
${aanvraag.telefoon ? `<p>Telefoon: <a href="tel:${esc(aanvraag.telefoon)}">${esc(aanvraag.telefoon)}</a></p>` : ''}
${aanvraag.email ? `<p>E-mail: <a href="mailto:${esc(aanvraag.email)}">${esc(aanvraag.email)}</a></p>` : ''}</div>
<p id="stand"><strong>${esc(stand)}</strong></p>
<button class="knop" data-reactie="neemt_contact_op">Ik neem contact op</button>
<button class="knop licht" data-reactie="kan_niet_helpen">Ik kan niet helpen</button>
<p class="klein">Gebruik deze gegevens alleen om op deze vraag te reageren. Na ${g.bewaarDagen} dagen worden ze gewist. Vragen: ${esc(g.privacyAdres)}.</p>`;
    const script = `<script>(function(){var k=document.querySelectorAll('[data-reactie]');for(var i=0;i<k.length;i++){k[i].addEventListener('click',function(){var r=this.getAttribute('data-reactie');fetch(location.pathname+'/reactie',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reactie:r})}).then(function(x){return x.json();}).then(function(d){document.getElementById('stand').textContent=d.melding||'Opgeslagen.';}).catch(function(){document.getElementById('stand').textContent='Dat lukte niet. Probeer het nog eens.';});});}})();</script>`;
    return schil(g, 'Vraag via de ' + g.appNaam, inhoud, script);
  });

  app.post<{ Params: { sleutel: string }; Body: { reactie?: unknown } }>('/a/:sleutel/reactie', async (verzoek, antwoord) => {
    if (!pool) return antwoord.code(503).send({ melding: 'Het lukt nu even niet.' });
    const reactie = verzoek.body?.reactie === 'neemt_contact_op' || verzoek.body?.reactie === 'kan_niet_helpen' ? verzoek.body.reactie : '';
    if (!reactie) return antwoord.code(400).send({ melding: 'Onbekende keuze.' });
    const r = await pool.query('update aanvraag_ontvanger set reactie = $2, reactie_tijd = now() where sleutel = $1 returning id', [verzoek.params.sleutel, reactie]);
    if (!r.rowCount) return antwoord.code(404).send({ melding: 'Deze aanvraag bestaat niet (meer).' });
    return { ok: true, melding: reactie === 'neemt_contact_op' ? 'Dank je. We hebben genoteerd dat je contact opneemt.' : 'Dank je. We hebben genoteerd dat je niet kunt helpen.' };
  });

  // De inwoner kan zijn aanvraag zelf wissen.
  app.get<{ Params: { sleutel: string } }>('/v/:sleutel', async (verzoek, antwoord) => {
    if (!pool) return antwoord.code(503).type('text/plain; charset=utf-8').send('Het lukt nu even niet.');
    const a = await pool.query('select gemeente, vraag, verwijderd from aanvraag where sleutel = $1', [verzoek.params.sleutel]);
    const rij = a.rows[0] as { gemeente: string; vraag: string; verwijderd: Date | null } | undefined;
    const g = rij ? vindGemeente(rij.gemeente) : undefined;
    if (!rij || !g) return antwoord.code(404).type('text/plain; charset=utf-8').send('Deze aanvraag bestaat niet (meer).');
    antwoord.type('text/html; charset=utf-8');
    if (rij.verwijderd) return schil(g, 'Aanvraag verwijderd', '<p>Je aanvraag is verwijderd. Je naam, contactgegevens en vraag zijn gewist.</p>');
    const script = `<script>document.getElementById('wis').addEventListener('click',function(){fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(function(x){return x.json();}).then(function(d){document.getElementById('uit').textContent=d.melding||'Verwijderd.';}).catch(function(){document.getElementById('uit').textContent='Dat lukte niet. Probeer het nog eens.';});});</script>`;
    return schil(
      g,
      'Mijn aanvraag verwijderen',
      `<div class="blok"><strong>${esc(rij.vraag)}</strong></div><p>Hiermee wissen we je naam, contactgegevens en vraag. Bedrijven die je aanvraag al hebben gezien, kunnen je gegevens dan niet meer openen.</p><button id="wis" class="knop">Verwijder mijn aanvraag</button><p id="uit"><strong></strong></p>`,
      script,
    );
  });

  app.post<{ Params: { sleutel: string } }>('/v/:sleutel', async (verzoek, antwoord) => {
    if (!pool) return antwoord.code(503).send({ melding: 'Het lukt nu even niet.' });
    const r = await pool.query(
      `update aanvraag set vraag = '', toelichting = '', naam = '', email = '', telefoon = '', verwijderd = now() where sleutel = $1 and verwijderd is null returning id`,
      [verzoek.params.sleutel],
    );
    if (!r.rowCount) return antwoord.code(404).send({ melding: 'Deze aanvraag bestaat niet (meer) of is al verwijderd.' });
    return { ok: true, melding: 'Je aanvraag is verwijderd.' };
  });

  // Testhulp: opvolging nu draaien, met een eigen wachttijd in uren.
  app.post<{ Body: { uren?: unknown } }>('/beheer/opvolging', async (verzoek, antwoord) => {
    if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
    const uren = typeof verzoek.body?.uren === 'number' ? verzoek.body.uren : OPVOLG_UREN;
    return { ok: true, ...(await opvolgen(uren)), mail: mailStand() };
  });

  // De aanvraagadressen van de partners, uit de ledenlijst. De lijst vervangt wat er voor deze gemeente stond.
  app.post<{ Body: { gemeente?: unknown; regels?: unknown } }>('/beheer/import/lidadressen', async (verzoek, antwoord) => {
    if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
    if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
    const g = vindGemeente(typeof verzoek.body?.gemeente === 'string' ? verzoek.body.gemeente : undefined);
    if (!g) return antwoord.code(400).send({ melding: 'Onbekende gemeente.' });
    const regels = Array.isArray(verzoek.body?.regels) ? (verzoek.body.regels as { klant?: unknown; email?: unknown }[]) : [];
    const goed = new Map<string, string>();
    for (const r of regels.slice(0, 2000)) {
      const klant = schoon(r.klant, 200);
      const email = schoon(r.email, 200).toLowerCase();
      if (klant && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) goed.set(klant, email);
    }
    const klantDb = await pool.connect();
    try {
      await klantDb.query('begin');
      await klantDb.query('delete from lid_adres where gemeente = $1', [g.sleutel]);
      for (const [klant, email] of goed) await klantDb.query('insert into lid_adres (gemeente, klant, email) values ($1,$2,$3)', [g.sleutel, klant, email]);
      await klantDb.query('commit');
    } catch (fout) {
      await klantDb.query('rollback');
      verzoek.log.error(fout, 'import van aanvraagadressen mislukt');
      return antwoord.code(500).send({ melding: 'Import mislukt.' });
    } finally {
      klantDb.release();
    }
    return { ok: true, ontvangen: regels.length, bewaard: goed.size };
  });

  // Een klant uit de ledenlijst aan een vermelding koppelen. Voegt toe of vervangt per vermelding; bestaande koppelingen blijven staan.
  app.post<{ Body: { gemeente?: unknown; regels?: unknown } }>('/beheer/import/lidkoppelingen', async (verzoek, antwoord) => {
    if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
    if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
    const g = vindGemeente(typeof verzoek.body?.gemeente === 'string' ? verzoek.body.gemeente : undefined);
    if (!g) return antwoord.code(400).send({ melding: 'Onbekende gemeente.' });
    const regels = Array.isArray(verzoek.body?.regels) ? (verzoek.body.regels as { aanbieder?: unknown; klant?: unknown; pakket?: unknown }[]) : [];
    let bewaard = 0;
    const onbekend: string[] = [];
    for (const r of regels.slice(0, 500)) {
      const aanbieder = schoon(r.aanbieder, 120);
      const klant = schoon(r.klant, 200);
      if (!aanbieder || !klant) continue;
      const bestaat = await pool.query('select 1 from aanbieder where gemeente = $1 and sleutel = $2', [g.sleutel, aanbieder]);
      if (!bestaat.rowCount) {
        onbekend.push(aanbieder);
        continue;
      }
      await pool.query(
        `insert into lid_koppeling (gemeente, aanbieder, klant, pakket) values ($1,$2,$3,$4)
         on conflict (gemeente, aanbieder) do update set klant = excluded.klant, pakket = excluded.pakket, bijgewerkt = now()`,
        [g.sleutel, aanbieder, klant, schoon(r.pakket, 80)],
      );
      bewaard += 1;
    }
    const toegepast = await pasKoppelingenToe(g.sleutel);
    await laad(g.sleutel, true);
    return { ok: true, ontvangen: regels.length, bewaard, toegepast, vermelding_niet_gevonden: onbekend };
  });

  // Welke partners kunnen een aanvraag ontvangen? Alleen namen, geen adressen.
  app.get<{ Querystring: { gemeente?: string } }>('/beheer/lidadressen', async (verzoek, antwoord) => {
    if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
    if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
    const gemeente = verzoek.query.gemeente || 'zeist';
    const r = await pool.query(
      `select a.lid_klant as klant, min(a.naam) as naam, bool_or(coalesce(l.email, '') <> '') as heeft_adres
         from aanbieder a left join lid_adres l on l.gemeente = a.gemeente and l.klant = a.lid_klant
        where a.gemeente = $1 and a.lid and a.bron_zichtbaar group by a.lid_klant order by 2`,
      [gemeente],
    );
    const rijen = r.rows as { klant: string; naam: string; heeft_adres: boolean }[];
    const adressen = await pool.query('select count(*)::int as n from lid_adres where gemeente = $1', [gemeente]);
    // Klanten uit de ledenlijst die aan geen enkele vermelding gekoppeld zijn: die worden nergens als partner getoond.
    const los = await pool.query(
      `select l.klant from lid_adres l where l.gemeente = $1
          and not exists (select 1 from aanbieder a where a.gemeente = l.gemeente and a.lid and a.lid_klant = l.klant) order by 1`,
      [gemeente],
    );
    return {
      adressen_in_lijst: (adressen.rows[0] as { n: number }).n,
      partners_in_gegevens: rijen.length,
      met_adres: rijen.filter((x) => x.heeft_adres).length,
      zonder_adres: rijen.filter((x) => !x.heeft_adres).map((x) => x.naam),
      in_ledenlijst_maar_niet_gekoppeld: (los.rows as { klant: string }[]).map((x) => x.klant),
    };
  });

  // Aanvragen met hun stand, zonder contactgegevens. Met links alleen voor de test.
  app.get<{ Querystring: { links?: string } }>('/beheer/aanvragen', async (verzoek, antwoord) => {
    if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
    if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
    const r = await pool.query(
      `select a.id, a.gemeente, a.tijd, left(a.vraag, 80) as vraag, a.zorg, a.verwijderd is not null as verwijderd, a.opvolging_verstuurd is not null as opgevolgd, a.sleutel as inwoner_sleutel,
              o.naam as bedrijf, o.bedoeld_adres <> '' as heeft_aanvraagadres, o.verstuurd is not null as verstuurd, o.mail_fout, o.bekeken is not null as bekeken, o.reactie, o.sleutel as bedrijf_sleutel
         from aanvraag a join aanvraag_ontvanger o on o.aanvraag_id = a.id order by a.tijd desc, o.id limit 100`,
    );
    const metLinks = verzoek.query.links === '1';
    return {
      mail: mailStand(),
      rijen: (r.rows as Record<string, unknown>[]).map((x) => {
        const { inwoner_sleutel, bedrijf_sleutel, ...rest } = x;
        return metLinks ? { ...rest, bedrijf_link: `${basis}/a/${String(bedrijf_sleutel)}`, verwijderlink: `${basis}/v/${String(inwoner_sleutel)}` } : rest;
      }),
    };
  });

  // Meting per maand: per aanbieder hoe vaak getoond en wat er met aanvragen gebeurde, plus de vragen zonder goed antwoord.
  app.get<{ Querystring: { gemeente?: string; maand?: string } }>('/beheer/meting', async (verzoek, antwoord) => {
    if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
    if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
    const gemeente = verzoek.query.gemeente || 'zeist';
    const maand = /^\d{4}-\d{2}$/.test(verzoek.query.maand || '') ? String(verzoek.query.maand) : new Date().toISOString().slice(0, 7);
    const getoond = await pool.query(
      `select x->>'id' as id, count(*)::int as getoond, count(*) filter (where (x->>'positie')::int = 1)::int as bovenaan
         from vraag, jsonb_array_elements(getoond) x
        where gemeente = $1 and kanaal <> 'testset' and to_char(tijd at time zone 'Europe/Amsterdam', 'YYYY-MM') = $2 group by 1`,
      [gemeente, maand],
    );
    const aanvragen = await pool.query(
      `select o.aanbieder as id, count(*)::int as aanvragen, count(o.bekeken)::int as bekeken,
              count(*) filter (where o.reactie = 'neemt_contact_op')::int as neemt_contact_op, count(*) filter (where o.reactie = 'kan_niet_helpen')::int as kan_niet_helpen
         from aanvraag a join aanvraag_ontvanger o on o.aanvraag_id = a.id
        where a.gemeente = $1 and to_char(a.tijd at time zone 'Europe/Amsterdam', 'YYYY-MM') = $2 group by 1`,
      [gemeente, maand],
    );
    const klikken = await pool.query(
      `select aanbieder as id, count(*) filter (where soort = 'bellen')::int as klik_bellen, count(*) filter (where soort = 'website')::int as klik_website,
              count(*) filter (where soort = 'route')::int as klik_route
         from klik where gemeente = $1 and to_char(tijd at time zone 'Europe/Amsterdam', 'YYYY-MM') = $2 group by 1`,
      [gemeente, maand],
    );
    const namen = await pool.query(
      `select sleutel as id, naam, lid from aanbieder where gemeente = $1 union all select sleutel, titel, false from activiteit where gemeente = $1`,
      [gemeente],
    );
    const naamVan = new Map((namen.rows as { id: string; naam: string; lid: boolean }[]).map((n) => [n.id, n]));
    const per = new Map<string, Record<string, unknown>>();
    for (const r of getoond.rows as { id: string; getoond: number; bovenaan: number }[]) per.set(r.id, { ...r });
    for (const r of aanvragen.rows as { id: string }[]) per.set(r.id, { ...(per.get(r.id) || { id: r.id, getoond: 0, bovenaan: 0 }), ...r });
    for (const r of klikken.rows as { id: string }[]) per.set(r.id, { ...(per.get(r.id) || { id: r.id, getoond: 0, bovenaan: 0 }), ...r });
    const perAanbieder = [...per.values()]
      .map((r) => ({ naam: naamVan.get(String(r.id))?.naam || String(r.id), lid: naamVan.get(String(r.id))?.lid || false, ...r }))
      .sort((a, b) => Number((b as { getoond?: number }).getoond || 0) - Number((a as { getoond?: number }).getoond || 0));
    const totaal = await pool.query(
      `select uitkomst, count(*)::int as n from vraag where gemeente = $1 and kanaal <> 'testset' and to_char(tijd at time zone 'Europe/Amsterdam', 'YYYY-MM') = $2 group by 1 order by 2 desc`,
      [gemeente, maand],
    );
    const zonder = await pool.query(
      `select tekst, soort, count(*)::int as n, max(tijd) as laatst from vraag
        where gemeente = $1 and kanaal <> 'testset' and to_char(tijd at time zone 'Europe/Amsterdam', 'YYYY-MM') = $2 and uitkomst = 'geen_passend' group by 1, 2 order by 3 desc, 4 desc limit 200`,
      [gemeente, maand],
    );
    return { gemeente, maand, vragen: totaal.rows, per_aanbieder: perAanbieder, zonder_goed_antwoord: zonder.rows };
  });
}
