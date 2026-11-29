import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import formbody from '@fastify/formbody';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import {
  aanvraagVoorInwoner, aanvraagVoorMakelaar, inwonerAntwoord, maakAanvraag, meldBekeken, meldGereageerd, wisAanvraag,
} from './aanvraag.js';
import { registreerBeheer } from './beheer.js';
import type { Db } from './db.js';
import { bepaalGebied, normPostcode, type Haal } from './gebied.js';
import { alleGemeenten, kiesGemeente, type Gemeente } from './gemeente.js';
import type { Instellingen } from './instellingen.js';
import { verstuurWachtrij } from './mail.js';
import { haalOverzicht, isBot, partners, telDoorklik, telPagina, telWeergaven } from './overzicht.js';
import { geldigeToestemming, type Steekproef } from './ronde.js';
import { VERSIE_KANTOOR } from './teksten.js';
import { datumNl, dagenTerug } from './tijd.js';
import { voorbeeldFoto, voorbeeldOverzicht } from './voorbeeld.js';
import {
  aansluitenPagina, bedanktPagina, berichtPagina, bezichtigingPagina, contactGehadPagina, makelaarAanvraagPagina,
  mijnAanvraagPagina, overzichtPagina, privacyPagina, uitlegPagina, waardebepalingPagina, type FormulierWaarden, type Kader,
} from './weergave/paginas.js';

export interface AppOpties {
  db: Db;
  inst: Instellingen;
  nu?: () => Date;
  pdok?: Haal;
  /** Wordt aangeroepen door het beheer om nu een ronde of de opvolging te draaien. */
  taken?: { ronde(): Promise<unknown>; opvolging(): Promise<unknown> };
  /** Vergelijkt het overzicht van één kantoor met wat er nu in de bron staat. */
  steekproef?: (makelaarId: number) => Promise<Steekproef>;
}

export interface Kern {
  db: Db;
  inst: Instellingen;
  nu: () => Date;
  gemeenten(): Promise<Gemeente[]>;
  herlaad(): void;
  gemeenteVan(req: FastifyRequest): Promise<Gemeente>;
  teken(tekst: string): string;
  klopt(tekst: string, handtekening: string): boolean;
  taken?: AppOpties['taken'];
  steekproef?: AppOpties['steekproef'];
}

const require2 = createRequire(import.meta.url);
const FONTS = ['poppins-latin-400-normal.woff2', 'poppins-latin-600-normal.woff2', 'poppins-latin-700-normal.woff2'];

const isEmail = (t: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t);
const isTelefoon = (t: string) => t.replace(/\D/g, '').length >= 9;
const veld = (body: any, naam: string, max = 200) => String(body?.[naam] ?? '').trim().slice(0, max);

export async function maakApp(o: AppOpties): Promise<FastifyInstance> {
  const { db, inst } = o;
  const nu = o.nu ?? (() => new Date());
  const app = Fastify({ trustProxy: true, logger: false, bodyLimit: 64 * 1024 });
  await app.register(formbody);

  let cache: { op: number; lijst: Gemeente[] } | null = null;
  const kern: Kern = {
    db,
    inst,
    nu,
    async gemeenten() {
      if (!cache || Date.now() - cache.op > 60_000) cache = { op: Date.now(), lijst: await alleGemeenten(db) };
      return cache.lijst;
    },
    herlaad() {
      cache = null;
    },
    async gemeenteVan(req) {
      return kiesGemeente(await kern.gemeenten(), req.hostname, inst.standaardGemeente);
    },
    teken: (tekst) => createHmac('sha256', inst.geheim).update(tekst).digest('base64url'),
    klopt(tekst, handtekening) {
      const a = Buffer.from(kern.teken(tekst));
      const b = Buffer.from(String(handtekening));
      return a.length === b.length && timingSafeEqual(a, b);
    },
    taken: o.taken,
    steekproef: o.steekproef,
  };
  const kader: Kader = { vindbaar: inst.vindbaar };

  app.addHook('onSend', async (_req, reply) => {
    if (!inst.vindbaar) reply.header('x-robots-tag', 'noindex, nofollow');
    reply.header('referrer-policy', 'strict-origin-when-cross-origin');
    reply.header('x-content-type-options', 'nosniff');
    // De pagina moet in de app en in een pagina van het CMS getoond kunnen worden, dus inbedden is toegestaan.
    reply.header('content-security-policy', "default-src 'self'; img-src 'self' data: https:; style-src 'unsafe-inline'; font-src 'self'; script-src 'none'; form-action 'self'; frame-ancestors *; base-uri 'none'");
  });

  // Eenvoudige rem op misbruik van formulieren: per bezoeker hooguit zes inzendingen per uur. Het adres zelf bewaren we niet.
  const inzendingen = new Map<string, number[]>();
  function teVaak(req: FastifyRequest, wat: string): boolean {
    const sleutel = createHash('sha256').update(`${inst.geheim}|${req.ip}|${wat}`).digest('hex');
    const nuMs = Date.now();
    const recent = (inzendingen.get(sleutel) ?? []).filter((t) => nuMs - t < 60 * 60 * 1000);
    recent.push(nuMs);
    inzendingen.set(sleutel, recent);
    if (inzendingen.size > 5000) for (const [k, v] of inzendingen) if (!v.some((t) => nuMs - t < 60 * 60 * 1000)) inzendingen.delete(k);
    return recent.length > 6;
  }
  const html = (reply: FastifyReply, tekst: string, status = 200) => reply.code(status).type('text/html; charset=utf-8').send(tekst);

  app.get('/health', async () => {
    await db.query('select 1');
    return { ok: true };
  });
  app.get('/robots.txt', async (_req, reply) => reply.type('text/plain').send(inst.vindbaar ? 'User-agent: *\nDisallow: /beheer\nDisallow: /a/\n' : 'User-agent: *\nDisallow: /\n'));
  app.get<{ Params: { bestand: string } }>('/fonts/:bestand', async (req, reply) => {
    if (!FONTS.includes(req.params.bestand)) return reply.code(404).send('niet gevonden');
    const pad = require2.resolve(`@fontsource/poppins/files/${req.params.bestand}`);
    return reply.header('cache-control', 'public, max-age=31536000, immutable').type('font/woff2').send(readFileSync(pad));
  });

  // --- Overzicht ---
  // In een kader (iframe) in de app: de browser meldt dat zelf; ?ingebed=1 is het vangnet voor oudere toestellen.
  const isIngebed = (req: FastifyRequest) => req.headers['sec-fetch-dest'] === 'iframe' || (req.query as any)?.ingebed === '1';

  app.get<{ Querystring: { gebied?: string; ingebed?: string } }>('/', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const moment = nu();
    const overzicht = await haalOverzicht(db, g, moment, req.query.gebied);
    if (!isBot(req.headers['user-agent'])) {
      await telWeergaven(db, moment, [...overzicht.nieuw, ...overzicht.verkocht].map((w) => w.id));
      await telPagina(db, moment, g.id, 'overzicht');
    }
    return html(reply, overzichtPagina(g, overzicht, moment, { ...kader, ingebed: isIngebed(req) }));
  });

  app.get<{ Querystring: { gebied?: string; ingebed?: string } }>('/voorbeeld', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    return html(reply, overzichtPagina(g, voorbeeldOverzicht(g, nu(), req.query.gebied), nu(), { ...kader, voorbeeld: true, ingebed: isIngebed(req) }));
  });
  app.get('/voorbeeld/foto/:id', async (_req, reply) => reply.header('cache-control', 'public, max-age=86400').type('image/svg+xml').send(voorbeeldFoto));

  app.get<{ Params: { id: string } }>('/w/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const g = await kern.gemeenteVan(req);
    const r = Number.isInteger(id)
      ? await db.query<any>(`select w.id, w.url, w.makelaar_id from woning w where w.id = $1 and w.gemeente_id = $2 and w.status <> 'verdwenen'`, [id, g.id])
      : { rows: [] };
    const w = r.rows[0];
    if (!w || !/^https?:\/\//i.test(w.url) || !(await geldigeToestemming(db, w.makelaar_id))) {
      return html(reply, berichtPagina(g, 'Deze woning staat er niet meer', 'De woning is verkocht of niet meer te koop.', kader), 404);
    }
    if (!isBot(req.headers['user-agent'])) await telDoorklik(db, nu(), w.id);
    return reply.redirect(w.url, 302);
  });

  app.get<{ Params: { id: string } }>('/foto/:id', async (req, reply) => {
    const id = Number(req.params.id);
    const r = Number.isInteger(id) ? await db.query<any>('select mime, data from foto where id = $1', [id]) : { rows: [] };
    if (!r.rows[0]) return reply.code(404).send('niet gevonden');
    return reply.header('cache-control', 'public, max-age=86400').type(r.rows[0].mime).send(Buffer.from(r.rows[0].data));
  });

  // --- Waardebepaling ---
  app.get('/waardebepaling', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const lijst = draai(await partners(db, g, nu()), nu());
    if (!lijst.length) return html(reply, berichtPagina(g, 'Nog niet beschikbaar', 'Een waardebepaling aanvragen kan hier binnenkort.', kader));
    if (!isBot(req.headers['user-agent'])) await telPagina(db, nu(), g.id, 'waardebepaling');
    return html(reply, waardebepalingPagina(g, lijst, {}, [], kader));
  });

  app.post('/waardebepaling', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const moment = nu();
    const lijst = draai(await partners(db, g, moment), moment);
    if (!lijst.length) return html(reply, berichtPagina(g, 'Nog niet beschikbaar', 'Een waardebepaling aanvragen kan hier binnenkort.', kader));
    const b = req.body as any;
    const w: FormulierWaarden = {
      postcode: veld(b, 'postcode', 7), huisnummer: veld(b, 'huisnummer', 10), naam: veld(b, 'naam', 80), telefoon: veld(b, 'telefoon', 20),
      email: veld(b, 'email', 120), bericht: veld(b, 'bericht', 500), makelaar: veld(b, 'makelaar', 12), toestemming: veld(b, 'toestemming', 3),
    };
    if (veld(b, 'website')) return html(reply, bedanktPagina(g, lijst[0].naam, false, kader)); // ingevuld door een robot
    const f = controleerContact(w);
    const pc = normPostcode(w.postcode);
    if (!/^\d{4}[A-Z]{2}$/.test(pc)) f.push('Vul een postcode in zoals 3701 AB.');
    if (!/\d/.test(w.huisnummer ?? '')) f.push('Vul je huisnummer in.');
    const makelaar = lijst.find((p) => String(p.id) === w.makelaar);
    if (!makelaar) f.push('Kies een makelaar.');
    if (w.toestemming !== 'ja') f.push('Vink aan dat de makelaar contact met je mag opnemen. Zonder dat mogen wij je gegevens niet doorsturen.');
    let gebied: string | null = null;
    if (!f.length) {
      try {
        const plek = await bepaalGebied(db, g, { postcode: pc, huisnummer: w.huisnummer }, o.pdok);
        if (!plek.gevonden) f.push(`Dit adres vinden wij niet in de gemeente ${g.naam}. Controleer postcode en huisnummer.`);
        gebied = plek.gebiedId;
      } catch {
        gebied = null; // Adrescontrole even niet bereikbaar: de aanvraag gaat toch door.
      }
    }
    if (!f.length && teVaak(req, 'aanvraag')) f.push('Je hebt net al een paar aanvragen gedaan. Probeer het over een uur opnieuw.');
    if (f.length || !makelaar) return html(reply, waardebepalingPagina(g, lijst, w, f, kader), 422);
    const uit = await maakAanvraag(db, g, inst, {
      soort: 'waardebepaling', makelaarId: makelaar.id, gebiedId: gebied, naam: w.naam!, email: w.email, telefoon: w.telefoon,
      postcode: pc, huisnummer: w.huisnummer, bericht: w.bericht,
    }, moment);
    verstuurWachtrij(db, inst, await kern.gemeenten()).catch(() => {});
    return html(reply, bedanktPagina(g, uit.makelaar, !!w.email, kader));
  });

  // --- Bezichtiging (alleen bij woningen van een partner) ---
  async function partnerWoning(g: Gemeente, idTekst: string) {
    const id = Number(idTekst);
    if (!Number.isInteger(id)) return null;
    const r = await db.query<any>(
      `select w.id, w.straat, w.huisnummer, w.makelaar_id, m.naam as makelaar_naam
         from woning w join makelaar m on m.id = w.makelaar_id
        where w.id = $1 and w.gemeente_id = $2 and w.status in ('beschikbaar','onder_bod')`,
      [id, g.id],
    );
    const w = r.rows[0];
    if (!w || !(await partners(db, g, nu())).some((p) => p.id === w.makelaar_id)) return null;
    return { id: w.id as number, straat: w.straat as string, huisnummer: w.huisnummer as string | null, makelaarId: w.makelaar_id as number, makelaarNaam: w.makelaar_naam as string };
  }

  app.get<{ Params: { id: string } }>('/bezichtiging/:id', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const w = await partnerWoning(g, req.params.id);
    if (!w) return html(reply, berichtPagina(g, 'Bezichtiging aanvragen kan hier niet', 'Deze woning is niet meer te koop, of de makelaar neemt hier geen aanvragen aan.', kader), 404);
    if (!isBot(req.headers['user-agent'])) await telPagina(db, nu(), g.id, 'bezichtiging');
    return html(reply, bezichtigingPagina(g, w, {}, [], kader));
  });

  app.post<{ Params: { id: string } }>('/bezichtiging/:id', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const woning = await partnerWoning(g, req.params.id);
    if (!woning) return html(reply, berichtPagina(g, 'Bezichtiging aanvragen kan hier niet', 'Deze woning is niet meer te koop, of de makelaar neemt hier geen aanvragen aan.', kader), 404);
    const b = req.body as any;
    const w: FormulierWaarden = { naam: veld(b, 'naam', 80), telefoon: veld(b, 'telefoon', 20), email: veld(b, 'email', 120), bericht: veld(b, 'bericht', 500), toestemming: veld(b, 'toestemming', 3) };
    if (veld(b, 'website')) return html(reply, bedanktPagina(g, woning.makelaarNaam, false, kader));
    const f = controleerContact(w);
    if (w.toestemming !== 'ja') f.push('Vink aan dat de makelaar contact met je mag opnemen. Zonder dat mogen wij je gegevens niet doorsturen.');
    if (!f.length && teVaak(req, 'aanvraag')) f.push('Je hebt net al een paar aanvragen gedaan. Probeer het over een uur opnieuw.');
    if (f.length) return html(reply, bezichtigingPagina(g, woning, w, f, kader), 422);
    const uit = await maakAanvraag(db, g, inst, { soort: 'bezichtiging', makelaarId: woning.makelaarId, woningId: woning.id, naam: w.naam!, email: w.email, telefoon: w.telefoon, bericht: w.bericht }, nu());
    verstuurWachtrij(db, inst, await kern.gemeenten()).catch(() => {});
    return html(reply, bedanktPagina(g, uit.makelaar, !!w.email, kader));
  });

  // --- Makelaar bekijkt een aanvraag ---
  async function metAanvraag(req: FastifyRequest<{ Params: { token: string } }>, reply: FastifyReply) {
    const a = await aanvraagVoorMakelaar(db, req.params.token);
    const lijst = await kern.gemeenten();
    const g = (a && lijst.find((x) => x.id === a.gemeenteId)) || (await kern.gemeenteVan(req));
    if (!a) {
      html(reply, berichtPagina(g, 'Aanvraag niet gevonden', 'Deze link klopt niet of is verlopen.', kader), 404);
      return null;
    }
    return { a, g };
  }
  app.get<{ Params: { token: string } }>('/a/:token', async (req, reply) => {
    const x = await metAanvraag(req, reply);
    if (!x) return;
    // Alleen tonen wie al eerder op de knop tikte: zo telt een mailscanner die de link opent niet als "bekeken".
    return html(reply, makelaarAanvraagPagina(x.g, req.params.token, x.a, !!x.a.bekekenOp, nu(), kader));
  });
  app.post<{ Params: { token: string } }>('/a/:token/bekijk', async (req, reply) => {
    const x = await metAanvraag(req, reply);
    if (!x) return;
    if (!x.a.gewist) await meldBekeken(db, req.params.token, nu());
    return reply.redirect(`/a/${req.params.token}`, 303);
  });
  app.post<{ Params: { token: string } }>('/a/:token/gereageerd', async (req, reply) => {
    const x = await metAanvraag(req, reply);
    if (!x) return;
    if (!x.a.gewist) await meldGereageerd(db, req.params.token, nu());
    return reply.redirect(`/a/${req.params.token}`, 303);
  });

  // --- Inwoner: contact gehad, aanvraag intrekken ---
  app.get<{ Params: { token: string } }>('/contact-gehad/:token', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const a = await aanvraagVoorInwoner(db, req.params.token);
    if (!a) return html(reply, berichtPagina(g, 'Niet gevonden', 'Deze link klopt niet of is verlopen.', kader), 404);
    return html(reply, contactGehadPagina(g, req.params.token, a.makelaar_naam, a.inwoner_antwoord, kader));
  });
  app.post<{ Params: { token: string } }>('/contact-gehad/:token', async (req, reply) => {
    const antwoord = veld(req.body, 'antwoord', 3);
    if (antwoord === 'ja' || antwoord === 'nee') await inwonerAntwoord(db, req.params.token, antwoord, nu());
    return reply.redirect(`/contact-gehad/${req.params.token}`, 303);
  });
  app.get<{ Params: { token: string } }>('/mijn-aanvraag/:token', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const a = await aanvraagVoorInwoner(db, req.params.token);
    if (!a) return html(reply, berichtPagina(g, 'Niet gevonden', 'Deze link klopt niet of is verlopen.', kader), 404);
    return html(reply, mijnAanvraagPagina(g, req.params.token, a, kader));
  });
  app.post<{ Params: { token: string } }>('/mijn-aanvraag/:token/intrekken', async (req, reply) => {
    const a = await aanvraagVoorInwoner(db, req.params.token);
    if (a && !a.gewist_op) await wisAanvraag(db, a.id, nu());
    return reply.redirect(`/mijn-aanvraag/${req.params.token}`, 303);
  });

  // --- Kantoor geeft digitaal toestemming ---
  async function kantoorBijToken(token: string) {
    const r = await db.query<any>('select * from makelaar where uitnodiging_token = $1', [token]);
    return r.rows[0] ?? null;
  }
  app.get<{ Params: { token: string } }>('/aansluiten/:token', async (req, reply) => {
    const m = await kantoorBijToken(req.params.token);
    const lijst = await kern.gemeenten();
    const g = (m && lijst.find((x) => x.id === m.gemeente_id)) || (await kern.gemeenteVan(req));
    if (!m) return html(reply, berichtPagina(g, 'Link niet gevonden', 'Deze uitnodiging klopt niet. Vraag een nieuwe link aan.', kader), 404);
    const al = !!(await geldigeToestemming(db, m.id));
    const partner = !!m.partner_tot && m.partner_tot >= datumNl(nu());
    return html(reply, aansluitenPagina(g, req.params.token, { naam: m.naam, website: m.website, partner }, {}, [], al));
  });
  app.post<{ Params: { token: string } }>('/aansluiten/:token', async (req, reply) => {
    const m = await kantoorBijToken(req.params.token);
    const lijst = await kern.gemeenten();
    const g = (m && lijst.find((x) => x.id === m.gemeente_id)) || (await kern.gemeenteVan(req));
    if (!m) return html(reply, berichtPagina(g, 'Link niet gevonden', 'Deze uitnodiging klopt niet. Vraag een nieuwe link aan.', kader), 404);
    const b = req.body as any;
    const partner = !!m.partner_tot && m.partner_tot >= datumNl(nu());
    const w: FormulierWaarden = {
      naam: veld(b, 'naam', 80), functie: veld(b, 'functie', 80), email: veld(b, 'email', 120), aanbod_url: veld(b, 'aanbod_url', 300),
      aanbod: veld(b, 'aanbod', 3), foto_tekst: veld(b, 'foto_tekst', 3), verkoopprijs: veld(b, 'verkoopprijs', 3),
    };
    if (veld(b, 'website')) return html(reply, berichtPagina(g, 'Dank u wel', 'Uw toestemming is vastgelegd.', kader));
    const f: string[] = [];
    if ((w.naam ?? '').length < 2) f.push('Vul uw naam in.');
    if (!isEmail(w.email ?? '')) f.push('Vul een geldig e-mailadres in.');
    if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(w.aanbod_url ?? '')) f.push('Vul het webadres van uw aanbodpagina in, beginnend met https://.');
    if (w.aanbod !== 'ja') f.push('Vink aan dat u toestemming geeft voor het uitlezen en tonen van uw aanbod.');
    if (f.length) return html(reply, aansluitenPagina(g, req.params.token, { naam: m.naam, website: m.website, partner }, w, f, false), 422);
    const moment = nu();
    await db.query('update toestemming set ingetrokken_op = $2 where makelaar_id = $1 and ingetrokken_op is null', [m.id, moment]);
    await db.query(
      'insert into toestemming (makelaar_id, naam_ondertekenaar, functie, email, tekst_versie, onderdelen, gegeven_op) values ($1,$2,$3,$4,$5,$6::jsonb,$7)',
      [m.id, w.naam, w.functie || null, w.email, VERSIE_KANTOOR, JSON.stringify({ aanbod: true, foto_tekst: partner && w.foto_tekst === 'ja', verkoopprijs: w.verkoopprijs === 'ja' }), moment],
    );
    // De bron wordt klaargezet maar staat nog uit: eerst moet de juiste lezer voor deze site worden gekozen.
    const bron = await db.query('select id from bron where makelaar_id = $1', [m.id]);
    if (!bron.rows.length) await db.query(`insert into bron (makelaar_id, soort, adres, actief) values ($1,'site',$2,false)`, [m.id, w.aanbod_url]);
    else await db.query('update bron set adres = $2 where makelaar_id = $1', [m.id, w.aanbod_url]);
    await db.query('insert into melding (gemeente_id, soort, tekst, op) values ($1,$2,$3,$4)', [
      g.id, `toestemming-${m.id}`, `${m.naam} heeft toestemming gegeven (${w.naam}). Kies de lezer voor ${w.aanbod_url} en zet de bron aan.`, moment,
    ]);
    return html(reply, berichtPagina(g, 'Dank u wel', `De toestemming van ${m.naam} is vastgelegd. Uw aanbod verschijnt zodra de koppeling met uw site is ingesteld; daarna loopt het vanzelf mee.`, kader));
  });

  // --- Uitleg en privacy ---
  app.get('/uitleg', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    const o2 = await haalOverzicht(db, g, nu());
    return html(reply, uitlegPagina(g, o2.kantoren.map((k) => k.naam), kader));
  });
  app.get('/privacy', async (req, reply) => html(reply, privacyPagina(await kern.gemeenteVan(req), kader)));

  // --- Voor de wekelijkse regel in het weekendoverzicht (n8n haalt dit op) ---
  app.get<{ Querystring: { sleutel?: string } }>('/api/weekregel', async (req, reply) => {
    if (!kern.klopt(inst.takenToken, kern.teken(String(req.query.sleutel ?? '')))) return reply.code(403).send({ fout: 'geen toegang' });
    const g = await kern.gemeenteVan(req);
    const o2 = await haalOverzicht(db, g, nu());
    const nieuw = o2.nieuw.length;
    const verkocht = o2.verkocht.length;
    return {
      gemeente: g.id,
      nieuw,
      verkocht,
      kantoren: o2.kantoren.length,
      regel: nieuw || verkocht ? `${g.instellingen.titel}: deze week ${nieuw} ${nieuw === 1 ? 'woning' : 'woningen'} nieuw te koop en ${verkocht} verkocht.` : null,
      link: inst.basisUrl,
      vanaf: datumNl(dagenTerug(nu(), g.instellingen.nieuwDagen)),
    };
  });

  await registreerBeheer(app, kern);

  app.setNotFoundHandler(async (req, reply) => html(reply, berichtPagina(await kern.gemeenteVan(req), 'Pagina niet gevonden', 'Deze pagina bestaat niet.', kader), 404));
  app.setErrorHandler(async (fout, req, reply) => {
    console.error('fout bij', req.method, req.url, fout);
    const g = await kern.gemeenteVan(req).catch(() => null);
    if (!g) return reply.code(500).send('Er ging iets mis.');
    return html(reply, berichtPagina(g, 'Er ging iets mis', 'Probeer het over een paar minuten opnieuw.', kader), 500);
  });
  return app;
}

function controleerContact(w: FormulierWaarden): string[] {
  const f: string[] = [];
  if ((w.naam ?? '').length < 2) f.push('Vul je naam in.');
  if (!w.telefoon && !w.email) f.push('Vul een telefoonnummer of e-mailadres in, anders kan de makelaar je niet bereiken.');
  if (w.telefoon && !isTelefoon(w.telefoon)) f.push('Dit telefoonnummer lijkt niet te kloppen.');
  if (w.email && !isEmail(w.email)) f.push('Dit e-mailadres lijkt niet te kloppen.');
  return f;
}

/** Roulerende volgorde: elke dag begint de lijst bij een andere partner. */
function draai<T>(lijst: T[], nu: Date): T[] {
  if (lijst.length < 2) return lijst;
  const start = Math.floor(nu.getTime() / (24 * 60 * 60 * 1000)) % lijst.length;
  return [...lijst.slice(start), ...lijst.slice(0, start)];
}
