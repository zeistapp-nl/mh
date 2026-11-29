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
}

export interface Kandidaat extends Aanbieder {
  labels: string[];
  score: number;
}

interface Verzameling {
  geladen: number;
  rijen: Aanbieder[];
  labels: string[];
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
  if (!pool) return bestaand ?? { geladen: Date.now(), rijen: [], labels: [] };
  const r = await pool.query(
    `select sleutel, rubriek, categorie, soort, naam, aanbod, omschrijving, adres, telefoon, email, website, zoekwoorden, lid
       from aanbieder where gemeente = $1 and bron_zichtbaar order by sleutel`,
    [gemeente],
  );
  const rijen = r.rows as Aanbieder[];
  const labels = [...new Set(rijen.map(label))].sort((a, b) => a.localeCompare(b, 'nl'));
  const v = { geladen: Date.now(), rijen, labels };
  cache.set(gemeente, v);
  return v;
}

export interface Zoekopdracht {
  categorieen: string[];
  zoekwoorden: string[];
  bedrijfsnaam: string;
  plaats: string;
}

const MAX_MET_TEKST = 15;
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
      for (const w of woorden) {
        if (naam.includes(w)) score += 3;
        if (cat.includes(w)) score += 2;
        if (tekst.includes(w)) score += 2;
        if (zw.includes(w)) score += 1;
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
  return [...metTekst.slice(0, MAX_MET_TEKST), ...alleenNaam.slice(0, MAX_ALLEEN_NAAM)].sort((a, b) => b.score - a.score);
}
