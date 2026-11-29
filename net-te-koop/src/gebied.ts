import type { Db } from './db.js';
import { gebiedId, type Gemeente } from './gemeente.js';

export interface AdresInvoer {
  straat?: string;
  huisnummer?: string;
  postcode?: string;
  plaats?: string;
}

export interface PdokAdres {
  woonplaats: string;
  wijkcode: string;
  buurt?: string;
  postcode?: string;
}

export interface GebiedUitkomst {
  gevonden: boolean;
  gebiedId: string | null;
  woonplaats?: string;
  wijkcode?: string;
  buurt?: string;
  postcode?: string;
}

export type Haal = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

const PDOK = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free';

export const normPostcode = (p?: string) => (p ?? '').toUpperCase().replace(/\s+/g, '');

/** "Slotlaan 12 A" wordt { straat: "Slotlaan", huisnummer: "12 A" }. */
export function splitsAdres(adres: string): { straat: string; huisnummer?: string } {
  const schoon = adres.replace(/\s+/g, ' ').trim();
  const m = schoon.match(/^(.*?\D)[\s,]+(\d+[\s\-\/]*[0-9A-Za-z\-\/ ]*)$/);
  if (!m) return { straat: schoon };
  return { straat: m[1].replace(/,$/, '').trim(), huisnummer: m[2].trim() };
}

const eersteGetal = (t?: string) => (t ?? '').match(/\d+/)?.[0];

/**
 * De regel: de woonplaats bepaalt de kern; valt het adres in de hoofdplaats, dan bepaalt de CBS-wijk.
 * Woonplaatsregels gaan dus altijd voor wijkregels.
 */
export function kiesGebied(g: Gemeente, a: { woonplaats?: string; wijkcode?: string }): string | null {
  const wp = (a.woonplaats ?? '').toLowerCase();
  for (const r of g.instellingen.gebieden) {
    if (wp && (r.woonplaatsen ?? []).some((w) => w.toLowerCase() === wp)) return r.sleutel;
  }
  for (const r of g.instellingen.gebieden) {
    if (a.wijkcode && (r.wijkcodes ?? []).includes(a.wijkcode)) return r.sleutel;
  }
  return null;
}

export function pdokUrl(gemeenteNaam: string, a: AdresInvoer): string | null {
  const p = new URLSearchParams();
  const pc = normPostcode(a.postcode);
  const nr = eersteGetal(a.huisnummer);
  p.append('fq', 'type:adres');
  p.append('fq', `gemeentenaam:"${gemeenteNaam}"`);
  if (/^\d{4}[A-Z]{2}$/.test(pc) && nr) {
    p.set('q', '*:*');
    p.append('fq', `postcode:${pc}`);
    p.append('fq', `huisnummer:${nr}`);
  } else if (a.straat && nr) {
    p.set('q', `"${a.straat.replace(/"/g, '')}" ${nr} ${a.plaats ?? ''}`.trim());
    p.append('fq', `huisnummer:${nr}`);
  } else if (a.straat) {
    p.set('q', `"${a.straat.replace(/"/g, '')}" ${a.plaats ?? ''}`.trim());
  } else {
    return null;
  }
  p.set('rows', '1');
  p.set('fl', 'woonplaatsnaam,wijkcode,wijknaam,buurtnaam,postcode,straatnaam,huisnummer');
  return `${PDOK}?${p.toString()}`;
}

export async function zoekPdok(gemeenteNaam: string, a: AdresInvoer, haal: Haal = fetch as any): Promise<PdokAdres | null> {
  const url = pdokUrl(gemeenteNaam, a);
  if (!url) return null;
  const antwoord = await haal(url);
  if (!antwoord.ok) throw new Error(`PDOK gaf status ${antwoord.status}`);
  const doc = (await antwoord.json())?.response?.docs?.[0];
  if (!doc) return null;
  return { woonplaats: doc.woonplaatsnaam, wijkcode: doc.wijkcode, buurt: doc.buurtnaam, postcode: doc.postcode };
}

function sleutelVan(g: Gemeente, a: AdresInvoer): string {
  const pc = normPostcode(a.postcode);
  const nr = eersteGetal(a.huisnummer) ?? '';
  const deel = pc ? `${pc}|${nr}` : `${(a.straat ?? '').toLowerCase()}|${nr}|${(a.plaats ?? '').toLowerCase()}`;
  return `${g.id}|${deel}`;
}

/** Zoekt het gebied bij een adres, met tussenopslag zodat PDOK per adres maar één keer wordt gevraagd. */
export async function bepaalGebied(db: Db, g: Gemeente, a: AdresInvoer, haal?: Haal): Promise<GebiedUitkomst> {
  const sleutel = sleutelVan(g, a);
  const bekend = await db.query<any>('select * from adres_gebied where sleutel = $1', [sleutel]);
  if (bekend.rows[0]) {
    const r = bekend.rows[0];
    return { gevonden: r.gevonden, gebiedId: r.gebied_id, woonplaats: r.woonplaats, wijkcode: r.wijkcode, buurt: r.buurt, postcode: r.postcode };
  }
  const pdok = await zoekPdok(g.instellingen.pdokGemeente, a, haal);
  const gekozen = pdok ? kiesGebied(g, pdok) : null;
  const uit: GebiedUitkomst = {
    gevonden: !!pdok,
    gebiedId: gekozen ? gebiedId(g.id, gekozen) : null,
    woonplaats: pdok?.woonplaats,
    wijkcode: pdok?.wijkcode,
    buurt: pdok?.buurt,
    postcode: pdok?.postcode,
  };
  await db.query(
    `insert into adres_gebied (sleutel, gebied_id, woonplaats, wijkcode, buurt, postcode, gevonden)
     values ($1,$2,$3,$4,$5,$6,$7) on conflict (sleutel) do nothing`,
    [sleutel, uit.gebiedId, uit.woonplaats ?? null, uit.wijkcode ?? null, uit.buurt ?? null, uit.postcode ?? null, uit.gevonden],
  );
  return uit;
}
