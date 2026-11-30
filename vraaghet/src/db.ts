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

alter table aanbieder add column if not exists openingstijden text not null default '';
alter table aanbieder add column if not exists tekst text not null default '';

-- Pagina's zoals ze uit het CMS zijn gelezen. Hieruit worden aanbieders en activiteiten afgeleid.
create table if not exists bron_pagina (
  sleutel text primary key,
  gemeente text not null,
  rubriek text not null default '',
  cms_id text not null default '',
  titel text not null default '',
  html text not null default '',
  live boolean not null default true,
  lijst_tekst text not null default '',
  extra text not null default '',
  bijgewerkt timestamptz not null default now()
);
create index if not exists bron_pagina_gemeente on bron_pagina (gemeente, rubriek);

create table if not exists activiteit (
  sleutel text primary key,
  gemeente text not null,
  bron_cms_id text not null default '',
  zichtbaar boolean not null default true,
  titel text not null,
  begin_datum text not null default '',
  begin_tijd text not null default '',
  eind_datum text not null default '',
  eind_tijd text not null default '',
  locatie text not null default '',
  adres text not null default '',
  omschrijving text not null default '',
  website text not null default '',
  tekst text not null default '',
  bijgewerkt timestamptz not null default now()
);
create index if not exists activiteit_gemeente on activiteit (gemeente, begin_datum);

-- Een tik op bellen, website of route bij een kaart. Zonder gegevens over de persoon.
create table if not exists klik (
  id bigserial primary key,
  gemeente text not null,
  tijd timestamptz not null default now(),
  aanbieder text not null,
  soort text not null
);
create index if not exists klik_gemeente_tijd on klik (gemeente, tijd);

-- Een aanvraag van een inwoner aan een of meer bedrijven. Alleen hier staan contactgegevens.
create table if not exists aanvraag (
  id bigserial primary key,
  sleutel text unique not null,
  gemeente text not null,
  tijd timestamptz not null default now(),
  vraag text not null default '',
  toelichting text not null default '',
  naam text not null default '',
  email text not null default '',
  telefoon text not null default '',
  zorg boolean not null default false,
  kanaal text not null default '',
  opvolging_verstuurd timestamptz,
  verwijderd timestamptz
);
create index if not exists aanvraag_gemeente_tijd on aanvraag (gemeente, tijd);

create table if not exists aanvraag_ontvanger (
  id bigserial primary key,
  aanvraag_id bigint not null references aanvraag(id) on delete cascade,
  sleutel text unique not null,
  aanbieder text not null,
  naam text not null default '',
  telefoon text not null default '',
  verstuurd timestamptz,
  verstuurd_aan text not null default '',
  mail_fout text not null default '',
  bekeken timestamptz,
  reactie text not null default '',
  reactie_tijd timestamptz
);
create index if not exists aanvraag_ontvanger_aanvraag on aanvraag_ontvanger (aanvraag_id);
alter table aanvraag_ontvanger add column if not exists bedoeld_adres text not null default '';

-- Het adres waar een aanvraag voor een partner heen moet, per klant uit de ledenlijst. Staat los van de bedrijventabel, zodat een nieuwe import het niet overschrijft.
-- Welke vermelding bij welke klant uit de ledenlijst hoort, als dat niet al uit de import volgt.
create table if not exists lid_koppeling (
  gemeente text not null,
  aanbieder text not null,
  klant text not null,
  pakket text not null default '',
  bijgewerkt timestamptz not null default now(),
  primary key (gemeente, aanbieder)
);

create table if not exists lid_adres (
  gemeente text not null,
  klant text not null,
  email text not null default '',
  bijgewerkt timestamptz not null default now(),
  primary key (gemeente, klant)
);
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
