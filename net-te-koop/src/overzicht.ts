import type { Db } from './db.js';
import type { Gemeente } from './gemeente.js';
import { datumNl, dagenTerug } from './tijd.js';

export interface OverzichtWoning {
  id: number;
  straat: string;
  huisnummer: string | null;
  plaats: string | null;
  gebiedSleutel: string | null;
  gebiedNaam: string | null;
  vraagprijs: number | null;
  prijsToevoeging: string | null;
  tekst: string | null;
  fotoId: number | null;
  status: string;
  nieuwVanaf: Date | null;
  verkochtOp: Date | null;
  verkoopprijs: number | null;
  makelaarId: number;
  makelaarNaam: string;
  logoUrl: string | null;
  partner: boolean;
}

export interface Partner {
  id: number;
  naam: string;
}

export interface Overzicht {
  nieuw: OverzichtWoning[];
  verkocht: OverzichtWoning[];
  kantoren: { naam: string; partner: boolean }[];
  bijgewerkt: Date | null;
  gebieden: { sleutel: string; naam: string; aantal: number }[];
  partners: Partner[];
  gekozenGebied: string | null;
}

const TOESTEMMING = `exists (select 1 from toestemming t where t.makelaar_id = m.id and t.ingetrokken_op is null and (t.onderdelen->>'aanbod') = 'true')`;

/** Partners die aanvragen kunnen ontvangen: lidmaatschap loopt nog en er is een aanvraagadres. */
export async function partners(db: Db, g: Gemeente, nu: Date): Promise<Partner[]> {
  const r = await db.query<Partner>(
    `select id, naam from makelaar where gemeente_id = $1 and partner_tot >= $2::date and aanvraag_email is not null and aanvraag_email <> '' order by id`,
    [g.id, datumNl(nu)],
  );
  return r.rows;
}

export async function haalOverzicht(db: Db, g: Gemeente, nu: Date, gebied?: string | null): Promise<Overzicht> {
  const stilGrens = dagenTerug(nu, 2);
  const rijen = await db.query<any>(
    `select w.*, m.naam as makelaar_naam, m.logo_url, m.partner_tot, geb.naam as gebied_naam, geb.sleutel as gebied_sleutel
       from woning w
       join makelaar m on m.id = w.makelaar_id
       join bron b on b.id = w.bron_id
       left join gebied geb on geb.id = w.gebied_id
      where w.gemeente_id = $1
        and b.actief and b.laatste_succes_op >= $2
        and ${TOESTEMMING}
        and ((w.status in ('beschikbaar','onder_bod') and w.nieuw_vanaf >= $3)
          or (w.status in ('verkocht_ov','verkocht') and w.verkocht_op >= $4))
      order by coalesce(w.verkocht_op, w.nieuw_vanaf) desc, w.id desc`,
    [g.id, stilGrens, dagenTerug(nu, g.instellingen.nieuwDagen), dagenTerug(nu, g.instellingen.verkochtDagen)],
  );
  const vandaag = datumNl(nu);
  const alle: OverzichtWoning[] = rijen.rows.map((r) => ({
    id: r.id,
    straat: r.straat,
    huisnummer: r.huisnummer,
    plaats: r.plaats,
    gebiedSleutel: r.gebied_sleutel,
    gebiedNaam: r.gebied_naam,
    vraagprijs: r.vraagprijs,
    prijsToevoeging: r.prijs_toevoeging,
    tekst: r.tekst,
    fotoId: r.foto_id,
    status: r.status,
    nieuwVanaf: r.nieuw_vanaf ? new Date(r.nieuw_vanaf) : null,
    verkochtOp: r.verkocht_op ? new Date(r.verkocht_op) : null,
    verkoopprijs: r.verkoopprijs,
    makelaarId: r.makelaar_id,
    makelaarNaam: r.makelaar_naam,
    logoUrl: r.logo_url,
    partner: !!r.partner_tot && r.partner_tot >= vandaag,
  }));

  const kantoren = await db.query<any>(
    `select m.naam, m.partner_tot, (select max(b.laatste_succes_op) from bron b where b.makelaar_id = m.id and b.actief) as bijgewerkt
       from makelaar m
      where m.gemeente_id = $1 and ${TOESTEMMING}
        and exists (select 1 from bron b where b.makelaar_id = m.id and b.actief and b.laatste_succes_op >= $2)
      order by m.naam`,
    [g.id, stilGrens],
  );
  const tijden = kantoren.rows.map((k) => (k.bijgewerkt ? new Date(k.bijgewerkt).getTime() : 0)).filter(Boolean);

  const gekozen = gebied && g.instellingen.gebieden.some((x) => x.sleutel === gebied) ? gebied : null;
  const past = (w: OverzichtWoning) => !gekozen || w.gebiedSleutel === gekozen;
  const isVerkocht = (w: OverzichtWoning) => w.status === 'verkocht_ov' || w.status === 'verkocht';
  return {
    nieuw: alle.filter((w) => !isVerkocht(w) && past(w)),
    verkocht: alle.filter((w) => isVerkocht(w) && past(w)),
    kantoren: kantoren.rows.map((k) => ({ naam: k.naam, partner: !!k.partner_tot && k.partner_tot >= vandaag })),
    bijgewerkt: tijden.length ? new Date(Math.max(...tijden)) : null,
    gebieden: g.instellingen.gebieden.map((x) => ({ sleutel: x.sleutel, naam: x.naam, aantal: alle.filter((w) => w.gebiedSleutel === x.sleutel).length })),
    partners: await partners(db, g, nu),
    gekozenGebied: gekozen,
  };
}

const BOT = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|headless|scan|fetch|http-client/i;
export const isBot = (userAgent: string | undefined) => !userAgent || BOT.test(userAgent);

export async function telWeergaven(db: Db, nu: Date, woningIds: number[]): Promise<void> {
  if (!woningIds.length) return;
  await db.query(
    `insert into telling (dag, woning_id, soort, aantal)
     select $1::date, x, 'weergave', 1 from unnest($2::int[]) as x
     on conflict (dag, woning_id, soort) do update set aantal = telling.aantal + 1`,
    [datumNl(nu), woningIds],
  );
}

export async function telDoorklik(db: Db, nu: Date, woningId: number): Promise<void> {
  await db.query(
    `insert into telling (dag, woning_id, soort, aantal) values ($1::date, $2, 'doorklik', 1)
     on conflict (dag, woning_id, soort) do update set aantal = telling.aantal + 1`,
    [datumNl(nu), woningId],
  );
}

export async function telPagina(db: Db, nu: Date, gemeenteId: string, pagina: string): Promise<void> {
  await db.query(
    `insert into pagina_telling (dag, gemeente_id, pagina, aantal) values ($1::date, $2, $3, 1)
     on conflict (dag, gemeente_id, pagina) do update set aantal = pagina_telling.aantal + 1`,
    [datumNl(nu), gemeenteId, pagina],
  );
}

export interface MaandCijfer {
  makelaarId: number;
  makelaar: string;
  partner: boolean;
  woningen: number;
  weergaven: number;
  doorkliks: number;
  bezichtigingen: number;
  waardebepalingen: number;
  bekeken: number;
  gereageerd: number;
  reactieUren: number | null;
  inwonerJa: number;
  inwonerNee: number;
}

/** Wat kreeg elk kantoor in een maand (JJJJ-MM)? */
export async function maandCijfers(db: Db, g: Gemeente, maand: string, nu: Date): Promise<MaandCijfer[]> {
  const van = `${maand}-01`;
  const kantoren = await db.query<any>('select id, naam, partner_tot from makelaar where gemeente_id = $1 order by naam', [g.id]);
  const tellingen = await db.query<any>(
    `select w.makelaar_id, t.soort, sum(t.aantal)::int as n, count(distinct t.woning_id)::int as woningen
       from telling t join woning w on w.id = t.woning_id
      where w.gemeente_id = $1 and t.dag >= $2::date and t.dag < ($2::date + interval '1 month')
      group by w.makelaar_id, t.soort`,
    [g.id, van],
  );
  const aanvragen = await db.query<any>(
    `select o.makelaar_id, a.soort,
            count(*)::int as n,
            count(o.bekeken_op)::int as bekeken,
            count(o.gereageerd_op)::int as gereageerd,
            avg(extract(epoch from (o.gereageerd_op - o.verstuurd_op)) / 3600.0) as uren,
            count(*) filter (where a.inwoner_antwoord = 'ja')::int as ja,
            count(*) filter (where a.inwoner_antwoord = 'nee')::int as nee
       from aanvraag_ontvanger o join aanvraag a on a.id = o.aanvraag_id
      where a.gemeente_id = $1 and a.aangemaakt_op >= $2::date and a.aangemaakt_op < ($2::date + interval '1 month')
      group by o.makelaar_id, a.soort`,
    [g.id, van],
  );
  const vandaag = datumNl(nu);
  return kantoren.rows.map((k) => {
    const t = (soort: string) => tellingen.rows.find((x) => x.makelaar_id === k.id && x.soort === soort);
    const a = aanvragen.rows.filter((x) => x.makelaar_id === k.id);
    const som = (veld: string) => a.reduce((s, x) => s + Number(x[veld] ?? 0), 0);
    const metUren = a.filter((x) => x.uren != null && Number(x.gereageerd) > 0);
    const gereageerd = som('gereageerd');
    return {
      makelaarId: k.id,
      makelaar: k.naam,
      partner: !!k.partner_tot && k.partner_tot >= vandaag,
      woningen: t('weergave')?.woningen ?? 0,
      weergaven: t('weergave')?.n ?? 0,
      doorkliks: t('doorklik')?.n ?? 0,
      bezichtigingen: Number(a.find((x) => x.soort === 'bezichtiging')?.n ?? 0),
      waardebepalingen: Number(a.find((x) => x.soort === 'waardebepaling')?.n ?? 0),
      bekeken: som('bekeken'),
      gereageerd,
      reactieUren: gereageerd ? Math.round((metUren.reduce((s, x) => s + Number(x.uren) * Number(x.gereageerd), 0) / gereageerd) * 10) / 10 : null,
      inwonerJa: som('ja'),
      inwonerNee: som('nee'),
    };
  });
}
