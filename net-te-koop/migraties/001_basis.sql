-- Net te koop: basisopzet. Eén database voor alle gemeenten.

create table gemeente (
  id text primary key,
  naam text not null,
  app_naam text not null,
  hosts text[] not null default '{}',
  instellingen jsonb not null
);

create table gebied (
  id text primary key,                 -- 'zeist:centrum'
  gemeente_id text not null references gemeente(id),
  sleutel text not null,
  naam text not null,
  volgorde int not null,
  unique (gemeente_id, sleutel)
);

create table makelaar (
  id serial primary key,
  gemeente_id text not null references gemeente(id),
  naam text not null,
  slug text not null,
  website text,
  aanvraag_email text,
  logo_url text,
  partner_tot date,                    -- leeg = geen partner
  uitnodiging_token text unique not null,
  aangemaakt timestamptz not null default now(),
  unique (gemeente_id, slug)
);

-- Toestemming van het kantoor. Zonder geldige rij wordt er niets uitgelezen of getoond.
create table toestemming (
  id serial primary key,
  makelaar_id int not null references makelaar(id),
  naam_ondertekenaar text not null,
  functie text,
  email text not null,
  tekst_versie text not null,
  onderdelen jsonb not null,           -- {"aanbod":true,"foto_tekst":false,"verkoopprijs":false}
  gegeven_op timestamptz not null default now(),
  ingetrokken_op timestamptz
);

create table bron (
  id serial primary key,
  makelaar_id int not null references makelaar(id),
  soort text not null,                 -- naam van de lezer
  adres text,                          -- startadres op de eigen site of van de koppeling
  instellingen jsonb not null default '{}',
  actief boolean not null default false,
  eerste_ronde_op timestamptz,
  laatste_poging_op timestamptz,
  laatste_succes_op timestamptz,
  laatste_fout text,
  laatste_aantal int
);

create table foto (
  id serial primary key,
  mime text not null,
  data bytea not null,
  opgehaald_op timestamptz not null default now()
);

-- Geen namen van eigenaren: die slaan we nergens op.
create table woning (
  id serial primary key,
  bron_id int not null references bron(id),
  makelaar_id int not null references makelaar(id),
  gemeente_id text not null references gemeente(id),
  bron_sleutel text not null,
  straat text not null,
  huisnummer text,
  postcode text,
  plaats text,
  gebied_id text references gebied(id),
  buurt text,
  vraagprijs int,
  prijs_toevoeging text,
  url text not null,
  tekst text,                          -- korte beschrijving, alleen bij een partner
  foto_id int references foto(id),
  foto_bron_url text,
  status text not null,                -- beschikbaar | onder_bod | verkocht_ov | verkocht | verdwenen
  basis boolean not null default false,-- stond er al bij de eerste ronde van dit kantoor
  aangemeld_op date,
  eerst_gezien timestamptz not null,
  laatst_gezien timestamptz not null,
  nieuw_vanaf timestamptz,             -- vanaf wanneer de woning als nieuw telt; leeg bij basisaanbod
  verkocht_op timestamptz,
  verdwenen_op timestamptz,
  verkoopprijs int,                    -- alleen als het kantoor die zelf deelt
  unique (bron_id, bron_sleutel)
);
create index woning_overzicht on woning (gemeente_id, nieuw_vanaf desc);

create table status_wijziging (
  id serial primary key,
  woning_id int not null references woning(id),
  van text,
  naar text not null,
  op timestamptz not null
);

create table ronde (
  id serial primary key,
  bron_id int not null references bron(id),
  gestart_op timestamptz not null,
  klaar_op timestamptz,
  gelukt boolean,
  aantal int,
  nieuw int,
  verkocht int,
  verdwenen int,
  fout text
);

-- Tellingen per dag. Geen IP-adressen, geen cookies.
create table telling (
  dag date not null,
  woning_id int not null references woning(id),
  soort text not null,                 -- weergave | doorklik
  aantal int not null default 0,
  primary key (dag, woning_id, soort)
);

create table pagina_telling (
  dag date not null,
  gemeente_id text not null,
  pagina text not null,                -- overzicht | waardebepaling | bezichtiging
  aantal int not null default 0,
  primary key (dag, gemeente_id, pagina)
);

create table adres_gebied (
  sleutel text primary key,            -- gemeente + genormaliseerd adres
  gebied_id text,
  woonplaats text,
  wijkcode text,
  buurt text,
  postcode text,
  gevonden boolean not null,
  opgehaald_op timestamptz not null default now()
);

create table aanvraag (
  id serial primary key,
  gemeente_id text not null references gemeente(id),
  soort text not null,                 -- waardebepaling | bezichtiging
  woning_id int references woning(id),
  gebied_id text references gebied(id),
  naam text,
  email text,
  telefoon text,
  postcode text,
  huisnummer text,
  bericht text,
  toestemming_tekst text not null,
  toestemming_versie text not null,
  toestemming_op timestamptz not null,
  inwoner_token text unique not null,
  aangemaakt_op timestamptz not null,
  vervalt_op timestamptz not null,
  gewist_op timestamptz,
  inwoner_gevraagd_op timestamptz,
  inwoner_antwoord text,               -- ja | nee
  inwoner_antwoord_op timestamptz
);

create table aanvraag_ontvanger (
  id serial primary key,
  aanvraag_id int not null references aanvraag(id),
  makelaar_id int not null references makelaar(id),
  token text unique not null,
  verstuurd_op timestamptz,
  bekeken_op timestamptz,
  gereageerd_op timestamptz,
  herinnerd_op timestamptz,
  beheer_gemeld_op timestamptz
);

create table mail_uit (
  id serial primary key,
  gemeente_id text,
  aan text not null,
  onderwerp text not null,
  html text not null,
  tekst text not null,
  soort text not null,
  aanvraag_id int references aanvraag(id),
  aangemaakt_op timestamptz not null default now(),
  verstuurd_op timestamptz,
  fout text,
  pogingen int not null default 0
);

create table melding (
  id serial primary key,
  gemeente_id text,
  soort text not null,
  tekst text not null,
  op timestamptz not null default now(),
  afgehandeld_op timestamptz
);

-- Wanneer een vaste taak voor het laatst is gestart; voorkomt dat twee processen hetzelfde doen.
create table taak (
  naam text primary key,
  laatst timestamptz
);
