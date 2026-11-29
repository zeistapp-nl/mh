import type { Db } from './db.js';
import { nieuwToken, type Gemeente } from './gemeente.js';
import type { Instellingen } from './instellingen.js';
import { zetInWachtrij } from './mail.js';
import { partners } from './overzicht.js';
import { toestemmingInwoner, VERSIE_INWONER } from './teksten.js';
import { dagenTerug, dagenVooruit, werkdagenTussen } from './tijd.js';

export type Soort = 'waardebepaling' | 'bezichtiging';

export interface NieuweAanvraag {
  soort: Soort;
  makelaarId: number;
  woningId?: number;
  gebiedId?: string | null;
  naam: string;
  email?: string;
  telefoon?: string;
  postcode?: string;
  huisnummer?: string;
  bericht?: string;
}

const SOORT_NAAM: Record<Soort, string> = { waardebepaling: 'waardebepaling', bezichtiging: 'bezichtiging' };

/**
 * Slaat een aanvraag op en zet de mails klaar. De mail naar de makelaar bevat geen persoonsgegevens:
 * die ziet hij pas op de pagina achter de link, zodat we weten dat de aanvraag bekeken is.
 */
export async function maakAanvraag(db: Db, g: Gemeente, inst: Instellingen, a: NieuweAanvraag, nu: Date): Promise<{ aanvraagId: number; inwonerToken: string; makelaar: string }> {
  const partner = (await partners(db, g, nu)).find((p) => p.id === a.makelaarId);
  if (!partner) throw new Error('Deze makelaar kan geen aanvragen ontvangen.');
  const m = await db.query<any>('select naam, aanvraag_email from makelaar where id = $1', [a.makelaarId]);
  const makelaar = m.rows[0];

  let adres: string | undefined;
  let gebied = a.gebiedId ?? null;
  if (a.woningId) {
    const w = await db.query<any>('select straat, huisnummer, gebied_id, makelaar_id from woning where id = $1', [a.woningId]);
    if (!w.rows[0] || w.rows[0].makelaar_id !== a.makelaarId) throw new Error('Deze woning hoort niet bij deze makelaar.');
    adres = [w.rows[0].straat, w.rows[0].huisnummer].filter(Boolean).join(' ');
    gebied = w.rows[0].gebied_id;
  }
  const gebiedNaam = gebied ? (await db.query<any>('select naam from gebied where id = $1', [gebied])).rows[0]?.naam : undefined;

  const inwonerToken = nieuwToken();
  const tekst = toestemmingInwoner(g, a.soort, makelaar.naam, adres);
  const r = await db.query<{ id: number }>(
    `insert into aanvraag (gemeente_id, soort, woning_id, gebied_id, naam, email, telefoon, postcode, huisnummer, bericht,
                           toestemming_tekst, toestemming_versie, toestemming_op, inwoner_token, aangemaakt_op, vervalt_op)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$13,$15) returning id`,
    [g.id, a.soort, a.woningId ?? null, gebied, a.naam, a.email || null, a.telefoon || null, a.postcode || null, a.huisnummer || null, a.bericht || null,
     tekst, VERSIE_INWONER, nu, inwonerToken, dagenVooruit(nu, g.instellingen.bewaarDagen)],
  );
  const aanvraagId = r.rows[0].id;
  const token = nieuwToken();
  await db.query('insert into aanvraag_ontvanger (aanvraag_id, makelaar_id, token, verstuurd_op) values ($1,$2,$3,$4)', [aanvraagId, a.makelaarId, token, nu]);

  const waar = a.soort === 'bezichtiging' && adres ? `voor ${adres}` : gebiedNaam ? `in ${gebiedNaam}` : `in ${g.naam}`;
  await zetInWachtrij(db, g, {
    gemeenteId: g.id,
    aan: makelaar.aanvraag_email,
    onderwerp: `Nieuwe aanvraag via de ${g.appNaam}: ${SOORT_NAAM[a.soort]} ${waar}`,
    alineas: [
      `Er is een aanvraag voor een ${SOORT_NAAM[a.soort]} ${waar} binnengekomen via ${g.instellingen.titel} in de ${g.appNaam}.`,
      'De inwoner wil dat u contact opneemt. De naam en contactgegevens ziet u als u de aanvraag opent.',
    ],
    knop: { tekst: 'Bekijk aanvraag', url: `${inst.basisUrl}/a/${token}` },
    nawoord: `De gegevens zijn ${g.instellingen.bewaarDagen} dagen in te zien en worden daarna gewist.`,
    soort: 'makelaar-nieuw',
    aanvraagId,
  });
  if (a.email) {
    await zetInWachtrij(db, g, {
      gemeenteId: g.id,
      aan: a.email,
      onderwerp: `Je aanvraag is doorgestuurd naar ${makelaar.naam}`,
      alineas: [
        `Dag ${a.naam},`,
        `Je aanvraag voor een ${SOORT_NAAM[a.soort]} ${a.soort === 'bezichtiging' && adres ? `van ${adres} ` : ''}is doorgestuurd naar ${makelaar.naam}. Zij nemen contact met je op.`,
        'Je gegevens zijn alleen naar deze makelaar gestuurd.',
      ],
      knop: { tekst: 'Aanvraag bekijken of intrekken', url: `${inst.basisUrl}/mijn-aanvraag/${inwonerToken}` },
      nawoord: `Wij wissen je gegevens na ${g.instellingen.bewaarDagen} dagen. Vragen? Mail naar ${g.instellingen.privacyContact}.`,
      soort: 'inwoner-bevestiging',
      aanvraagId,
    });
  }
  return { aanvraagId, inwonerToken, makelaar: makelaar.naam };
}

export interface AanvraagVoorMakelaar {
  ontvangerId: number;
  soort: Soort;
  makelaar: string;
  gebied: string | null;
  woning: string | null;
  aangemaaktOp: Date;
  bekekenOp: Date | null;
  gereageerdOp: Date | null;
  gewist: boolean;
  naam: string | null;
  email: string | null;
  telefoon: string | null;
  postcode: string | null;
  huisnummer: string | null;
  bericht: string | null;
  gemeenteId: string;
}

export async function aanvraagVoorMakelaar(db: Db, token: string): Promise<AanvraagVoorMakelaar | null> {
  const r = await db.query<any>(
    `select o.id as ontvanger_id, o.bekeken_op, o.gereageerd_op, a.*, m.naam as makelaar_naam, geb.naam as gebied_naam,
            w.straat as w_straat, w.huisnummer as w_huisnummer
       from aanvraag_ontvanger o
       join aanvraag a on a.id = o.aanvraag_id
       join makelaar m on m.id = o.makelaar_id
       left join gebied geb on geb.id = a.gebied_id
       left join woning w on w.id = a.woning_id
      where o.token = $1`,
    [token],
  );
  const x = r.rows[0];
  if (!x) return null;
  return {
    ontvangerId: x.ontvanger_id,
    soort: x.soort,
    makelaar: x.makelaar_naam,
    gebied: x.gebied_naam,
    woning: x.w_straat ? [x.w_straat, x.w_huisnummer].filter(Boolean).join(' ') : null,
    aangemaaktOp: new Date(x.aangemaakt_op),
    bekekenOp: x.bekeken_op ? new Date(x.bekeken_op) : null,
    gereageerdOp: x.gereageerd_op ? new Date(x.gereageerd_op) : null,
    gewist: !!x.gewist_op,
    naam: x.naam,
    email: x.email,
    telefoon: x.telefoon,
    postcode: x.postcode,
    huisnummer: x.huisnummer,
    bericht: x.bericht,
    gemeenteId: x.gemeente_id,
  };
}

export async function meldBekeken(db: Db, token: string, nu: Date): Promise<void> {
  await db.query('update aanvraag_ontvanger set bekeken_op = coalesce(bekeken_op, $2) where token = $1', [token, nu]);
}

export async function meldGereageerd(db: Db, token: string, nu: Date): Promise<void> {
  await db.query('update aanvraag_ontvanger set bekeken_op = coalesce(bekeken_op, $2), gereageerd_op = coalesce(gereageerd_op, $2) where token = $1', [token, nu]);
}

export async function aanvraagVoorInwoner(db: Db, token: string): Promise<any | null> {
  const r = await db.query<any>(
    `select a.*, m.naam as makelaar_naam from aanvraag a
       join aanvraag_ontvanger o on o.aanvraag_id = a.id join makelaar m on m.id = o.makelaar_id
      where a.inwoner_token = $1 limit 1`,
    [token],
  );
  return r.rows[0] ?? null;
}

export async function inwonerAntwoord(db: Db, token: string, antwoord: 'ja' | 'nee', nu: Date): Promise<boolean> {
  const r = await db.query<any>(
    'update aanvraag set inwoner_antwoord = $2, inwoner_antwoord_op = $3 where inwoner_token = $1 returning id',
    [token, antwoord, nu],
  );
  return r.rows.length > 0;
}

/** Wist de persoonsgegevens van een aanvraag. De telling (soort, makelaar, tijden) blijft. */
export async function wisAanvraag(db: Db, aanvraagId: number, nu: Date): Promise<void> {
  await db.query(
    `update aanvraag set naam = null, email = null, telefoon = null, postcode = null, huisnummer = null, bericht = null, gewist_op = coalesce(gewist_op, $2)
      where id = $1`,
    [aanvraagId, nu],
  );
  await db.query('delete from mail_uit where aanvraag_id = $1', [aanvraagId]);
}

export interface OpvolgUitkomst {
  herinnerd: number;
  gemeld: number;
  gevraagd: number;
  gewist: number;
}

/**
 * Opvolging, bedoeld om elk uur te draaien:
 * - na 1 werkdag zonder reactie: herinnering aan de makelaar;
 * - na 2 werkdagen zonder reactie: melding voor de beheerder;
 * - na 5 dagen: één vraag aan de inwoner of er contact is geweest;
 * - na de bewaartermijn: persoonsgegevens wissen.
 */
export async function opvolging(db: Db, gemeenten: Gemeente[], inst: Instellingen, nu: Date): Promise<OpvolgUitkomst> {
  const uit: OpvolgUitkomst = { herinnerd: 0, gemeld: 0, gevraagd: 0, gewist: 0 };
  const open = await db.query<any>(
    `select o.*, a.soort, a.gemeente_id, a.gewist_op, m.naam as makelaar_naam, m.aanvraag_email
       from aanvraag_ontvanger o join aanvraag a on a.id = o.aanvraag_id join makelaar m on m.id = o.makelaar_id
      where o.gereageerd_op is null and a.gewist_op is null and o.verstuurd_op is not null and a.inwoner_antwoord is distinct from 'ja'`,
  );
  for (const o of open.rows) {
    const g = gemeenten.find((x) => x.id === o.gemeente_id);
    if (!g) continue;
    const werkdagen = werkdagenTussen(new Date(o.verstuurd_op), nu);
    if (werkdagen >= 1 && !o.herinnerd_op && o.aanvraag_email) {
      await zetInWachtrij(db, g, {
        gemeenteId: g.id,
        aan: o.aanvraag_email,
        onderwerp: `Herinnering: aanvraag via de ${g.appNaam} wacht op reactie`,
        alineas: [`Er staat nog een aanvraag voor een ${SOORT_NAAM[o.soort as Soort]} open. De inwoner wacht op uw reactie.`],
        knop: { tekst: 'Bekijk aanvraag', url: `${inst.basisUrl}/a/${o.token}` },
        soort: 'makelaar-herinnering',
        aanvraagId: o.aanvraag_id,
      });
      await db.query('update aanvraag_ontvanger set herinnerd_op = $2 where id = $1', [o.id, nu]);
      uit.herinnerd++;
    }
    if (werkdagen >= 2 && !o.beheer_gemeld_op) {
      const tekst = `${o.makelaar_naam} heeft na twee werkdagen nog niet gereageerd op een aanvraag voor een ${SOORT_NAAM[o.soort as Soort]}${o.bekeken_op ? ' (wel bekeken)' : ' (niet bekeken)'}.`;
      await db.query('insert into melding (gemeente_id, soort, tekst, op) values ($1,$2,$3,$4)', [g.id, `aanvraag-stil-${o.id}`, tekst, nu]);
      if (inst.beheerMail) {
        await zetInWachtrij(db, g, { gemeenteId: g.id, aan: inst.beheerMail, onderwerp: `${g.instellingen.titel}: makelaar reageert niet`, alineas: [tekst], knop: { tekst: 'Open beheer', url: `${inst.basisUrl}/beheer` }, soort: 'beheer-melding' });
      }
      await db.query('update aanvraag_ontvanger set beheer_gemeld_op = $2 where id = $1', [o.id, nu]);
      uit.gemeld++;
    }
  }

  const tevragen = await db.query<any>(
    `select a.id, a.gemeente_id, a.naam, a.email, a.inwoner_token, a.soort, m.naam as makelaar_naam
       from aanvraag a join aanvraag_ontvanger o on o.aanvraag_id = a.id join makelaar m on m.id = o.makelaar_id
      where a.gewist_op is null and a.email is not null and a.inwoner_gevraagd_op is null and a.inwoner_antwoord is null and a.aangemaakt_op <= $1`,
    [dagenTerug(nu, 5)],
  );
  for (const a of tevragen.rows) {
    const g = gemeenten.find((x) => x.id === a.gemeente_id);
    if (!g) continue;
    await zetInWachtrij(db, g, {
      gemeenteId: g.id,
      aan: a.email,
      onderwerp: `Heeft ${a.makelaar_naam} contact met je opgenomen?`,
      alineas: [`Dag ${a.naam},`, `Vijf dagen geleden vroeg je een ${SOORT_NAAM[a.soort as Soort]} aan bij ${a.makelaar_naam}. Heeft de makelaar contact met je opgenomen? Eén tik is genoeg.`],
      knop: { tekst: 'Ja of nee doorgeven', url: `${inst.basisUrl}/contact-gehad/${a.inwoner_token}` },
      soort: 'inwoner-vraag',
      aanvraagId: a.id,
    });
    await db.query('update aanvraag set inwoner_gevraagd_op = $2 where id = $1', [a.id, nu]);
    uit.gevraagd++;
  }

  const verlopen = await db.query<{ id: number }>('select id from aanvraag where gewist_op is null and vervalt_op <= $1', [nu]);
  for (const a of verlopen.rows) {
    await wisAanvraag(db, a.id, nu);
    uit.gewist++;
  }
  await db.query("delete from mail_uit where verstuurd_op is not null and verstuurd_op < $1", [dagenTerug(nu, 90)]);
  return uit;
}
