/**
 * Toets: vallen adressen in het juiste gebied?
 *
 * Referentie (onafhankelijk van PDOK): het CBS-bestand "Buurt, wijk en gemeente voor postcode
 * huisnummer" voor de wijk, en de postcode voor de kern (3711 Austerlitz, 3712 Huis ter Heide,
 * 3734 Den Dolder, 3735 Bosch en Duin).
 * Wat getoetst wordt: de gebiedsbepaling van het systeem (PDOK plus de regel woonplaats/wijk).
 * De helft van de adressen gaat erin met postcode en huisnummer, de andere helft met straat,
 * huisnummer en plaats, zoals makelaars ze schrijven.
 *
 * Gebruik: tsx scripts/toets-adressen.ts <CBS-rijen van de gemeente> [aantal] [zaad] [uitvoerbestand]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { migreer, pglite } from '../src/db.js';
import { bepaalGebied } from '../src/gebied.js';
import { alleGemeenten, laadGemeenten } from '../src/gemeente.js';

const [, , pad, aantalTekst = '50', zaadTekst = '2026', uitvoer] = process.argv;
if (!pad) {
  console.error('Geef het pad naar de CBS-rijen van de gemeente (PC6;Huisnummer;Buurt;Wijk;Gemeente).');
  process.exit(2);
}
const aantal = Number(aantalTekst);

const WIJK: Record<string, string> = { '035501': 'centrum', '035502': 'noord', '035503': 'west', '035504': 'oost', '035505': 'den-dolder' };
const KERN: Record<string, { sleutel: string; plaats: string }> = {
  '3711': { sleutel: 'austerlitz', plaats: 'Austerlitz' },
  '3712': { sleutel: 'huis-ter-heide', plaats: 'Huis ter Heide' },
  '3734': { sleutel: 'den-dolder', plaats: 'Den Dolder' },
  '3735': { sleutel: 'bosch-en-duin', plaats: 'Bosch en Duin' },
};

interface Rij { pc6: string; nr: string; wijk: string; verwacht: string; plaats: string }

const rijen: Rij[] = readFileSync(pad, 'utf8')
  .split('\n')
  .map((r) => r.trim().split(';'))
  .filter((d) => d.length >= 5 && /^\d{4}[A-Z]{2}$/.test(d[0]))
  .map((d) => {
    const kern = KERN[d[0].slice(0, 4)];
    return { pc6: d[0], nr: d[1], wijk: d[3], verwacht: kern?.sleutel ?? WIJK[d[3]] ?? '?', plaats: kern?.plaats ?? 'Zeist' };
  });

// Vaste willekeur, zodat de steekproef te herhalen is.
let toestand = Number(zaadTekst) >>> 0;
const willekeur = () => {
  toestand = (toestand + 0x6d2b79f5) >>> 0;
  let t = toestand;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const kies = <T>(lijst: T[]) => lijst[Math.floor(willekeur() * lijst.length)];

const gebieden = [...new Set(rijen.map((r) => r.verwacht))].sort();
const steekproef: Rij[] = [];
const gekozen = new Set<string>();
const voegToe = (r: Rij) => {
  const k = `${r.pc6}|${r.nr}`;
  if (gekozen.has(k)) return false;
  gekozen.add(k);
  steekproef.push(r);
  return true;
};
// Eerst vier per gebied, zodat ook de kleine kernen meedoen; de rest naar verhouding.
for (const g of gebieden) {
  const groep = rijen.filter((r) => r.verwacht === g);
  for (let n = 0; n < 4 && n < groep.length; ) if (voegToe(kies(groep))) n++;
}
while (steekproef.length < aantal) voegToe(kies(rijen));

const db = await pglite();
await migreer(db);
await laadGemeenten(db);
const zeist = (await alleGemeenten(db)).find((g) => g.id === 'zeist')!;
const pauze = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function straatVan(r: Rij): Promise<string | undefined> {
  const p = new URLSearchParams({ q: '*:*', rows: '1', fl: 'straatnaam' });
  p.append('fq', 'type:adres');
  p.append('fq', `postcode:${r.pc6}`);
  p.append('fq', `huisnummer:${r.nr}`);
  const a = await fetch(`https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?${p}`);
  return (await a.json())?.response?.docs?.[0]?.straatnaam;
}

const uitkomsten: any[] = [];
let goed = 0;
for (const [i, r] of steekproef.entries()) {
  const metStraat = i % 2 === 1;
  let invoer: any = { postcode: r.pc6, huisnummer: r.nr };
  let vorm = 'postcode en huisnummer';
  if (metStraat) {
    const straat = await straatVan(r);
    await pauze(150);
    if (straat) {
      invoer = { straat, huisnummer: r.nr, plaats: r.plaats };
      vorm = 'straat, huisnummer en plaats';
    }
  }
  let gekregen = 'fout';
  let buurt: string | undefined;
  try {
    const u = await bepaalGebied(db, zeist, invoer);
    gekregen = u.gebiedId ? u.gebiedId.split(':')[1] : u.gevonden ? 'geen gebied' : 'niet gevonden';
    buurt = u.buurt;
  } catch (e: any) {
    gekregen = `fout: ${e.message}`;
  }
  await pauze(150);
  const klopt = gekregen === r.verwacht;
  if (klopt) goed++;
  uitkomsten.push({ invoer, vorm, verwacht: r.verwacht, gekregen, buurt, klopt });
  console.log(`${klopt ? 'goed' : 'FOUT'}  ${JSON.stringify(invoer)}  verwacht ${r.verwacht}, kreeg ${gekregen}`);
}

const perGebied: Record<string, { goed: number; totaal: number }> = {};
for (const u of uitkomsten) {
  perGebied[u.verwacht] ??= { goed: 0, totaal: 0 };
  perGebied[u.verwacht].totaal++;
  if (u.klopt) perGebied[u.verwacht].goed++;
}
const verslag = {
  gemaaktOp: new Date().toISOString(),
  referentie: 'CBS, Buurt, wijk en gemeente 2026 voor postcode huisnummer (peildatum 1 augustus 2026); kern op basis van postcode',
  zaad: Number(zaadTekst),
  aantal: uitkomsten.length,
  goed,
  perGebied,
  uitkomsten,
};
console.log(`\n${goed} van ${uitkomsten.length} adressen in het juiste gebied.`);
console.log(JSON.stringify(perGebied));
if (uitvoer) writeFileSync(uitvoer, JSON.stringify(verslag, null, 2));
await db.sluit();
process.exit(goed >= Math.ceil(uitkomsten.length * 0.96) ? 0 : 1);
