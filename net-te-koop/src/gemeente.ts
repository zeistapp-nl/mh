import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { projectMap, type Db } from './db.js';

export interface GebiedRegel {
  sleutel: string;
  naam: string;
  woonplaatsen?: string[];
  wijkcodes?: string[];
}

export interface GemeenteInstellingen {
  pdokGemeente: string;
  hoofdplaats: string;
  titel: string;
  ondertitel: string;
  kleurLicht: string;
  kleurDonker: string;
  afzenderNaam: string;
  afzenderEmail: string;
  verantwoordelijke: string;
  privacyContact: string;
  appSite: string;
  kantorenTotaal: number;
  nieuwDagen: number;
  verkochtDagen: number;
  bewaarDagen: number;
  gebieden: GebiedRegel[];
}

export interface Gemeente {
  id: string;
  naam: string;
  appNaam: string;
  hosts: string[];
  instellingen: GemeenteInstellingen;
}

interface GemeenteBestand extends Gemeente {
  kantoren?: { naam: string; website?: string; partner?: boolean }[];
}

export const slug = (tekst: string) =>
  tekst
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' en ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const nieuwToken = () => randomBytes(24).toString('base64url');

export const gebiedId = (gemeenteId: string, sleutel: string) => `${gemeenteId}:${sleutel}`;

/** Leest de bestanden in gemeenten/ en zet ze in de database. Bestaande kantoren blijven ongemoeid. */
export async function laadGemeenten(db: Db): Promise<void> {
  const map = join(projectMap, 'gemeenten');
  for (const bestand of readdirSync(map).filter((f) => f.endsWith('.json')).sort()) {
    const g = JSON.parse(readFileSync(join(map, bestand), 'utf8')) as GemeenteBestand;
    await db.query(
      `insert into gemeente (id, naam, app_naam, hosts, instellingen) values ($1,$2,$3,$4::text[],$5::jsonb)
       on conflict (id) do update set naam = excluded.naam, app_naam = excluded.app_naam, instellingen = excluded.instellingen`,
      [g.id, g.naam, g.appNaam, g.hosts ?? [], JSON.stringify(g.instellingen)],
    );
    let volgorde = 0;
    for (const geb of g.instellingen.gebieden) {
      await db.query(
        `insert into gebied (id, gemeente_id, sleutel, naam, volgorde) values ($1,$2,$3,$4,$5)
         on conflict (id) do update set naam = excluded.naam, volgorde = excluded.volgorde`,
        [gebiedId(g.id, geb.sleutel), g.id, geb.sleutel, geb.naam, volgorde++],
      );
    }
    for (const k of g.kantoren ?? []) {
      await db.query(
        `insert into makelaar (gemeente_id, naam, slug, website, partner_tot, uitnodiging_token)
         values ($1,$2,$3,$4,$5,$6) on conflict (gemeente_id, slug) do nothing`,
        [g.id, k.naam, slug(k.naam), k.website ?? null, k.partner ? '2099-12-31' : null, nieuwToken()],
      );
    }
  }
}

export async function alleGemeenten(db: Db): Promise<Gemeente[]> {
  const r = await db.query<any>('select id, naam, app_naam, hosts, instellingen from gemeente order by id');
  return r.rows.map((x) => ({
    id: x.id,
    naam: x.naam,
    appNaam: x.app_naam,
    hosts: x.hosts ?? [],
    instellingen: typeof x.instellingen === 'string' ? JSON.parse(x.instellingen) : x.instellingen,
  }));
}

/** Kiest de gemeente bij het webadres; anders de standaardgemeente. */
export function kiesGemeente(gemeenten: Gemeente[], host: string | undefined, standaard: string): Gemeente {
  const h = (host ?? '').toLowerCase().split(':')[0];
  return (
    gemeenten.find((g) => g.hosts.map((x) => x.toLowerCase()).includes(h)) ??
    gemeenten.find((g) => g.id === standaard) ??
    gemeenten[0]
  );
}
