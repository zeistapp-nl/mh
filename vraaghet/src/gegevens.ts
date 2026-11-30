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
  // De klantnaam uit de ledenlijst, als deze regel aan een lid gekoppeld is.
  lid_klant: string;
  openingstijden: string;
  tekst: string;
  // Vooraf klaargezette zoekvormen van de velden, zodat het zoeken per vraag snel blijft.
  n?: Zoekvorm;
  // Alleen bij activiteiten.
  begin_datum?: string;
  eind_datum?: string;
}

export interface Zoekvorm {
  naam: string;
  cat: string;
  label: string;
  tekst: string;
  zw: string;
  heel: string;
  adres: string;
  alles: string;
}

export interface Kandidaat extends Aanbieder {
  labels: string[];
  score: number;
  // Het deel van de score dat alleen van de zoekwoorden komt, los van de gekozen plek.
  woordScore?: number;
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

function zoekvorm(a: Aanbieder): Zoekvorm {
  const naam = norm(a.naam);
  const tekst = norm(`${a.aanbod} ${a.omschrijving}`);
  const zw = norm(a.zoekwoorden);
  const heel = norm(a.tekst);
  return { naam, cat: norm(a.categorie), label: norm(label(a)), tekst, zw, heel, adres: norm(a.adres), alles: `${naam} ${tekst} ${zw} ${heel}` };
}

function vormVan(a: Aanbieder): Zoekvorm {
  if (!a.n) a.n = zoekvorm(a);
  return a.n;
}

const bezig = new Map<string, Promise<Verzameling>>();

// Geeft de gegevens uit het geheugen. Zijn ze ouder dan vijf minuten, dan worden ze op de achtergrond ververst:
// geen enkele vraag hoeft op het verversen te wachten. Alleen de allereerste keer en na een import wordt gewacht.
export async function laad(gemeente: string, forceer = false): Promise<Verzameling> {
  const bestaand = cache.get(gemeente);
  if (bestaand && !forceer) {
    if (Date.now() - bestaand.geladen >= VERS_MS && !bezig.has(gemeente)) {
      const p = haalOp(gemeente).finally(() => bezig.delete(gemeente));
      bezig.set(gemeente, p);
      p.catch(() => undefined);
    }
    return bestaand;
  }
  const lopend = !forceer ? bezig.get(gemeente) : undefined;
  if (lopend) return lopend;
  const p = haalOp(gemeente).finally(() => bezig.delete(gemeente));
  bezig.set(gemeente, p);
  return p;
}

async function haalOp(gemeente: string): Promise<Verzameling> {
  const bestaand = cache.get(gemeente);
  if (!pool) return bestaand ?? { geladen: Date.now(), rijen: [], activiteiten: [], labels: [] };
  const r = await pool.query(
    `select sleutel, rubriek, categorie, soort, naam, aanbod, omschrijving, adres, telefoon, email, website, zoekwoorden, lid, lid_klant, openingstijden, tekst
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
      lid_klant: '',
      openingstijden: '',
      tekst: a.tekst,
      begin_datum: a.begin_datum,
      eind_datum: a.eind_datum || a.begin_datum,
    }),
  );
  for (const a of rijen) a.n = zoekvorm(a);
  for (const a of activiteiten) a.n = zoekvorm(a);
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
    const n = vormVan(a);
    const naam = n.naam;
    const tekst = `${n.tekst} ${n.heel} ${n.adres}`;
    let score = 4;
    for (const w of woorden) {
      if (naam.includes(w)) score += 3;
      if (tekst.includes(w)) score += 2;
    }
    uit.push({ ...a, labels: ['UitAgenda'], score });
  }
  return uit.sort((a, b) => b.score - a.score || (a.begin_datum || '').localeCompare(b.begin_datum || '')).slice(0, MAX_ACTIVITEITEN);
}

const MAX_MET_TEKST = 40;

// Het begin van een zoekwoord, zodat "indiaas" ook "India" en "Indiase" vindt en "bloemen" ook "bloemist".
function stam(w: string): string {
  return w.length >= 6 ? w.slice(0, Math.max(4, w.length - 2)) : w;
}
const MAX_ALLEEN_NAAM = 45;
const MAX_OP_WOORDEN = 12;

function uitgelicht(a: Aanbieder): boolean {
  return a.soort === 'Plusvermelding' || a.soort === 'oud-uitgelicht';
}

// Hetzelfde bedrijf onder twee namen (zelfde telefoonnummer én zelfde adres) telt als één kandidaat.
// De lijst is al gesorteerd; de eerste blijft staan en krijgt de plekken van de andere erbij.
function zonderDubbelen(lijst: Kandidaat[]): Kandidaat[] {
  const gezien = new Map<string, Kandidaat>();
  const uit: Kandidaat[] = [];
  for (const k of lijst) {
    const tel = k.telefoon.replace(/\D/g, '');
    const adres = vormVan(k).adres;
    const sleutel = tel.length >= 9 && adres ? `${tel}|${adres}` : '';
    const eerder = sleutel ? gezien.get(sleutel) : undefined;
    if (eerder) {
      for (const l of k.labels) if (!eerder.labels.includes(l)) eerder.labels.push(l);
      if (k.lid) eerder.lid = true;
      continue;
    }
    if (sleutel) gezien.set(sleutel, k);
    uit.push(k);
  }
  return uit;
}

// Woorden die in veel bedrijfsnamen staan en dus niets zeggen over welk bedrijf bedoeld is.
const ALGEMEEN = new Set(
  'de het een van der den ter en the bv vof store shop studio salon centrum service services bedrijf groep nederland garage auto autobedrijf bakker bakkerij kapsalon kapper restaurant cafe praktijk winkel slagerij apotheek tandarts huisarts fysio fysiotherapie hotel bar'.split(
    ' ',
  ),
);

// Komt een bij naam gevraagd bedrijf ergens in de gegevens voor? Ruim opgevat: één onderscheidend woord uit de naam is genoeg.
// Zo zeggen we nooit ten onrechte dat een bedrijf er niet in staat.
// plaatsen: de namen van de gemeente en haar kernen; ook die zeggen niets over welk bedrijf bedoeld is.
export function naamBekend(v: Verzameling, naam: string, plaatsen: string[] = []): boolean {
  const plaatsWoorden = new Set(plaatsen.flatMap((p) => norm(p).split(' ')));
  const woorden = norm(naam)
    .split(' ')
    .filter((w) => w.length >= 3 && !ALGEMEEN.has(w) && !plaatsWoorden.has(w));
  if (!woorden.length) return true;
  const past = (n: string) => woorden.some((w) => n.includes(w));
  return v.rijen.some((a) => past(vormVan(a).naam)) || v.activiteiten.some((a) => past(vormVan(a).naam));
}

// Zoekt kandidaten zonder AI: op gekozen categorie, bedrijfsnaam, zoekwoorden en plaats.
export function zoek(v: Verzameling, z: Zoekopdracht): Kandidaat[] {
  const gekozen = new Set(z.categorieen.map(norm));
  const alleWoorden = [...new Set(z.zoekwoorden.map(norm).filter((w) => w.length >= 3).map(stam))];
  const bedrijf = norm(z.bedrijfsnaam);
  const plaats = norm(z.plaats);
  const perNaam = new Map<string, Kandidaat>();

  // Een woord dat bij veel regels in de gekozen plekken past ("restaurant", "eten") zegt niets over welke regel bedoeld is.
  // Zulke woorden tellen niet mee, tenzij er geen ander woord overblijft.
  const inKeuze = gekozen.size ? v.rijen.filter((a) => gekozen.has(vormVan(a).label)) : [];
  let woorden = alleWoorden;
  if (inKeuze.length >= 20 && alleWoorden.length) {
    const teksten = inKeuze.map((a) => vormVan(a).alles);
    const zeldzaam = alleWoorden.filter((w) => teksten.filter((t) => t.includes(w)).length <= inKeuze.length * 0.2);
    if (zeldzaam.length) woorden = zeldzaam;
  }

  for (const a of v.rijen) {
    const l = label(a);
    const n = vormVan(a);
    const naam = n.naam;
    let score = 0;
    let woordScore = 0;
    if (gekozen.has(n.label)) score += 10;
    if (bedrijf.length >= 4 && (naam.includes(bedrijf) || (naam.length >= 4 && bedrijf.includes(naam)))) score += 8;
    if (woorden.length) {
      const { cat, tekst, zw, heel } = n;
      for (const w of woorden) {
        if (naam.includes(w)) woordScore += 3;
        if (cat.includes(w)) woordScore += 2;
        if (tekst.includes(w)) woordScore += 2;
        else if (zw.includes(w)) woordScore += 2;
        else if (heel.includes(w)) woordScore += 1;
      }
      score += woordScore;
    }
    if (score > 0 && plaats.length >= 3 && n.adres.includes(plaats)) score += 2;
    if (score < 2) continue;

    // Dezelfde naam met of zonder spaties ("Currys2Go" en "Currys 2 Go") is hetzelfde bedrijf.
    const naamSleutel = naam.replace(/ /g, '');
    const bestaand = perNaam.get(naamSleutel);
    if (!bestaand) {
      perNaam.set(naamSleutel, { ...a, labels: [l], score, woordScore });
    } else {
      if (!bestaand.labels.includes(l)) bestaand.labels.push(l);
      bestaand.woordScore = Math.max(bestaand.woordScore || 0, woordScore);
      const rijker = (x: Aanbieder) => (x.omschrijving ? 2 : 0) + (x.telefoon ? 1 : 0) + (x.adres ? 1 : 0) + (x.website ? 1 : 0);
      if (score > bestaand.score || (score === bestaand.score && rijker(a) > rijker(bestaand))) {
        const labels = bestaand.labels;
        const lid = bestaand.lid || a.lid;
        perNaam.set(naamSleutel, { ...a, labels, score, lid, woordScore: bestaand.woordScore });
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
  const uniek = zonderDubbelen(alles);
  const metTekst = uniek.filter((k) => k.omschrijving || k.adres || k.telefoon || k.website);
  const alleenNaam = uniek.filter((k) => !(k.omschrijving || k.adres || k.telefoon || k.website));
  const activiteiten = zoekActiviteiten(v, z, alleWoorden);
  const ruimte = activiteiten.length ? Math.max(8, MAX_MET_TEKST - 5) : MAX_MET_TEKST;
  // Een deel van de plekken is voor wie het best bij de zoekwoorden past, ook buiten de gekozen rubriek.
  // Anders vult een grote rubriek alle plekken en valt een goede treffer elders weg.
  const opWoorden = [...metTekst]
    .filter((k) => (k.woordScore || 0) >= 3)
    .sort((a, b) => (b.woordScore || 0) - (a.woordScore || 0) || Number(b.lid) - Number(a.lid) || b.score - a.score)
    .slice(0, MAX_OP_WOORDEN);
  const gekozenMetTekst = [...opWoorden];
  for (const k of metTekst) {
    if (gekozenMetTekst.length >= ruimte) break;
    if (!gekozenMetTekst.includes(k)) gekozenMetTekst.push(k);
  }
  const overig = [...gekozenMetTekst, ...alleenNaam.slice(0, activiteiten.length ? 10 : MAX_ALLEEN_NAAM)].sort((a, b) => b.score - a.score || (b.woordScore || 0) - (a.woordScore || 0));
  return [...activiteiten, ...overig];
}
