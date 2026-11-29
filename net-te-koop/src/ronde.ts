import type { Db } from './db.js';
import { bepaalGebied, normPostcode, splitsAdres, type Haal } from './gebied.js';
import type { Gemeente } from './gemeente.js';
import { lezers } from './lezers/index.js';
import type { BronRij, GelezenWoning, Lezer, Ophaler } from './lezers/soorten.js';
import { datumNl, dagenTerug } from './tijd.js';

export interface RondeOpties {
  nu?: Date;
  ophaler: Ophaler;
  pdok?: Haal;
  alleenBron?: number;
  extraLezers?: Record<string, Lezer>;
}

export interface RondeUitkomst {
  bronId: number;
  makelaar: string;
  gelukt: boolean;
  overgeslagen?: string;
  aantal?: number;
  nieuw?: number;
  verkocht?: number;
  verdwenen?: number;
  fout?: string;
}

const TE_KOOP = ['beschikbaar', 'onder_bod'];
const VERKOCHT = ['verkocht_ov', 'verkocht'];
const MAX_FOTO = 3 * 1024 * 1024;

/** Geldige toestemming: gegeven, niet ingetrokken, en voor het uitlezen van aanbod. */
export async function geldigeToestemming(db: Db, makelaarId: number): Promise<{ aanbod: boolean; fotoTekst: boolean; verkoopprijs: boolean } | null> {
  const r = await db.query<any>(
    'select onderdelen from toestemming where makelaar_id = $1 and ingetrokken_op is null order by gegeven_op desc limit 1',
    [makelaarId],
  );
  if (!r.rows[0]) return null;
  const o = typeof r.rows[0].onderdelen === 'string' ? JSON.parse(r.rows[0].onderdelen) : r.rows[0].onderdelen;
  if (!o?.aanbod) return null;
  return { aanbod: true, fotoTekst: !!o.foto_tekst, verkoopprijs: !!o.verkoopprijs };
}

/** Draait de ophaalronde voor alle actieve bronnen. Een fout bij één kantoor raakt de andere niet. */
export async function draaiRonde(db: Db, gemeenten: Gemeente[], opties: RondeOpties): Promise<RondeUitkomst[]> {
  const nu = opties.nu ?? new Date();
  const bronnen = await db.query<any>(
    `select b.*, m.naam as makelaar_naam, m.gemeente_id, m.partner_tot
       from bron b join makelaar m on m.id = b.makelaar_id
      where b.actief ${opties.alleenBron ? 'and b.id = $1' : ''} order by b.id`,
    opties.alleenBron ? [opties.alleenBron] : [],
  );
  const uit: RondeUitkomst[] = [];
  for (const b of bronnen.rows) {
    const gemeente = gemeenten.find((g) => g.id === b.gemeente_id);
    if (!gemeente) continue;
    uit.push(await verwerkBron(db, gemeente, b, nu, opties));
  }
  return uit;
}

async function verwerkBron(db: Db, g: Gemeente, b: any, nu: Date, opties: RondeOpties): Promise<RondeUitkomst> {
  const basisUitkomst = { bronId: b.id as number, makelaar: b.makelaar_naam as string };
  const toestemming = await geldigeToestemming(db, b.makelaar_id);
  if (!toestemming) return { ...basisUitkomst, gelukt: false, overgeslagen: 'geen geldige toestemming' };

  const ronde = await db.query<{ id: number }>('insert into ronde (bron_id, gestart_op) values ($1,$2) returning id', [b.id, nu]);
  const rondeId = ronde.rows[0].id;
  await db.query('update bron set laatste_poging_op = $2 where id = $1', [b.id, nu]);
  try {
    const lezer = { ...lezers, ...(opties.extraLezers ?? {}) }[b.soort as string];
    if (!lezer) throw new Error(`er is nog geen lezer voor "${b.soort}"`);
    const instellingen = typeof b.instellingen === 'string' ? JSON.parse(b.instellingen) : b.instellingen;
    const bron: BronRij = { id: b.id, makelaar_id: b.makelaar_id, soort: b.soort, adres: b.adres, instellingen };
    const gelezen = schoon(await lezer.lees(bron, opties.ophaler));

    // Plotseling niets meer terwijl er gisteren nog aanbod stond: dat is een storing, niet "alles verkocht".
    if (gelezen.length === 0 && (b.laatste_aantal ?? 0) >= 3) throw new Error('plotseling nul woningen; behandeld als storing');

    const eersteRonde = !b.eerste_ronde_op;
    const partner = !!b.partner_tot && b.partner_tot >= datumNl(nu);
    const magFotoTekst = partner && toestemming.fotoTekst;
    let nieuw = 0;
    let verkocht = 0;

    for (const w of gelezen) {
      const bestaand = await db.query<any>('select * from woning where bron_id = $1 and bron_sleutel = $2', [b.id, w.sleutel]);
      const oud = bestaand.rows[0];
      const tekst = magFotoTekst ? (w.tekst ?? null) : null;
      const verkoopprijs = toestemming.verkoopprijs && VERKOCHT.includes(w.status) ? (w.verkoopprijs ?? null) : null;
      if (!oud) {
        const { straat, huisnummer } = splitsAdres(w.adres);
        const nieuwVanaf = bepaalNieuwVanaf(w, eersteRonde, nu, g.instellingen.nieuwDagen);
        const plek = await zoekGebied(db, g, { straat, huisnummer, postcode: w.postcode, plaats: w.plaats }, opties.pdok);
        const r = await db.query<{ id: number }>(
          `insert into woning (bron_id, makelaar_id, gemeente_id, bron_sleutel, straat, huisnummer, postcode, plaats, gebied_id, buurt,
                               vraagprijs, prijs_toevoeging, url, tekst, status, basis, aangemeld_op, eerst_gezien, laatst_gezien, nieuw_vanaf, verkoopprijs)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,$19,$20) returning id`,
          [b.id, b.makelaar_id, g.id, w.sleutel, straat, huisnummer ?? null, normPostcode(w.postcode) || plek?.postcode || null, w.plaats ?? plek?.woonplaats ?? null,
           plek?.gebiedId ?? null, plek?.buurt ?? null, w.vraagprijs ?? null, w.prijsToevoeging ?? null, w.url, tekst, w.status, eersteRonde,
           w.aangemeldOp ?? null, nu, nieuwVanaf, verkoopprijs],
        );
        await db.query('insert into status_wijziging (woning_id, van, naar, op) values ($1,null,$2,$3)', [r.rows[0].id, w.status, nu]);
        if (nieuwVanaf) nieuw++;
        if (magFotoTekst && w.fotoUrl && TE_KOOP.includes(w.status)) await bewaarFoto(db, r.rows[0].id, w.fotoUrl, opties.ophaler);
        continue;
      }

      let verkochtOp: Date | null = oud.verkocht_op;
      if (oud.status !== w.status) {
        await db.query('insert into status_wijziging (woning_id, van, naar, op) values ($1,$2,$3,$4)', [oud.id, oud.status, w.status, nu]);
        if (VERKOCHT.includes(w.status) && TE_KOOP.includes(oud.status) && !oud.verkocht_op) {
          verkochtOp = nu;
          verkocht++;
        }
        // Koop ging niet door: de woning is weer te koop, maar telt niet opnieuw als nieuw.
        if (TE_KOOP.includes(w.status) && VERKOCHT.includes(oud.status)) verkochtOp = null;
      }
      let gebied = oud.gebied_id as string | null;
      let buurt = oud.buurt as string | null;
      if (!gebied) {
        const plek = await zoekGebied(db, g, { straat: oud.straat, huisnummer: oud.huisnummer, postcode: w.postcode ?? oud.postcode, plaats: w.plaats ?? oud.plaats }, opties.pdok);
        gebied = plek?.gebiedId ?? null;
        buurt = plek?.buurt ?? null;
      }
      await db.query(
        `update woning set status = $2, vraagprijs = $3, prijs_toevoeging = $4, url = $5, tekst = $6, laatst_gezien = $7,
                           verkocht_op = $8, verdwenen_op = null, gebied_id = $9, buurt = $10, verkoopprijs = $11
          where id = $1`,
        [oud.id, w.status, w.vraagprijs ?? null, w.prijsToevoeging ?? null, w.url, tekst, nu, verkochtOp, gebied, buurt, verkoopprijs],
      );
      if (VERKOCHT.includes(w.status) && oud.foto_id) await verwijderFoto(db, oud.id, oud.foto_id);
      else if (magFotoTekst && w.fotoUrl && TE_KOOP.includes(w.status) && w.fotoUrl !== oud.foto_bron_url) await bewaarFoto(db, oud.id, w.fotoUrl, opties.ophaler);
      else if (!magFotoTekst && oud.foto_id) await verwijderFoto(db, oud.id, oud.foto_id);
    }

    // Wat niet meer in de bron staat, verdwijnt dezelfde dag uit het overzicht. Het telt niet als verkocht.
    const sleutels = gelezen.map((w) => w.sleutel);
    const weg = await db.query<{ id: number; status: string; foto_id: number | null }>(
      `select id, status, foto_id from woning where bron_id = $1 and status <> 'verdwenen' and not (bron_sleutel = any($2::text[]))`,
      [b.id, sleutels],
    );
    for (const w of weg.rows) {
      await db.query(`update woning set status = 'verdwenen', verdwenen_op = $2 where id = $1`, [w.id, nu]);
      await db.query(`insert into status_wijziging (woning_id, van, naar, op) values ($1,$2,'verdwenen',$3)`, [w.id, w.status, nu]);
      if (w.foto_id) await verwijderFoto(db, w.id, w.foto_id);
    }

    await db.query(
      `update bron set eerste_ronde_op = coalesce(eerste_ronde_op, $2), laatste_succes_op = $2, laatste_aantal = $3, laatste_fout = null where id = $1`,
      [b.id, nu, gelezen.length],
    );
    await db.query(
      'update ronde set klaar_op = $2, gelukt = true, aantal = $3, nieuw = $4, verkocht = $5, verdwenen = $6 where id = $1',
      [rondeId, new Date(), gelezen.length, nieuw, verkocht, weg.rows.length],
    );
    await db.query(`update melding set afgehandeld_op = $2 where soort = $1 and afgehandeld_op is null`, [`bron-stil-${b.id}`, nu]);
    return { ...basisUitkomst, gelukt: true, aantal: gelezen.length, nieuw, verkocht, verdwenen: weg.rows.length };
  } catch (e: any) {
    const fout = String(e?.message ?? e).slice(0, 500);
    await db.query('update bron set laatste_fout = $2 where id = $1', [b.id, fout]);
    await db.query('update ronde set klaar_op = $2, gelukt = false, fout = $3 where id = $1', [rondeId, new Date(), fout]);
    // Twee dagen geen geslaagde ronde: het kantoor wordt verborgen (zie overzicht) en de beheerder krijgt een melding.
    const laatste = b.laatste_succes_op ? new Date(b.laatste_succes_op) : null;
    if (!laatste || laatste < dagenTerug(nu, 2)) {
      const soort = `bron-stil-${b.id}`;
      const open = await db.query('select 1 from melding where soort = $1 and afgehandeld_op is null', [soort]);
      if (!open.rows.length) {
        await db.query('insert into melding (gemeente_id, soort, tekst, op) values ($1,$2,$3,$4)', [
          g.id, soort, `${b.makelaar_naam}: al twee dagen geen geslaagde ophaalronde (${fout}). Het aanbod van dit kantoor is verborgen.`, nu,
        ]);
      }
    }
    return { ...basisUitkomst, gelukt: false, fout };
  }
}

/** Verwijdert dubbele en onbruikbare rijen. */
function schoon(lijst: GelezenWoning[]): GelezenWoning[] {
  const uit = new Map<string, GelezenWoning>();
  for (const w of lijst) {
    if (!w?.sleutel || !w.adres?.trim() || !/^https?:\/\//i.test(w.url ?? '')) continue;
    uit.set(w.sleutel, w);
  }
  return [...uit.values()];
}

/**
 * Vanaf wanneer telt een woning als nieuw?
 * - Bij de eerste ronde van een kantoor is alles basisaanbod, tenzij de bron zelf een recente aanmelddatum geeft.
 * - Daarna is een woning nieuw op de dag dat we haar voor het eerst zien, tenzij de bron zegt dat ze ouder is.
 * - Een woning die al verkocht is als we haar voor het eerst zien, is niet nieuw.
 */
function bepaalNieuwVanaf(w: GelezenWoning, eersteRonde: boolean, nu: Date, nieuwDagen: number): Date | null {
  if (!TE_KOOP.includes(w.status)) return null;
  const grens = dagenTerug(nu, nieuwDagen);
  if (w.aangemeldOp && /^\d{4}-\d{2}-\d{2}$/.test(w.aangemeldOp)) {
    const d = new Date(`${w.aangemeldOp}T12:00:00+01:00`);
    return d >= grens && d <= nu ? d : d > nu ? nu : null;
  }
  return eersteRonde ? null : nu;
}

async function zoekGebied(db: Db, g: Gemeente, a: { straat?: string; huisnummer?: string; postcode?: string; plaats?: string }, pdok?: Haal) {
  try {
    return await bepaalGebied(db, g, a, pdok);
  } catch {
    return null; // PDOK even niet bereikbaar: bij de volgende ronde opnieuw.
  }
}

async function bewaarFoto(db: Db, woningId: number, url: string, ophaler: Ophaler) {
  try {
    const f = await ophaler.bestand(url, MAX_FOTO);
    if (!f) return;
    const oud = await db.query<{ foto_id: number | null }>('select foto_id from woning where id = $1', [woningId]);
    const r = await db.query<{ id: number }>('insert into foto (mime, data) values ($1,$2) returning id', [f.mime, f.data]);
    await db.query('update woning set foto_id = $2, foto_bron_url = $3 where id = $1', [woningId, r.rows[0].id, url]);
    if (oud.rows[0]?.foto_id) await db.query('delete from foto where id = $1', [oud.rows[0].foto_id]);
  } catch {
    // Geen foto is geen reden om de ronde te laten mislukken.
  }
}

async function verwijderFoto(db: Db, woningId: number, fotoId: number) {
  await db.query('update woning set foto_id = null, foto_bron_url = null where id = $1', [woningId]);
  await db.query('delete from foto where id = $1', [fotoId]);
}

export interface Steekproef {
  gelijk: boolean;
  inBron: number;
  bijOns: number;
  ontbreekt: string[];
  teVeel: string[];
  statusVerschil: string[];
}

/**
 * Steekproef: leest de bron van één kantoor nu opnieuw en vergelijkt met wat wij hebben.
 * Wijzigt niets. Gelijk betekent: geen woning ontbreekt, er staat niets te veel en elke status klopt.
 */
export async function steekproef(db: Db, makelaarId: number, ophaler: Ophaler, extraLezers: Record<string, Lezer> = {}): Promise<Steekproef> {
  if (!(await geldigeToestemming(db, makelaarId))) throw new Error('geen geldige toestemming');
  const b = (await db.query<any>('select * from bron where makelaar_id = $1 order by id limit 1', [makelaarId])).rows[0];
  if (!b) throw new Error('dit kantoor heeft nog geen bron');
  const lezer = { ...lezers, ...extraLezers }[b.soort as string];
  if (!lezer) throw new Error(`er is nog geen lezer voor "${b.soort}"`);
  const instellingen = typeof b.instellingen === 'string' ? JSON.parse(b.instellingen) : b.instellingen;
  const gelezen = schoon(await lezer.lees({ id: b.id, makelaar_id: b.makelaar_id, soort: b.soort, adres: b.adres, instellingen }, ophaler));
  const ons = (await db.query<any>("select bron_sleutel, straat, huisnummer, status from woning where bron_id = $1 and status <> 'verdwenen'", [b.id])).rows;
  const perSleutel = new Map(ons.map((w) => [w.bron_sleutel as string, w]));
  const inBron = new Set(gelezen.map((w) => w.sleutel));
  const ontbreekt = gelezen.filter((w) => !perSleutel.has(w.sleutel)).map((w) => w.adres);
  const teVeel = ons.filter((w) => !inBron.has(w.bron_sleutel)).map((w) => [w.straat, w.huisnummer].filter(Boolean).join(' '));
  const statusVerschil = gelezen
    .filter((w) => perSleutel.has(w.sleutel) && perSleutel.get(w.sleutel)!.status !== w.status)
    .map((w) => `${w.adres} (bron: ${w.status}, bij ons: ${perSleutel.get(w.sleutel)!.status})`);
  return { gelijk: !ontbreekt.length && !teVeel.length && !statusVerschil.length, inBron: gelezen.length, bijOns: ons.length, ontbreekt, teVeel, statusVerschil };
}
