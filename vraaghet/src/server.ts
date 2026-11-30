import Fastify from 'fastify';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { gemeenten, vindGemeente } from './gemeenten.js';
import { pagina } from './pagina.js';
import { dbWerkt, migreer, pool } from './db.js';
import { beantwoord } from './antwoord.js';
import { aiBeschikbaar, ApiFout } from './ai.js';
import { laad } from './gegevens.js';
import { bewaarPaginas, verwerk, type BronPagina } from './verwerk.js';
import { opvolgen, registreerAanvraag, ruimOp } from './aanvraag.js';
import { pasKoppelingenToe } from './leden.js';

const app = Fastify({ logger: true, trustProxy: true, bodyLimit: 12 * 1024 * 1024 });

// Testversie: nergens vindbaar voor zoekmachines.
app.addHook('onSend', async (_verzoek, antwoord) => {
  antwoord.header('X-Robots-Tag', 'noindex, nofollow');
});

// De app-pagina draait zonder webadres (iPhone) of met een app-adres (Android).
// De vraagroute moet dus van elke herkomst bereikbaar zijn.
app.addHook('onRequest', async (verzoek, antwoord) => {
  if (verzoek.url.startsWith('/api/')) {
    antwoord.header('Access-Control-Allow-Origin', '*');
    antwoord.header('Access-Control-Allow-Methods', 'POST, OPTIONS');
    antwoord.header('Access-Control-Allow-Headers', 'Content-Type');
    antwoord.header('Access-Control-Max-Age', '86400');
    if (verzoek.method === 'OPTIONS') {
      antwoord.code(204).send();
    }
  }
});

// Limiet per toestel zonder het adres te bewaren: alleen een dagelijks wisselende afdruk in het geheugen.
const zout = randomBytes(16).toString('hex');
const tellers = new Map<string, { minuut: number[]; dag: number; dagStart: number }>();
const MAX_PER_MINUUT = 10;
const MAX_PER_DAG = 60;

function binnenLimiet(ip: string): boolean {
  const afdruk = createHash('sha256').update(zout + ip).digest('hex').slice(0, 24);
  const nu = Date.now();
  let t = tellers.get(afdruk);
  if (!t || nu - t.dagStart > 24 * 3600 * 1000) {
    t = { minuut: [], dag: 0, dagStart: nu };
    tellers.set(afdruk, t);
  }
  t.minuut = t.minuut.filter((moment) => nu - moment < 60 * 1000);
  if (t.minuut.length >= MAX_PER_MINUUT || t.dag >= MAX_PER_DAG) return false;
  t.minuut.push(nu);
  t.dag += 1;
  if (tellers.size > 50000) tellers.clear();
  return true;
}

function sleutelKlopt(gegeven: unknown): boolean {
  const verwacht = process.env.IMPORT_SLEUTEL || '';
  if (!verwacht || typeof gegeven !== 'string') return false;
  const a = Buffer.from(gegeven);
  const b = Buffer.from(verwacht);
  return a.length === b.length && timingSafeEqual(a, b);
}

app.get('/', async (_verzoek, antwoord) => {
  antwoord.type('text/plain; charset=utf-8').send('Vraag het: testversie.');
});

app.get('/robots.txt', async (_verzoek, antwoord) => {
  antwoord.type('text/plain; charset=utf-8').send('User-agent: *\nDisallow: /\n');
});

app.get('/gezondheid', async () => ({ ok: true, database: await dbWerkt() }));

app.get<{ Params: { gemeente: string } }>('/:gemeente', async (verzoek, antwoord) => {
  const g = vindGemeente(verzoek.params.gemeente);
  if (!g) return antwoord.code(404).type('text/plain; charset=utf-8').send('Niet gevonden.');
  return antwoord.type('text/html; charset=utf-8').send(pagina(g, { venster: false }));
});

app.get<{ Params: { gemeente: string } }>('/:gemeente/venster', async (verzoek, antwoord) => {
  const g = vindGemeente(verzoek.params.gemeente);
  if (!g) return antwoord.code(404).type('text/plain; charset=utf-8').send('Niet gevonden.');
  return antwoord.type('text/html; charset=utf-8').send(pagina(g, { venster: true }));
});

// Contactgegevens die iemand zelf in de vraag typt, gaan niet het logboek in.
function zonderContact(tekst: string): string {
  return tekst
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '[e-mail]')
    .replace(/(?:\+31|0)\d[\d\s-]{7,13}\d/g, '[telefoon]');
}

app.post<{ Params: { gemeente: string }; Body: { vraag?: unknown; kanaal?: unknown; debug?: unknown; model_kiezen?: unknown } }>(
  '/api/:gemeente/vraag',
  async (verzoek, antwoord) => {
    const start = Date.now();
    const g = vindGemeente(verzoek.params.gemeente);
    if (!g) return antwoord.code(404).send({ melding: 'Onbekende gemeente.' });
    const beheer = sleutelKlopt(verzoek.headers['x-import-sleutel']);
    if (!beheer && !binnenLimiet(verzoek.ip)) {
      return antwoord.code(429).send({ melding: 'Je hebt veel vragen gesteld. Probeer het over een minuut nog eens.' });
    }
    const ruw = verzoek.body && typeof verzoek.body.vraag === 'string' ? verzoek.body.vraag : '';
    const vraag = ruw.replace(/\s+/g, ' ').trim().slice(0, 300);
    if (vraag.length < 3) return antwoord.code(400).send({ melding: 'Typ eerst je vraag.' });
    const kanaal = verzoek.body && typeof verzoek.body.kanaal === 'string' ? verzoek.body.kanaal.slice(0, 20) : '';

    if (!aiBeschikbaar()) {
      return { uitkomst: 'storing', antwoord: 'De testversie heeft nog geen AI-sleutel. Je vraag is wel aangekomen.', kaarten: [], onbekend: [], doorsturen: false };
    }

    try {
      const uit = await beantwoord(g, vraag, {
        debug: beheer && verzoek.body?.debug === true,
        modelKiezen: beheer && typeof verzoek.body?.model_kiezen === 'string' ? verzoek.body.model_kiezen : undefined,
      });
      if (pool) {
        pool
          .query('insert into vraag (gemeente, tekst, kanaal, soort, uitkomst, getoond, duur_ms) values ($1, $2, $3, $4, $5, $6, $7)', [
            g.sleutel,
            zonderContact(vraag),
            kanaal,
            uit.soort,
            uit.uitkomst,
            JSON.stringify(uit.kaarten.map((k, i) => ({ id: k.id, positie: i + 1, lid: k.lid }))),
            uit.duur_ms,
          ])
          .catch((fout) => verzoek.log.error(fout, 'opslaan van de vraag mislukt'));
      }
      return uit;
    } catch (fout) {
      if (fout instanceof ApiFout) verzoek.log.error({ status: fout.status, melding: fout.message }, 'AI-aanroep mislukt');
      else verzoek.log.error(fout, 'beantwoorden mislukt');
      return antwoord.code(503).send({ melding: 'Het lukt nu even niet. Probeer het straks nog eens.', duur_ms: Date.now() - start });
    }
  },
);

// Telt een tik op bellen, website of route. Alleen de kaart en het soort knop worden bewaard.
app.post<{ Params: { gemeente: string }; Body: { id?: unknown; soort?: unknown; kanaal?: unknown } }>('/api/:gemeente/klik', async (verzoek, antwoord) => {
  const g = vindGemeente(verzoek.params.gemeente);
  const id = typeof verzoek.body?.id === 'string' ? verzoek.body.id.slice(0, 120) : '';
  const soort = verzoek.body?.soort;
  if (!g || !id || (soort !== 'bellen' && soort !== 'website' && soort !== 'route')) return antwoord.code(400).send({ ok: false });
  if (pool && verzoek.body?.kanaal !== 'testset' && binnenLimiet(`klik ${verzoek.ip}`)) {
    pool.query('insert into klik (gemeente, aanbieder, soort) values ($1, $2, $3)', [g.sleutel, id, soort]).catch((fout) => verzoek.log.error(fout, 'klik opslaan mislukt'));
  }
  return { ok: true };
});

interface ImportRegel {
  sleutel?: unknown;
  rubriek?: unknown;
  categorie?: unknown;
  bron_cms_id?: unknown;
  bron_live?: unknown;
  soort?: unknown;
  naam?: unknown;
  aanbod?: unknown;
  omschrijving?: unknown;
  adres?: unknown;
  telefoon?: unknown;
  email?: unknown;
  website?: unknown;
  zoekwoorden?: unknown;
  lid?: unknown;
  lid_klant?: unknown;
  lid_pakket?: unknown;
}

const tekst = (v: unknown, max: number): string => (v === null || v === undefined ? '' : String(v)).slice(0, max);

// Invoer van de bedrijventabel vanuit n8n. Alleen met de gedeelde sleutel.
app.post<{ Body: { gemeente?: unknown; regels?: unknown } }>('/beheer/import/aanbieders', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  const g = vindGemeente(typeof verzoek.body?.gemeente === 'string' ? verzoek.body.gemeente : undefined);
  if (!g) return antwoord.code(400).send({ melding: 'Onbekende gemeente.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const regels = Array.isArray(verzoek.body?.regels) ? (verzoek.body.regels as ImportRegel[]) : [];
  const klant = await pool.connect();
  let bewaard = 0;
  try {
    await klant.query('begin');
    for (const r of regels) {
      const sleutel = tekst(r.sleutel, 120);
      const naam = tekst(r.naam, 200);
      if (!sleutel || !naam) continue;
      await klant.query(
        `insert into aanbieder (sleutel, gemeente, rubriek, categorie, bron_cms_id, bron_zichtbaar, soort, naam, aanbod, omschrijving, adres, telefoon, email, website, zoekwoorden, lid, lid_klant, lid_pakket, bijgewerkt)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18, now())
         on conflict (sleutel) do update set gemeente = excluded.gemeente, rubriek = excluded.rubriek, categorie = excluded.categorie,
           bron_cms_id = excluded.bron_cms_id, bron_zichtbaar = excluded.bron_zichtbaar, soort = excluded.soort, naam = excluded.naam,
           aanbod = excluded.aanbod, omschrijving = excluded.omschrijving, adres = excluded.adres, telefoon = excluded.telefoon,
           email = excluded.email, website = excluded.website, zoekwoorden = excluded.zoekwoorden, lid = excluded.lid,
           lid_klant = excluded.lid_klant, lid_pakket = excluded.lid_pakket, bijgewerkt = now()`,
        [
          sleutel, g.sleutel, tekst(r.rubriek, 120), tekst(r.categorie, 200), tekst(r.bron_cms_id, 40), r.bron_live !== false,
          tekst(r.soort, 60), naam, tekst(r.aanbod, 200), tekst(r.omschrijving, 600), tekst(r.adres, 200), tekst(r.telefoon, 40),
          tekst(r.email, 200), tekst(r.website, 200), tekst(r.zoekwoorden, 400), r.lid === true, tekst(r.lid_klant, 200), tekst(r.lid_pakket, 80),
        ],
      );
      bewaard += 1;
    }
    await klant.query('commit');
  } catch (fout) {
    await klant.query('rollback');
    verzoek.log.error(fout, 'import mislukt');
    return antwoord.code(500).send({ melding: 'Import mislukt.' });
  } finally {
    klant.release();
  }
  const gekoppeld = await pasKoppelingenToe(g.sleutel);
  await laad(g.sleutel, true);
  return { ok: true, ontvangen: regels.length, bewaard, koppelingen_toegepast: gekoppeld };
});

// Invoer van gelezen CMS-pagina's vanuit n8n. Daarna worden de regels opnieuw afgeleid.
app.post<{ Body: { gemeente?: unknown; paginas?: unknown } }>('/beheer/import/paginas', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  const g = vindGemeente(typeof verzoek.body?.gemeente === 'string' ? verzoek.body.gemeente : undefined);
  if (!g) return antwoord.code(400).send({ melding: 'Onbekende gemeente.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const ruw = Array.isArray(verzoek.body?.paginas) ? (verzoek.body.paginas as Record<string, unknown>[]) : [];
  const paginas: BronPagina[] = ruw.map((r) => ({
    sleutel: tekst(r.sleutel, 120),
    rubriek: tekst(r.rubriek, 120),
    cms_id: tekst(r.cms_id, 40),
    titel: tekst(r.titel, 300),
    html: tekst(r.html, 60000),
    live: r.live !== false,
    lijst_tekst: tekst(r.lijst_tekst, 400),
    extra: tekst(r.extra, 4000),
  }));
  try {
    const bewaard = await bewaarPaginas(g, paginas);
    const stand = verzoek.body && (verzoek.body as { verwerk?: unknown }).verwerk === false ? null : await verwerk(g);
    await pasKoppelingenToe(g.sleutel);
    await laad(g.sleutel, true);
    return { ok: true, ontvangen: ruw.length, bewaard, verwerkt: stand };
  } catch (fout) {
    verzoek.log.error(fout, 'import van pagina\'s mislukt');
    return antwoord.code(500).send({ melding: 'Import mislukt.' });
  }
});

// Leidt alle regels opnieuw af uit de bewaarde pagina's, bijvoorbeeld na een verbetering van de verwerking.
app.post<{ Body: { gemeente?: unknown } }>('/beheer/verwerk', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  const g = vindGemeente(typeof verzoek.body?.gemeente === 'string' ? verzoek.body.gemeente : 'zeist');
  if (!g) return antwoord.code(400).send({ melding: 'Onbekende gemeente.' });
  const stand = await verwerk(g);
  const gekoppeld = await pasKoppelingenToe(g.sleutel);
  await laad(g.sleutel, true);
  return { ok: true, verwerkt: stand, koppelingen_toegepast: gekoppeld };
});

// Zoekt vermeldingen op naam, telefoonnummer, e-mailadres of website, om leden te koppelen.
// De zoekgegevens staan in de body en niet in het adres, zodat ze niet in het logboek komen. Het antwoord bevat geen contactgegevens.
app.post<{ Body: { gemeente?: unknown; naam?: unknown; telefoon?: unknown; email?: unknown; domein?: unknown } }>('/beheer/zoek', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const g = vindGemeente(typeof verzoek.body?.gemeente === 'string' ? verzoek.body.gemeente : 'zeist');
  if (!g) return antwoord.code(400).send({ melding: 'Onbekende gemeente.' });
  const naam = tekst(verzoek.body?.naam, 80).toLowerCase().trim();
  const cijfers = tekst(verzoek.body?.telefoon, 40).replace(/\D/g, '');
  const telefoon = cijfers.length >= 9 ? cijfers.slice(-9) : '';
  const email = tekst(verzoek.body?.email, 200).toLowerCase().trim();
  const domein = tekst(verzoek.body?.domein, 100).toLowerCase().trim();
  if (naam.length < 3 && !telefoon && !email && domein.length < 4) return antwoord.code(400).send({ melding: 'Geef een naam, telefoonnummer, e-mailadres of domein.' });
  const r = await pool.query(
    `select sleutel, rubriek, categorie, naam, lid, lid_klant, bron_zichtbaar,
            ($2 <> '' and lower(naam) like '%' || $2 || '%') as op_naam,
            ($3 <> '' and right(regexp_replace(telefoon, '\\D', '', 'g'), 9) = $3) as op_telefoon,
            ($4 <> '' and lower(email) = $4) as op_email,
            ($5 <> '' and (lower(website) like '%' || $5 || '%' or lower(email) like '%@' || $5)) as op_domein
       from aanbieder
      where gemeente = $1 and (
            ($2 <> '' and lower(naam) like '%' || $2 || '%')
         or ($3 <> '' and right(regexp_replace(telefoon, '\\D', '', 'g'), 9) = $3)
         or ($4 <> '' and lower(email) = $4)
         or ($5 <> '' and (lower(website) like '%' || $5 || '%' or lower(email) like '%@' || $5)))
      order by rubriek, categorie, naam limit 60`,
    [g.sleutel, naam.length >= 3 ? naam : '', telefoon, email, domein.length >= 4 ? domein : ''],
  );
  return { rijen: r.rows };
});

// Steekproef van afgeleide regels per rubriek, om de verwerking te controleren.
app.get<{ Querystring: { gemeente?: string; rubriek?: string; aantal?: string; vanaf?: string } }>('/beheer/steekproef', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const aantal = Math.min(Math.max(Number(verzoek.query.aantal || 10), 1), 200);
  const vanaf = Math.max(Number(verzoek.query.vanaf || 0), 0);
  const gemeente = verzoek.query.gemeente || 'zeist';
  if (verzoek.query.rubriek === 'UitAgenda') {
    const r = await pool.query(
      'select sleutel, titel, begin_datum, begin_tijd, eind_datum, eind_tijd, locatie, adres, omschrijving, website, zichtbaar from activiteit where gemeente = $1 order by begin_datum, begin_tijd offset $2 limit $3',
      [gemeente, vanaf, aantal],
    );
    return { rijen: r.rows };
  }
  const r = await pool.query(
    `select sleutel, rubriek, soort, naam, aanbod, omschrijving, adres, telefoon, email, website, openingstijden, left(zoekwoorden, 120) as zoekwoorden, length(tekst) as tekst_lengte, lid, bron_zichtbaar
       from aanbieder where gemeente = $1 and categorie = '' and ($2::text is null or rubriek = $2) order by rubriek, naam offset $3 limit $4`,
    [gemeente, verzoek.query.rubriek || null, vanaf, aantal],
  );
  return { rijen: r.rows };
});

// Stand van de gegevens, om na een import te controleren.
app.get('/beheer/stand', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const perRubriek = await pool.query(
    'select gemeente, rubriek, count(*)::int as regels, count(*) filter (where lid)::int as leden from aanbieder group by 1, 2 order by 1, 2',
  );
  const vragen = await pool.query('select gemeente, kanaal, count(*)::int as n from vraag group by 1, 2 order by 1, 2');
  const paginas = await pool.query('select gemeente, rubriek, count(*)::int as n from bron_pagina group by 1, 2 order by 1, 2');
  const activiteiten = await pool.query("select gemeente, count(*)::int as n, min(begin_datum) as eerste, max(begin_datum) as laatste from activiteit group by 1");
  const gevuld = await pool.query(
    `select rubriek, count(*)::int as n, count(*) filter (where telefoon <> '')::int as telefoon, count(*) filter (where adres <> '')::int as adres,
            count(*) filter (where website <> '')::int as website, count(*) filter (where openingstijden <> '')::int as tijden, count(*) filter (where omschrijving <> '')::int as omschrijving
       from aanbieder where categorie = '' and bron_zichtbaar group by 1 order by 1`,
  );
  // Alleen de namen van instellingen, nooit de waarden.
  const instellingen = Object.keys(process.env)
    .filter((n) => /anthropic|vraag|sleutel|model/i.test(n))
    .sort();
  return { ai: aiBeschikbaar(), instellingen, aanbieders: perRubriek.rows, paginas: paginas.rows, activiteiten: activiteiten.rows, gevuld: gevuld.rows, vragen: vragen.rows };
});

// Compact overzicht per categorie, als platte tekst: aantal, leden en de eerste namen.
app.get<{ Querystring: { gemeente?: string; rubriek?: string; namen?: string } }>('/beheer/overzicht', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const g = vindGemeente(verzoek.query.gemeente || 'zeist');
  if (!g) return antwoord.code(400).send({ melding: 'Onbekende gemeente.' });
  const maxNamen = Math.min(Math.max(Number(verzoek.query.namen || 3), 0), 50);
  const r = await pool.query(
    `select rubriek, categorie, bron_zichtbaar,
            count(*)::int as n,
            coalesce(string_agg(naam, '; ' order by naam) filter (where lid), '') as leden,
            (array_agg(naam order by (soort in ('Plusvermelding', 'oud-uitgelicht')) desc, naam))[1:$3] as namen
       from aanbieder
      where gemeente = $1 and ($2::text is null or rubriek = $2)
      group by 1, 2, 3
      order by 1, 2`,
    [g.sleutel, verzoek.query.rubriek || null, maxNamen],
  );
  const regels = r.rows.map(
    (x) =>
      `${x.rubriek} > ${x.categorie || '(eigen pagina)'}${x.bron_zichtbaar ? '' : ' [onzichtbaar]'} | ${x.n} | leden: ${x.leden || '-'} | ${(x.namen || []).join('; ')}`,
  );
  return antwoord.type('text/plain; charset=utf-8').send(regels.join('\n') + '\n');
});

// Rijen op sleutel, zodat de testset kan nagaan dat elke getoonde kaart letterlijk uit de database komt.
app.post<{ Body: { sleutels?: unknown } }>('/beheer/aanbieders', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const sleutels = Array.isArray(verzoek.body?.sleutels) ? (verzoek.body.sleutels as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 200) : [];
  const r = await pool.query(
    'select sleutel, rubriek, categorie, naam, aanbod, omschrijving, adres, telefoon, website, lid, bron_zichtbaar, openingstijden from aanbieder where sleutel = any($1)',
    [sleutels],
  );
  // Activiteiten in dezelfde vorm, zodat de testset ook die kaarten kan nalopen.
  const a = await pool.query(
    `select sleutel, 'UitAgenda' as rubriek, '' as categorie, titel as naam, concat_ws(' ', begin_datum, begin_tijd, eind_datum, eind_tijd) as aanbod,
            begin_datum, begin_tijd, eind_datum, omschrijving, concat_ws(', ', nullif(locatie, ''), nullif(adres, '')) as adres, '' as telefoon, website,
            false as lid, zichtbaar as bron_zichtbaar, '' as openingstijden
       from activiteit where sleutel = any($1)`,
    [sleutels],
  );
  return { rijen: [...r.rows, ...a.rows] };
});

registreerAanvraag(app, sleutelKlopt);

// Opvolging bij stilte en opruimen na de bewaartermijn.
setInterval(() => void opvolgen().catch((fout) => app.log.error(fout, 'opvolgen mislukt')), 30 * 60 * 1000).unref();
setInterval(() => void ruimOp().catch((fout) => app.log.error(fout, 'opruimen mislukt')), 12 * 3600 * 1000).unref();

const poort = Number(process.env.PORT || 3000);

migreer()
  .then((gelukt) => app.log.info({ database: gelukt }, 'schema bijgewerkt'))
  .catch((fout) => app.log.error(fout, 'schema bijwerken mislukt'))
  // De gegevens staan klaar in het geheugen voordat de eerste vraag binnenkomt.
  .then(() => Promise.all(Object.keys(gemeenten).map((sleutel) => laad(sleutel).catch((fout) => app.log.error(fout, 'gegevens laden mislukt')))))
  .then(() => app.listen({ port: poort, host: '0.0.0.0' }))
  .catch((fout) => {
    app.log.error(fout);
    process.exit(1);
  });
