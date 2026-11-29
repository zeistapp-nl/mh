import Fastify from 'fastify';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { vindGemeente } from './gemeenten.js';
import { pagina } from './pagina.js';
import { dbWerkt, migreer, pool } from './db.js';

const app = Fastify({ logger: true, trustProxy: true, bodyLimit: 2 * 1024 * 1024 });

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

// Voorlopig een proefantwoord: de zoek- en antwoordstappen volgen in de volgende versie.
app.post<{ Params: { gemeente: string }; Body: { vraag?: unknown; kanaal?: unknown } }>(
  '/api/:gemeente/vraag',
  async (verzoek, antwoord) => {
    const start = Date.now();
    const g = vindGemeente(verzoek.params.gemeente);
    if (!g) return antwoord.code(404).send({ melding: 'Onbekende gemeente.' });
    if (!binnenLimiet(verzoek.ip)) {
      return antwoord.code(429).send({ melding: 'Je hebt veel vragen gesteld. Probeer het over een minuut nog eens.' });
    }
    const ruw = verzoek.body && typeof verzoek.body.vraag === 'string' ? verzoek.body.vraag : '';
    const vraag = ruw.replace(/\s+/g, ' ').trim().slice(0, 300);
    if (vraag.length < 3) return antwoord.code(400).send({ melding: 'Typ eerst je vraag.' });
    const kanaal = verzoek.body && typeof verzoek.body.kanaal === 'string' ? verzoek.body.kanaal.slice(0, 20) : '';

    let aantal: number | null = null;
    if (pool) {
      try {
        const r = await pool.query('select count(*)::int as n from aanbieder where gemeente = $1', [g.sleutel]);
        aantal = r.rows[0]?.n ?? 0;
        await pool.query(
          'insert into vraag (gemeente, tekst, kanaal, soort, uitkomst, duur_ms) values ($1, $2, $3, $4, $5, $6)',
          [g.sleutel, vraag, kanaal, 'proef', 'proef', Date.now() - start],
        );
      } catch (fout) {
        verzoek.log.error(fout, 'opslaan van de vraag mislukt');
      }
    }
    return {
      soort: 'proef',
      antwoord:
        `Je vraag is aangekomen: "${vraag}". Dit is een testversie; het echte antwoord volgt nog.` +
        (aantal === null ? '' : ` Er staan nu ${aantal} vermeldingen klaar.`),
      kaarten: [],
    };
  },
);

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
  return { ok: true, ontvangen: regels.length, bewaard };
});

// Stand van de gegevens, om na een import te controleren.
app.get('/beheer/stand', async (verzoek, antwoord) => {
  if (!sleutelKlopt(verzoek.headers['x-import-sleutel'])) return antwoord.code(401).send({ melding: 'Geen toegang.' });
  if (!pool) return antwoord.code(503).send({ melding: 'Geen database.' });
  const perRubriek = await pool.query(
    'select gemeente, rubriek, count(*)::int as regels, count(*) filter (where lid)::int as leden from aanbieder group by 1, 2 order by 1, 2',
  );
  const vragen = await pool.query('select gemeente, kanaal, count(*)::int as n from vraag group by 1, 2 order by 1, 2');
  return { aanbieders: perRubriek.rows, vragen: vragen.rows };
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

const poort = Number(process.env.PORT || 3000);

migreer()
  .then((gelukt) => app.log.info({ database: gelukt }, 'schema bijgewerkt'))
  .catch((fout) => app.log.error(fout, 'schema bijwerken mislukt'))
  .then(() => app.listen({ port: poort, host: '0.0.0.0' }))
  .catch((fout) => {
    app.log.error(fout);
    process.exit(1);
  });
