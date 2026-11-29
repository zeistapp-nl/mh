import { pool } from './db.js';

export interface Aanbieder {
  sleutel: string;
  rubriek: string;
  categorie: string;
  soort: string;
  naam: string;
  aanbod: string;
  omschrijving: string;
  adres: string;
  telefoon: string;
  email: string;
  website: string;
  zoekwoorden: string;
  lid: boolean;
  openingstijden: string;
  tekst: string;
  // Alleen bij activiteiten.
  begin_datum?: string;
  eind_datum?: string;
}

export interface Kandidaat extends Aanbieder {
  labels: string[];
  score: number;
}

interface Verzameling {
  geladen: number;
  rijen: Aanbieder[];
  activiteiten: Aanbieder[];
  labels: string[];
}

const DAGNAMEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

// "zaterdag 5 december 2026" uit "2026-12-05", zonder tijdzones.
export function datumTekst(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${DAGNAMEN[d.getUTCDay()]} ${d.getUTCDate()} ${MAANDEN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function vandaagIso(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
}

export function plusDagen(iso: string, dagen: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dagen);
  return d.toISOString().slice(0, 10);
}

interface ActiviteitRij {
  sleutel: string;
  titel: string;
  begin_datum: string;
  begin_tijd: string;
  eind_datum: string;
  eind_tijd: string;
  locatie: string;
  adres: string;
  omschrijving: string;
  website: string;
  tekst: string;
}

function wanneer(a: ActiviteitRij): string {
  let s = datumTekst(a.begin_datum);
  if (a.begin_tijd) s += `, ${a.begin_tijd} uur`;
  if (a.eind_datum && a.eind_datum !== a.begin_datum) s += ` tot en met ${datumTekst(a.eind_datum)}`;
  else if (a.eind_tijd && a.begin_tijd) s = s.replace(`${a.begin_tijd} uur`, `${a.begin_tijd} tot ${a.eind_tijd} uur`);
  return s;
}

const cache = new Map<string, Verzameling>();
const VERS_MS = 5 * 60 * 1000;

export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' en ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// De naam van de plek waar een aanbieder staat: "Rubriek > Categorie", of alleen de rubriek.
export function label(a: { rubriek: string; categorie: string }): string {
  const c = a.categorie.trim();
  return c ? `${a.rubriek.trim()} > ${c}` : a.rubriek.trim();
}

export async function laad(gemeente: string, forceer = false): Promise<Verzameling> {
  const bestaand = cache.get(gemeente);
  if (bestaand && !forceer && Date.now() - bestaand.geladen < VERS_MS) return bestaand;
  if (!pool) return bestaand ?? { geladen: Date.now(), rijen: [], activiteiten: [], labels: [] };
  const r = await pool.query(
    `select sleutel, rubriek, categorie, soort, naam, aanbod, omschrijving, adres, telefoon, email, website, zoekwoorden, lid, openingstijden, tekst
       from aanbieder where gemeente = $1 and bron_zichtbaar order by sleutel`,
    [gemeente],
  );
  const rijen = r.rows as Aanbieder[];
  const act = await pool.query(
    `select sleutel, titel, begin_datum, begin_tijd, eind_datum, eind_tijd, locatie, adres, omschrijving, website, tekst
       from activiteit where gemeente = $1 and zichtbaar and coalesce(nullif(eind_datum, ''), begin_datum) >= $2 order by begin_datum, begin_tijd`,
    [gemeente, vandaagIso()],
  );
  const activiteiten = (act.rows as ActiviteitRij[]).map(
    (a): Aanbieder => ({
      sleutel: a.sleutel,
      rubriek: 'UitAgenda',
      categorie: '',
      soort: 'activiteit',
      naam: a.titel,
      aanbod: wanneer(a),
      omschrijving: a.omschrijving,
      adres: [a.locatie, a.adres].filter(Boolean).join(', '),
      telefoon: '',
      email: '',
      website: a.website,
      zoekwoorden: '',
      lid: false,
      openingstijden: '',
      tekst: a.tekst,
      begin_datum: a.begin_datum,
      eind_datum: a.eind_datum || a.begin_datum,
    }),
  );
  const labels = [...new Set(rijen.map(label))].sort((a, b) => a.localeCompare(b, 'nl'));
  const v = { geladen: Date.now(), rijen, activiteiten, labels };
  cache.set(gemeente, v);
  return v;
}

export interface Zoekopdracht {
  categorieen: string[];
  zoekwoorden: string[];
  bedrijfsnaam: string;
  plaats: string;
  // Alleen bij een vraag naar activiteiten: de dagen waar de vraag over gaat (leeg = de komende twee weken).
  activiteiten?: { van: string; tot: string };
}

const MAX_ACTIVITEITEN = 25;

// Activiteiten binnen de gevraagde dagen; zoekwoorden bepalen de volgorde.
function zoekActiviteiten(v: Verzameling, z: Zoekopdracht, woorden: string[]): Kandidaat[] {
  if (!z.activiteiten) return [];
  const vandaag = vandaagIso();
  const van = z.activiteiten.van && z.activiteiten.van >= vandaag ? z.activiteiten.van : vandaag;
  const tot = z.activiteiten.tot && z.activiteiten.tot >= van ? z.activiteiten.tot : z.activiteiten.van ? van : plusDagen(vandaag, 14);
  const uit: Kandidaat[] = [];
  for (const a of v.activiteiten) {
    const begin = a.begin_datum || '';
    const eind = a.eind_datum || begin;
    if (eind < van || begin > tot) continue;
    const naam = norm(a.naam);
    const tekst = norm(`${a.omschrijving} ${a.tekst} ${a.adres}`);
    let score = 4;
    for (const w of woorden) {
      if (naam.includes(w)) score += 3;
      if (tekst.includes(w)) score += 2;
    }
    uit.push({ ...a, labels: ['UitAgenda'], score });
  }
  return uit.sort((a, b) => b.score - a.score || (a.begin_datum || '').localeCompare(b.begin_datum || '')).slice(0, MAX_ACTIVITEITEN);
}

const MAX_MET_TEKST = 20;
const MAX_ALLEEN_NAAM = 45;

function uitgelicht(a: Aanbieder): boolean {
  return a.soort === 'Plusvermelding' || a.soort === 'oud-uitgelicht';
}

// Zoekt kandidaten zonder AI: op gekozen categorie, bedrijfsnaam, zoekwoorden en plaats.
export function zoek(v: Verzameling, z: Zoekopdracht): Kandidaat[] {
  const gekozen = new Set(z.categorieen.map(norm));
  const woorden = [...new Set(z.zoekwoorden.map(norm).filter((w) => w.length >= 3))];
  const bedrijf = norm(z.bedrijfsnaam);
  const plaats = norm(z.plaats);
  const perNaam = new Map<string, Kandidaat>();

  for (const a of v.rijen) {
    const l = label(a);
    const naam = norm(a.naam);
    let score = 0;
    if (gekozen.has(norm(l))) score += 10;
    if (bedrijf.length >= 4 && (naam.includes(bedrijf) || (naam.length >= 4 && bedrijf.includes(naam)))) score += 8;
    if (woorden.length) {
      const cat = norm(a.categorie);
      const tekst = norm(`${a.aanbod} ${a.omschrijving}`);
      const zw = norm(a.zoekwoorden);
      const heel = norm(a.tekst);
      for (const w of woorden) {
        if (naam.includes(w)) score += 3;
        if (cat.includes(w)) score += 2;
        if (tekst.includes(w)) score += 2;
        else if (zw.includes(w)) score += 2;
        else if (heel.includes(w)) score += 1;
      }
    }
    if (score > 0 && plaats.length >= 3 && norm(a.adres).includes(plaats)) score += 2;
    if (score < 2) continue;

    const bestaand = perNaam.get(naam);
    if (!bestaand) {
      perNaam.set(naam, { ...a, labels: [l], score });
    } else {
      if (!bestaand.labels.includes(l)) bestaand.labels.push(l);
      const rijker = (x: Aanbieder) => (x.omschrijving ? 2 : 0) + (x.telefoon ? 1 : 0) + (x.adres ? 1 : 0) + (x.website ? 1 : 0);
      if (score > bestaand.score || (score === bestaand.score && rijker(a) > rijker(bestaand))) {
        const labels = bestaand.labels;
        const lid = bestaand.lid || a.lid;
        perNaam.set(naam, { ...a, labels, score, lid });
      } else if (a.lid) {
        bestaand.lid = true;
      }
    }
  }

  const alles = [...perNaam.values()].sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.lid) - Number(a.lid) ||
      Number(uitgelicht(b)) - Number(uitgelicht(a)) ||
      Number(Boolean(b.omschrijving)) - Number(Boolean(a.omschrijving)) ||
      a.naam.localeCompare(b.naam, 'nl'),
  );
  const metTekst = alles.filter((k) => k.omschrijving || k.adres || k.telefoon || k.website);
  const alleenNaam = alles.filter((k) => !(k.omschrijving || k.adres || k.telefoon || k.website));
  const activiteiten = zoekActiviteiten(v, z, woorden);
  const ruimte = activiteiten.length ? Math.max(8, MAX_MET_TEKST - 5) : MAX_MET_TEKST;
  const overig = [...metTekst.slice(0, ruimte), ...alleenNaam.slice(0, activiteiten.length ? 10 : MAX_ALLEEN_NAAM)].sort((a, b) => b.score - a.score);
  return [...activiteiten, ...overig];
}
