import pg from 'pg';

const url = process.env.DATABASE_URL;

export const pool: pg.Pool | null = url ? new pg.Pool({ connectionString: url, max: 5 }) : null;

// Wordt bij elke start uitgevoerd; elke opdracht mag dus vaker draaien.
const schema = `
create table if not exists aanbieder (
  sleutel text primary key,
  gemeente text not null,
  rubriek text not null default '',
  categorie text not null default '',
  bron_cms_id text not null default '',
  bron_zichtbaar boolean not null default true,
  soort text not null default '',
  naam text not null,
  aanbod text not null default '',
  omschrijving text not null default '',
  adres text not null default '',
  telefoon text not null default '',
  email text not null default '',
  website text not null default '',
  zoekwoorden text not null default '',
  lid boolean not null default false,
  lid_klant text not null default '',
  lid_pakket text not null default '',
  bijgewerkt timestamptz not null default now()
);
create index if not exists aanbieder_gemeente on aanbieder (gemeente, rubriek, categorie);

create table if not exists vraag (
  id bigserial primary key,
  gemeente text not null,
  tijd timestamptz not null default now(),
  tekst text not null,
  kanaal text not null default '',
  soort text not null default '',
  uitkomst text not null default '',
  getoond jsonb not null default '[]'::jsonb,
  duur_ms integer not null default 0
);
create index if not exists vraag_gemeente_tijd on vraag (gemeente, tijd);
`;

export async function migreer(): Promise<boolean> {
  if (!pool) return false;
  await pool.query(schema);
  return true;
}

export async function dbWerkt(): Promise<boolean> {
  if (!pool) return false;
  try {
    await pool.query('select 1');
    return true;
  } catch {
    return false;
  }
}
