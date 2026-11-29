import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { maakAanvraag } from './aanvraag.js';
import { nieuwToken, slug, type Gemeente } from './gemeente.js';
import { lezers } from './lezers/index.js';
import { verstuurWachtrij } from './mail.js';
import { maandCijfers, partners } from './overzicht.js';
import { geldigeToestemming } from './ronde.js';
import { VERSIE_KANTOOR } from './teksten.js';
import { datumNl, maandNaam, wanneer } from './tijd.js';
import type { Kern } from './web.js';
import { html, type Veilig } from './weergave/html.js';
import { pagina } from './weergave/opmaak.js';

const KOEK = 'ntk_beheer';
const UREN = 12;

const gelijk = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

function leesKoek(req: FastifyRequest): string | null {
  const ruw = req.headers.cookie ?? '';
  const m = ruw.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${KOEK}=`));
  return m ? decodeURIComponent(m.slice(KOEK.length + 1)) : null;
}

const WIJZEN = ['e-mail', 'telefoon', 'gesprek', 'anders'];

export async function registreerBeheer(app: FastifyInstance, kern: Kern): Promise<void> {
  const { db, inst } = kern;

  /**
   * Legt toestemming vast die het kantoor buiten het formulier om gaf (mail, telefoon, gesprek).
   * Er staat bij dat de beheerder dit vastlegde, en hoe het akkoord is gegeven.
   */
  async function legVast(makelaarId: number, website: string | null, t: { contact: string; email: string; wijze: string; toelichting: string; fotoTekst: boolean; verkoopprijs: boolean }) {
    const nu = kern.nu();
    await db.query('update toestemming set ingetrokken_op = $2 where makelaar_id = $1 and ingetrokken_op is null', [makelaarId, nu]);
    await db.query(
      `insert into toestemming (makelaar_id, naam_ondertekenaar, email, tekst_versie, onderdelen, gegeven_op, wijze, toelichting, vastgelegd_door)
       values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,'beheerder')`,
      [makelaarId, t.contact, t.email, VERSIE_KANTOOR, JSON.stringify({ aanbod: true, foto_tekst: t.fotoTekst, verkoopprijs: t.verkoopprijs }), nu, t.wijze, t.toelichting || null],
    );
    const bron = await db.query('select id from bron where makelaar_id = $1', [makelaarId]);
    if (!bron.rows.length) await db.query(`insert into bron (makelaar_id, soort, adres, actief) values ($1,'site',$2,false)`, [makelaarId, website]);
  }

  function ingelogd(req: FastifyRequest): string | null {
    const koek = leesKoek(req);
    if (!koek) return null;
    const [verloop, hand] = koek.split('.');
    if (!verloop || !hand || Number(verloop) < Date.now() || !kern.klopt(`beheer|${verloop}`, hand)) return null;
    return koek;
  }
  const csrf = (koek: string) => kern.teken(`csrf|${koek}`);
  const stuur = (reply: FastifyReply, tekst: string, status = 200) => reply.code(status).type('text/html; charset=utf-8').send(tekst);

  async function gemeenteBeheer(req: FastifyRequest): Promise<Gemeente> {
    const lijst = await kern.gemeenten();
    const gevraagd = (req.query as any)?.gemeente ?? (req.body as any)?.gemeente;
    return lijst.find((g) => g.id === gevraagd) ?? (await kern.gemeenteVan(req));
  }

  /** Controleert inlog en, bij een POST, het formulierkenmerk. Geeft null als de bezoeker is weggestuurd. */
  async function toegang(req: FastifyRequest, reply: FastifyReply): Promise<string | null> {
    const koek = ingelogd(req);
    if (!koek) {
      reply.redirect('/beheer/inloggen', 303);
      return null;
    }
    if (req.method === 'POST' && !gelijk(String((req.body as any)?.csrf ?? ''), csrf(koek))) {
      reply.code(403).send('Formulier verlopen. Ga terug en probeer opnieuw.');
      return null;
    }
    return koek;
  }

  function inlogPagina(g: Gemeente, fout?: string): string {
    return pagina(g, {
      titel: 'Beheer',
      inhoud: html`<div class="blok"><h2>Beheer</h2>${fout ? html`<p class="fout">${fout}</p>` : ''}
<form method="post" action="/beheer/inloggen"><label for="sleutel">Beheersleutel</label>
<input type="password" id="sleutel" name="sleutel" autocomplete="current-password" required>
<div class="knoppen"><button class="knop" type="submit">Inloggen</button></div></form></div>`,
    });
  }

  app.get('/beheer/inloggen', async (req, reply) => stuur(reply, inlogPagina(await kern.gemeenteVan(req))));
  app.post('/beheer/inloggen', async (req, reply) => {
    const g = await kern.gemeenteVan(req);
    if (!gelijk(String((req.body as any)?.sleutel ?? ''), inst.beheerToken)) return stuur(reply, inlogPagina(g, 'Deze sleutel klopt niet.'), 403);
    const verloop = String(Date.now() + UREN * 60 * 60 * 1000);
    const koek = `${verloop}.${kern.teken(`beheer|${verloop}`)}`;
    const veilig = inst.basisUrl.startsWith('https://') ? '; Secure' : '';
    reply.header('set-cookie', `${KOEK}=${encodeURIComponent(koek)}; Path=/beheer; HttpOnly; SameSite=Lax; Max-Age=${UREN * 3600}${veilig}`);
    return reply.redirect('/beheer', 303);
  });

  // --- Overzicht voor de beheerder ---
  app.get('/beheer', async (req, reply) => {
    const koek = await toegang(req, reply);
    if (!koek) return;
    const g = await gemeenteBeheer(req);
    const nu = kern.nu();
    const maand = /^\d{4}-\d{2}$/.test((req.query as any)?.maand ?? '') ? (req.query as any).maand : datumNl(nu).slice(0, 7);
    const melding = (req.query as any)?.melding as string | undefined;
    const lijst = await kern.gemeenten();

    const kantoren = await db.query<any>(
      `select m.*, b.id as bron_id, b.soort, b.adres, b.actief, b.laatste_succes_op, b.laatste_aantal, b.laatste_fout,
              (select max(t.gegeven_op) from toestemming t where t.makelaar_id = m.id and t.ingetrokken_op is null) as toestemming_op
         from makelaar m left join bron b on b.makelaar_id = m.id
        where m.gemeente_id = $1 order by m.naam`,
      [g.id],
    );
    const meldingen = await db.query<any>('select * from melding where (gemeente_id = $1 or gemeente_id is null) and afgehandeld_op is null order by op desc limit 30', [g.id]);
    const wacht = await db.query<any>('select count(*)::int as n, max(fout) as fout from mail_uit where verstuurd_op is null');
    const rondes = await db.query<any>(
      `select r.*, m.naam from ronde r join bron b on b.id = r.bron_id join makelaar m on m.id = b.makelaar_id
        where m.gemeente_id = $1 order by r.id desc limit 12`,
      [g.id],
    );
    const aanvragen = await db.query<any>(
      `select a.soort, a.aangemaakt_op, a.inwoner_antwoord, a.gewist_op, geb.naam as gebied, m.naam as makelaar, o.bekeken_op, o.gereageerd_op
         from aanvraag a join aanvraag_ontvanger o on o.aanvraag_id = a.id join makelaar m on m.id = o.makelaar_id
         left join gebied geb on geb.id = a.gebied_id
        where a.gemeente_id = $1 order by a.id desc limit 12`,
      [g.id],
    );
    const cijfers = await maandCijfers(db, g, maand, nu);
    const bezoek = await db.query<any>(
      `select pagina, sum(aantal)::int as n from pagina_telling where gemeente_id = $1 and dag >= $2::date and dag < ($2::date + interval '1 month') group by pagina`,
      [g.id, `${maand}-01`],
    );
    const b = (naam: string) => bezoek.rows.find((x) => x.pagina === naam)?.n ?? 0;
    const tijd = (d: any) => (d ? wanneer(new Date(d), nu) : '');
    const k = html`<input type="hidden" name="csrf" value="${csrf(koek)}"><input type="hidden" name="gemeente" value="${g.id}">`;

    const inhoud = html`
${melding ? html`<p class="goed">${melding}</p>` : ''}
<p class="klein">Gemeente: ${lijst.map((x) => html`<a href="/beheer?gemeente=${x.id}">${x.id === g.id ? html`<strong>${x.naam}</strong>` : x.naam}</a> `)}
· Mail: ${inst.brevoSleutel ? 'Brevo-sleutel ingesteld' : 'geen Brevo-sleutel, mails wachten'}${inst.mailTestadres ? `, alles gaat naar testadres ${inst.mailTestadres}` : ''}
· ${wacht.rows[0].n} mail(s) in de wachtrij${wacht.rows[0].fout ? ` (laatste fout: ${wacht.rows[0].fout})` : ''}
· ${inst.vindbaar ? 'vindbaar voor zoekmachines' : 'niet vindbaar voor zoekmachines'}</p>

<div class="blok"><h2>Acties</h2>
<div class="knoppen" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
<form method="post" action="/beheer/ronde">${k}<button class="knop licht" type="submit">Nu ophalen</button></form>
<form method="post" action="/beheer/opvolging">${k}<button class="knop licht" type="submit">Opvolging en mail nu draaien</button></form>
<form method="post" action="/beheer/testaanvraag">${k}<button class="knop licht" type="submit">Testaanvraag sturen</button></form>
<a class="knop rustig" href="/voorbeeld">Voorbeeldpagina</a>
</div></div>

<h2>Meldingen</h2>
${meldingen.rows.length
  ? html`<ul class="lijst">${meldingen.rows.map((m) => html`<li class="regel"><span class="titel">${m.tekst}</span><p>${tijd(m.op)}</p>
<form method="post" action="/beheer/melding/${m.id}">${k}<button class="knop rustig" type="submit" style="margin-top:8px">Afgehandeld</button></form></li>`)}</ul>`
  : html`<p class="leeg">Geen open meldingen.</p>`}

<h2>Kantoren</h2>
<div class="schuif"><table>
<tr><th>Kantoor</th><th>Partner</th><th>Toestemming</th><th>Bron</th><th>Laatste ronde</th><th class="getal">Woningen</th><th></th></tr>
${kantoren.rows.map((m) => html`<tr>
<td><strong>${m.naam}</strong>${m.aanvraag_email ? '' : m.partner_tot ? html`<br><span class="klein">geen aanvraagadres</span>` : ''}</td>
<td>${m.partner_tot ? (m.partner_tot >= datumNl(nu) ? `tot ${m.partner_tot}` : 'verlopen') : 'nee'}</td>
<td>${m.toestemming_op ? `ja, ${tijd(m.toestemming_op)}` : 'nog niet'}</td>
<td>${m.bron_id ? `${m.soort}${m.actief ? '' : ' (uit)'}` : 'geen'}</td>
<td>${m.laatste_fout ? html`<span class="klein">fout: ${m.laatste_fout}</span>` : tijd(m.laatste_succes_op)}</td>
<td class="getal">${m.laatste_aantal ?? ''}</td>
<td><a href="/beheer/kantoor/${m.id}">open</a></td></tr>`)}
</table></div>
<form method="post" action="/beheer/kantoor" class="blok" style="margin-top:12px">${k}
<h2>Kantoor toevoegen</h2>
<div class="rij"><div><label for="nk-naam">Naam</label><input type="text" id="nk-naam" name="naam" required maxlength="80"></div>
<div><label for="nk-site">Website</label><input type="url" id="nk-site" name="website" placeholder="https://" maxlength="200"></div></div>
<div class="knoppen"><button class="knop licht" type="submit">Toevoegen</button></div></form>
${kantoren.rows.some((m) => !m.toestemming_op)
  ? html`<form method="post" action="/beheer/toestemmingen" class="blok" style="margin-top:12px">${k}
<h2>Toestemming vastleggen voor meerdere kantoren</h2>
<p class="klein">Voor akkoord dat je zelf van een kantoor kreeg, buiten het formulier om. Vink alleen kantoren aan die echt akkoord gaven. Toestemming voor foto en tekst leg je vast op de pagina van het kantoor.</p>
${kantoren.rows.filter((m) => !m.toestemming_op).map((m) => html`<label class="keuze"><input type="checkbox" name="kantoor" value="${m.id}"> ${m.naam}</label>`)}
<div class="rij"><div><label for="bt-wijze">Hoe kreeg je het akkoord?</label><select id="bt-wijze" name="wijze">${WIJZEN.map((w) => html`<option value="${w}">${w}</option>`)}</select></div>
<div><label for="bt-toelichting">Toelichting <small>mag leeg blijven</small></label><input type="text" id="bt-toelichting" name="toelichting" maxlength="200"></div></div>
<div class="knoppen"><button class="knop licht" type="submit">Leg toestemming vast</button></div></form>`
  : ''}

<h2>Cijfers per kantoor: ${maandNaam(maand)}</h2>
<form method="get" action="/beheer" class="rij" style="max-width:420px;margin-bottom:10px"><input type="hidden" name="gemeente" value="${g.id}">
<input type="text" name="maand" value="${maand}" pattern="[0-9]{4}-[0-9]{2}" aria-label="Maand (JJJJ-MM)"><button class="knop rustig" type="submit">Toon maand</button></form>
<p class="klein">Bezoek deze maand: overzicht ${b('overzicht')} keer geopend, formulier waardebepaling ${b('waardebepaling')} keer, formulier bezichtiging ${b('bezichtiging')} keer. <a href="/beheer/cijfers.csv?gemeente=${g.id}&maand=${maand}">Download als CSV</a></p>
<div class="schuif"><table>
<tr><th>Kantoor</th><th class="getal">Woningen getoond</th><th class="getal">Weergaven</th><th class="getal">Doorkliks</th><th class="getal">Bezichtiging</th><th class="getal">Waardebepaling</th><th class="getal">Bekeken</th><th class="getal">Gereageerd</th><th class="getal">Reactie (uur)</th><th class="getal">Inwoner: ja / nee</th></tr>
${cijfers.map((c) => html`<tr><td>${c.makelaar}${c.partner ? ' (partner)' : ''}</td><td class="getal">${c.woningen}</td><td class="getal">${c.weergaven}</td><td class="getal">${c.doorkliks}</td>
<td class="getal">${c.bezichtigingen}</td><td class="getal">${c.waardebepalingen}</td><td class="getal">${c.bekeken}</td><td class="getal">${c.gereageerd}</td><td class="getal">${c.reactieUren ?? ''}</td><td class="getal">${c.inwonerJa} / ${c.inwonerNee}</td></tr>`)}
</table></div>

<h2>Laatste aanvragen <small>zonder persoonsgegevens</small></h2>
${aanvragen.rows.length
  ? html`<div class="schuif"><table><tr><th>Soort</th><th>Gebied</th><th>Makelaar</th><th>Aangevraagd</th><th>Bekeken</th><th>Gereageerd</th><th>Inwoner</th></tr>
${aanvragen.rows.map((a) => html`<tr><td>${a.soort}</td><td>${a.gebied ?? ''}</td><td>${a.makelaar}</td><td>${tijd(a.aangemaakt_op)}</td><td>${tijd(a.bekeken_op)}</td><td>${tijd(a.gereageerd_op)}</td><td>${a.inwoner_antwoord ?? ''}${a.gewist_op ? ' (gewist)' : ''}</td></tr>`)}</table></div>`
  : html`<p class="leeg">Nog geen aanvragen.</p>`}

<h2>Laatste ophaalrondes</h2>
${rondes.rows.length
  ? html`<div class="schuif"><table><tr><th>Kantoor</th><th>Wanneer</th><th>Uitkomst</th><th class="getal">In bron</th><th class="getal">Nieuw</th><th class="getal">Verkocht</th><th class="getal">Verdwenen</th></tr>
${rondes.rows.map((r) => html`<tr><td>${r.naam}</td><td>${tijd(r.gestart_op)}</td><td>${r.gelukt ? 'gelukt' : html`mislukt: ${r.fout ?? ''}`}</td><td class="getal">${r.aantal ?? ''}</td><td class="getal">${r.nieuw ?? ''}</td><td class="getal">${r.verkocht ?? ''}</td><td class="getal">${r.verdwenen ?? ''}</td></tr>`)}</table></div>`
  : html`<p class="leeg">Nog geen rondes gedraaid.</p>`}`;
    return stuur(reply, pagina(g, { titel: 'Beheer', inhoud, breed: true, onderKop: `Beheer ${g.naam}` }));
  });

  app.get('/beheer/cijfers.csv', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const g = await gemeenteBeheer(req);
    const maand = /^\d{4}-\d{2}$/.test((req.query as any)?.maand ?? '') ? (req.query as any).maand : datumNl(kern.nu()).slice(0, 7);
    const c = await maandCijfers(db, g, maand, kern.nu());
    const cel = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const regels = [
      ['maand', 'kantoor', 'partner', 'woningen getoond', 'weergaven', 'doorkliks', 'bezichtigingen', 'waardebepalingen', 'bekeken', 'gereageerd', 'reactie in uren', 'inwoner ja', 'inwoner nee'],
      ...c.map((x) => [maand, x.makelaar, x.partner ? 'ja' : 'nee', x.woningen, x.weergaven, x.doorkliks, x.bezichtigingen, x.waardebepalingen, x.bekeken, x.gereageerd, x.reactieUren ?? '', x.inwonerJa, x.inwonerNee]),
    ];
    return reply
      .header('content-disposition', `attachment; filename="net-te-koop-${g.id}-${maand}.csv"`)
      .type('text/csv; charset=utf-8')
      .send('﻿' + regels.map((r) => r.map(cel).join(';')).join('\r\n'));
  });

  const terug = (reply: FastifyReply, g: Gemeente, melding: string) => reply.redirect(`/beheer?gemeente=${g.id}&melding=${encodeURIComponent(melding)}`, 303);

  app.post('/beheer/ronde', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const g = await gemeenteBeheer(req);
    if (!kern.taken) return terug(reply, g, 'Ophalen is in deze omgeving niet ingesteld.');
    const uit = (await kern.taken.ronde()) as any[];
    return terug(reply, g, uit.length ? `Ronde gedraaid voor ${uit.length} bron(nen): ${uit.filter((u) => u.gelukt).length} gelukt.` : 'Er zijn nog geen actieve bronnen.');
  });
  app.post('/beheer/opvolging', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const g = await gemeenteBeheer(req);
    const o = kern.taken ? ((await kern.taken.opvolging()) as any) : null;
    const m = await verstuurWachtrij(db, inst, await kern.gemeenten());
    return terug(reply, g, `Opvolging gedraaid${o ? `: ${o.herinnerd} herinnerd, ${o.gemeld} gemeld, ${o.gevraagd} gevraagd, ${o.gewist} gewist` : ''}. Mail: ${m.verstuurd} verstuurd, ${m.mislukt} mislukt, ${m.wacht} wacht${m.reden ? ` (${m.reden})` : ''}.`);
  });
  app.post('/beheer/testaanvraag', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const g = await gemeenteBeheer(req);
    const p = (await partners(db, g, kern.nu()))[0];
    if (!p) return terug(reply, g, 'Geen partner met een aanvraagadres. Vul bij de partner eerst een aanvraagadres in.');
    await maakAanvraag(db, g, inst, {
      soort: 'waardebepaling', makelaarId: p.id, naam: `Test (${g.appNaam})`, email: inst.mailTestadres ?? inst.beheerMail, telefoon: '030 000 00 00',
      postcode: '3701AA', huisnummer: '1', bericht: 'Dit is een testaanvraag vanuit het beheer.',
    }, kern.nu());
    const m = await verstuurWachtrij(db, inst, await kern.gemeenten());
    return terug(reply, g, `Testaanvraag voor ${p.naam} aangemaakt. Mail: ${m.verstuurd} verstuurd, ${m.mislukt} mislukt, ${m.wacht} wacht${m.reden ? ` (${m.reden})` : ''}.`);
  });
  app.post<{ Params: { id: string } }>('/beheer/melding/:id', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const g = await gemeenteBeheer(req);
    await db.query('update melding set afgehandeld_op = $2 where id = $1', [Number(req.params.id), kern.nu()]);
    return terug(reply, g, 'Melding afgehandeld.');
  });
  app.post('/beheer/kantoor', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const g = await gemeenteBeheer(req);
    const naam = String((req.body as any)?.naam ?? '').trim().slice(0, 80);
    const website = String((req.body as any)?.website ?? '').trim().slice(0, 200);
    if (naam.length < 2) return terug(reply, g, 'Vul een naam in.');
    await db.query(
      'insert into makelaar (gemeente_id, naam, slug, website, uitnodiging_token) values ($1,$2,$3,$4,$5) on conflict (gemeente_id, slug) do nothing',
      [g.id, naam, slug(naam), website || null, nieuwToken()],
    );
    return terug(reply, g, `${naam} toegevoegd.`);
  });

  app.post('/beheer/toestemmingen', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const g = await gemeenteBeheer(req);
    const b = req.body as any;
    const ids = (Array.isArray(b?.kantoor) ? b.kantoor : b?.kantoor ? [b.kantoor] : []).map(Number).filter(Number.isInteger);
    if (!ids.length) return terug(reply, g, 'Vink minstens één kantoor aan.');
    const wijze = WIJZEN.includes(String(b?.wijze)) ? String(b.wijze) : 'anders';
    const toelichting = String(b?.toelichting ?? '').trim().slice(0, 200);
    const namen: string[] = [];
    for (const id of ids) {
      const m = (await db.query<any>('select id, naam, website from makelaar where id = $1 and gemeente_id = $2', [id, g.id])).rows[0];
      if (!m) continue;
      await legVast(m.id, m.website, { contact: '(niet opgegeven)', email: '', wijze, toelichting, fotoTekst: false, verkoopprijs: false });
      namen.push(m.naam);
    }
    return terug(reply, g, `Toestemming vastgelegd voor ${namen.length} kanto${namen.length === 1 ? 'or' : 'ren'}: ${namen.join(', ')}.`);
  });

  // --- Eén kantoor ---
  async function kantoor(id: string) {
    const r = await db.query<any>('select * from makelaar where id = $1', [Number(id) || 0]);
    return r.rows[0] ?? null;
  }

  app.get<{ Params: { id: string } }>('/beheer/kantoor/:id', async (req, reply) => {
    const koek = await toegang(req, reply);
    if (!koek) return;
    const m = await kantoor(req.params.id);
    if (!m) return reply.code(404).send('Kantoor niet gevonden');
    const g = (await kern.gemeenten()).find((x) => x.id === m.gemeente_id)!;
    const nu = kern.nu();
    const bron = (await db.query<any>('select * from bron where makelaar_id = $1 order by id limit 1', [m.id])).rows[0];
    const toest = await db.query<any>('select * from toestemming where makelaar_id = $1 order by id desc', [m.id]);
    const melding = (req.query as any)?.melding as string | undefined;
    const fout = (req.query as any)?.fout as string | undefined;
    const k = html`<input type="hidden" name="csrf" value="${csrf(koek)}">`;
    const inst2 = bron ? JSON.stringify(typeof bron.instellingen === 'string' ? JSON.parse(bron.instellingen) : bron.instellingen, null, 2) : '{}';
    const inhoud = html`
<p><a href="/beheer?gemeente=${g.id}">Terug naar beheer</a></p>
${melding ? html`<p class="goed">${melding}</p>` : ''}${fout ? html`<p class="fout">${fout}</p>` : ''}
<div class="blok"><h2>${m.naam}</h2>
<form method="post" action="/beheer/kantoor/${m.id}">${k}
<label for="naam">Naam</label><input type="text" id="naam" name="naam" value="${m.naam}" required maxlength="80">
<label for="website">Website</label><input type="url" id="website" name="website" value="${m.website ?? ''}" maxlength="200">
<label for="aanvraag_email">Adres voor aanvragen <small>alleen nodig bij een partner</small></label><input type="email" id="aanvraag_email" name="aanvraag_email" value="${m.aanvraag_email ?? ''}" maxlength="120">
<label for="logo_url">Webadres van het logo <small>mag leeg blijven</small></label><input type="url" id="logo_url" name="logo_url" value="${m.logo_url ?? ''}" maxlength="300">
<label for="partner_tot">Partner tot en met <small>leeg is geen partner</small></label><input type="date" id="partner_tot" name="partner_tot" value="${m.partner_tot ?? ''}">
<div class="knoppen"><button class="knop" type="submit">Bewaar</button></div></form></div>

<div class="blok" style="margin-top:12px"><h2>Toestemming</h2>
<label for="link">Link voor het toestemmingsformulier <small>stuur deze naar het kantoor</small></label>
<input type="text" id="link" readonly value="${inst.basisUrl}/aansluiten/${m.uitnodiging_token}">
${toest.rows.length
  ? html`<ul>${toest.rows.map((t) => {
      const o = typeof t.onderdelen === 'string' ? JSON.parse(t.onderdelen) : t.onderdelen;
      const hoe = t.vastgelegd_door ? `vastgelegd door de ${t.vastgelegd_door} (akkoord via ${t.wijze ?? 'onbekend'}; contact: ${t.naam_ondertekenaar}${t.email ? `, ${t.email}` : ''})${t.toelichting ? `, ${t.toelichting}` : ''}` : `door ${t.naam_ondertekenaar} (${t.email}) via het formulier`;
      return html`<li>${wanneer(new Date(t.gegeven_op), nu)} ${hoe}, versie ${t.tekst_versie}: aanbod${o.foto_tekst ? ', foto en tekst' : ''}${o.verkoopprijs ? ', verkoopprijs' : ''}${t.ingetrokken_op ? html` · <strong>ingetrokken</strong> ${wanneer(new Date(t.ingetrokken_op), nu)}` : ''}</li>`;
    })}</ul>
<form method="post" action="/beheer/kantoor/${m.id}/intrekken">${k}<button class="knop rustig" type="submit">Toestemming intrekken (aanbod verdwijnt direct)</button></form>`
  : html`<p class="leeg">Nog geen toestemming. Zonder toestemming wordt er niets uitgelezen of getoond.</p>`}</div>

<div class="blok" style="margin-top:12px"><h2>Toestemming vastleggen</h2>
<p class="klein">Voor akkoord dat het kantoor je buiten het formulier om gaf. Een eerdere toestemming wordt hierdoor vervangen.</p>
<form method="post" action="/beheer/kantoor/${m.id}/toestemming">${k}
<label for="contact">Wie gaf akkoord bij het kantoor?</label><input type="text" id="contact" name="contact" maxlength="80" required>
<label for="contact_email">E-mail van die persoon <small>mag leeg blijven</small></label><input type="email" id="contact_email" name="contact_email" maxlength="120">
<label for="wijze">Hoe kreeg je het akkoord?</label><select id="wijze" name="wijze">${WIJZEN.map((w) => html`<option value="${w}">${w}</option>`)}</select>
<label for="toelichting">Toelichting <small>mag leeg blijven</small></label><input type="text" id="toelichting" name="toelichting" maxlength="200">
${m.partner_tot && m.partner_tot >= datumNl(nu) ? html`<label class="vink"><input type="checkbox" name="foto_tekst" value="ja"><span>Het kantoor gaf ook akkoord voor één foto en een korte beschrijving per woning, en bevestigde dat het die mag laten tonen.</span></label>` : ''}
<label class="vink"><input type="checkbox" name="verkoopprijs" value="ja"><span>De verkoopprijs mag worden getoond als die op de site van het kantoor staat.</span></label>
<div class="knoppen"><button class="knop licht" type="submit">Leg toestemming vast</button></div></form></div>

<div class="blok" style="margin-top:12px"><h2>Bron</h2>
<form method="post" action="/beheer/kantoor/${m.id}/bron">${k}
<label for="soort">Lezer</label><select id="soort" name="soort">${Object.keys(lezers).map((s) => html`<option value="${s}" ${bron?.soort === s ? 'selected' : ''}>${s}</option>`)}</select>
<label for="adres">Startadres</label><input type="url" id="adres" name="adres" value="${bron?.adres ?? m.website ?? ''}" maxlength="300">
<label for="instellingen">Instellingen van de lezer <small>JSON</small></label><textarea id="instellingen" name="instellingen" style="min-height:180px;font-family:monospace;font-size:13px">${inst2}</textarea>
<label class="keuze"><input type="checkbox" name="actief" value="ja" ${bron?.actief ? 'checked' : ''}> Bron staat aan</label>
<div class="knoppen"><button class="knop" type="submit">Bewaar bron</button></div></form>
${bron ? html`<p class="klein">Laatste geslaagde ronde: ${bron.laatste_succes_op ? wanneer(new Date(bron.laatste_succes_op), nu) : 'nog niet'}. ${bron.laatste_fout ? `Laatste fout: ${bron.laatste_fout}` : ''}</p>
<form method="post" action="/beheer/kantoor/${m.id}/steekproef">${k}<button class="knop licht" type="submit">Steekproef: vergelijk overzicht met de bron</button></form>` : ''}</div>`;
    return stuur(reply, pagina(g, { titel: m.naam, inhoud, breed: true, onderKop: `Beheer ${g.naam}` }));
  });

  const naarKantoor = (reply: FastifyReply, id: number, soort: 'melding' | 'fout', tekst: string) =>
    reply.redirect(`/beheer/kantoor/${id}?${soort}=${encodeURIComponent(tekst)}`, 303);

  app.post<{ Params: { id: string } }>('/beheer/kantoor/:id', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const m = await kantoor(req.params.id);
    if (!m) return reply.code(404).send('Kantoor niet gevonden');
    const b = req.body as any;
    const t = (naam: string, max: number) => String(b?.[naam] ?? '').trim().slice(0, max);
    const partnerTot = /^\d{4}-\d{2}-\d{2}$/.test(t('partner_tot', 10)) ? t('partner_tot', 10) : null;
    if (t('naam', 80).length < 2) return naarKantoor(reply, m.id, 'fout', 'Vul een naam in.');
    await db.query('update makelaar set naam = $2, website = $3, aanvraag_email = $4, logo_url = $5, partner_tot = $6 where id = $1', [
      m.id, t('naam', 80), t('website', 200) || null, t('aanvraag_email', 120) || null, /^https:\/\//.test(t('logo_url', 300)) ? t('logo_url', 300) : null, partnerTot,
    ]);
    return naarKantoor(reply, m.id, 'melding', 'Bewaard.');
  });

  app.post<{ Params: { id: string } }>('/beheer/kantoor/:id/toestemming', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const m = await kantoor(req.params.id);
    if (!m) return reply.code(404).send('Kantoor niet gevonden');
    const b = req.body as any;
    const contact = String(b?.contact ?? '').trim().slice(0, 80);
    if (contact.length < 2) return naarKantoor(reply, m.id, 'fout', 'Vul in wie bij het kantoor akkoord gaf.');
    const partner = !!m.partner_tot && m.partner_tot >= datumNl(kern.nu());
    await legVast(m.id, m.website, {
      contact,
      email: String(b?.contact_email ?? '').trim().slice(0, 120),
      wijze: WIJZEN.includes(String(b?.wijze)) ? String(b.wijze) : 'anders',
      toelichting: String(b?.toelichting ?? '').trim().slice(0, 200),
      fotoTekst: partner && b?.foto_tekst === 'ja',
      verkoopprijs: b?.verkoopprijs === 'ja',
    });
    return naarKantoor(reply, m.id, 'melding', 'Toestemming vastgelegd.');
  });

  app.post<{ Params: { id: string } }>('/beheer/kantoor/:id/intrekken', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const m = await kantoor(req.params.id);
    if (!m) return reply.code(404).send('Kantoor niet gevonden');
    await db.query('update toestemming set ingetrokken_op = $2 where makelaar_id = $1 and ingetrokken_op is null', [m.id, kern.nu()]);
    await db.query('update bron set actief = false where makelaar_id = $1', [m.id]);
    return naarKantoor(reply, m.id, 'melding', 'Toestemming ingetrokken. Het aanbod van dit kantoor is niet meer zichtbaar en wordt niet meer uitgelezen.');
  });

  app.post<{ Params: { id: string } }>('/beheer/kantoor/:id/bron', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const m = await kantoor(req.params.id);
    if (!m) return reply.code(404).send('Kantoor niet gevonden');
    const b = req.body as any;
    const soort = String(b?.soort ?? '');
    if (!lezers[soort]) return naarKantoor(reply, m.id, 'fout', 'Onbekende lezer.');
    let instellingen: unknown;
    try {
      instellingen = JSON.parse(String(b?.instellingen || '{}'));
    } catch {
      return naarKantoor(reply, m.id, 'fout', 'De instellingen zijn geen geldige JSON.');
    }
    const actief = b?.actief === 'ja';
    if (actief && !(await geldigeToestemming(db, m.id))) return naarKantoor(reply, m.id, 'fout', 'De bron kan pas aan als het kantoor toestemming heeft gegeven.');
    const adres = String(b?.adres ?? '').trim().slice(0, 300) || null;
    const bestaand = await db.query<any>('select id from bron where makelaar_id = $1 order by id limit 1', [m.id]);
    if (bestaand.rows[0]) await db.query('update bron set soort = $2, adres = $3, instellingen = $4::jsonb, actief = $5 where id = $1', [bestaand.rows[0].id, soort, adres, JSON.stringify(instellingen), actief]);
    else await db.query('insert into bron (makelaar_id, soort, adres, instellingen, actief) values ($1,$2,$3,$4::jsonb,$5)', [m.id, soort, adres, JSON.stringify(instellingen), actief]);
    return naarKantoor(reply, m.id, 'melding', 'Bron bewaard.');
  });

  app.post<{ Params: { id: string } }>('/beheer/kantoor/:id/steekproef', async (req, reply) => {
    if (!(await toegang(req, reply))) return;
    const m = await kantoor(req.params.id);
    if (!m) return reply.code(404).send('Kantoor niet gevonden');
    if (!kern.steekproef) return naarKantoor(reply, m.id, 'fout', 'De steekproef is in deze omgeving niet ingesteld.');
    try {
      const s = await kern.steekproef(m.id);
      const tekst = s.gelijk
        ? `Steekproef: overzicht is gelijk aan de bron (${s.inBron} woningen).`
        : `Steekproef: verschillen gevonden. In bron ${s.inBron}, bij ons ${s.bijOns}. Ontbreekt bij ons: ${s.ontbreekt.join(', ') || 'geen'}. Staat bij ons maar niet in de bron: ${s.teVeel.join(', ') || 'geen'}. Andere status: ${s.statusVerschil.join(', ') || 'geen'}.`;
      return naarKantoor(reply, m.id, s.gelijk ? 'melding' : 'fout', tekst);
    } catch (e: any) {
      return naarKantoor(reply, m.id, 'fout', `Steekproef mislukt: ${String(e?.message ?? e)}`);
    }
  });
}

export type BeheerInhoud = Veilig;
