import { createHash } from 'node:crypto';
import type { Gemeente } from './gemeenten.js';
import { laad, zoek, norm, naamBekend, plusDagen, vandaagIso, type Kandidaat } from './gegevens.js';
import { begrijp, kies, Geweigerd, MAX_KANDIDATEN, MODEL_KIEZEN, type Begrip, type Keuze, type Periode, type Verbruik } from './ai.js';

export type Uitkomst = 'antwoord' | 'geen_passend' | 'afgewezen' | 'spoed' | 'zorg_verwijzing';

export interface Kaart {
  id: string;
  naam: string;
  plek: string;
  plekken: string[];
  reden: string;
  omschrijving: string;
  adres: string;
  telefoon: string;
  website: string;
  lid: boolean;
  // 'activiteit' heeft een datum in 'wanneer'; de rest is een bedrijf, organisatie of pagina in de app.
  soort: 'activiteit' | 'aanbieder';
  wanneer: string;
  openingstijden: string;
}

export interface Antwoord {
  uitkomst: Uitkomst;
  antwoord: string;
  kaarten: Kaart[];
  onbekend: string[];
  doorsturen: boolean;
  zorg: boolean;
  lidLabel: string;
  duur_ms: number;
  debug?: unknown;
}

const MAX_KAARTEN = 3;

// Woorden die altijd tot het spoedblok leiden, ook als het model iets anders vindt.
const SPOED =
  /\b112\b|pijn op (de|mijn) borst|benauwd|krijg geen lucht|geen adem|bewusteloos|buiten bewustzijn|hartaanval|hartinfarct|beroerte|herseninfarct|zelfmoord|suicid|suïcid|wil niet meer leven|overdosis|vergiftig|ernstig bloed|hevig bloed|verstikking/i;

function tekstSpoed(): string {
  return 'Bel 112 als het levensgevaarlijk is. Bel anders direct je huisarts of de huisartsenpost. Ik geef geen medisch advies.';
}

// Bij geweld of een onveilige situatie: eerst 112, daarna de hulp die in de app staat.
function tekstGevaar(): string {
  return 'Ben je nu in gevaar? Bel 112.';
}

function tekstZorgAdvies(): string {
  return 'Ik geef geen medisch advies. Bel je huisarts. Buiten kantoortijden bel je de huisartsenpost. Bij levensgevaar bel je 112.';
}

function tekstAfgewezen(g: Gemeente): string {
  return `Daar kan ik je niet mee helpen. Ik weet alleen dingen over ${g.naam}: bedrijven, organisaties en activiteiten uit de ${g.appNaam}.`;
}

// naamNietBekend: de naam van een bedrijf waar de vraag over gaat en dat niet in de gegevens staat.
function tekstGeenPassend(g: Gemeente, naamNietBekend = ''): string {
  if (naamNietBekend) return `Dat weet ik niet. ${naamNietBekend} staat niet in de ${g.appNaam}.`;
  return `Dat weet ik niet. In de ${g.appNaam} staat hier niets over.`;
}

// Gaat een eis over open of dicht? Dan verwijzen we naar de openingstijden op de kaart, als die er staan.
function overOpenOfDicht(eis: string): boolean {
  return /\bopen|\bdicht|gesloten|geopend|hoe laat|openingstijd|\btijden\b/i.test(eis);
}

interface TekstOpties {
  geenActiviteit?: boolean;
  // Iemand is niet veilig: het antwoord begint met 112.
  gevaar?: boolean;
  // Geen enkele getoonde kaart past duidelijk; het model vond ze alleen "in de goede hoek". Dat zeggen we erbij.
  onzeker?: boolean;
  tijdenOpKaart?: boolean;
  naamNietBekend?: string;
  // De vraag zelf gaat over open of dicht, ook als het model dat niet als eis heeft genoemd.
  vraagOverOpen?: boolean;
}

function tekstAntwoord(g: Gemeente, aantal: number, onbekend: string[], o: TekstOpties = {}): string {
  const wel = o.geenActiviteit || o.naamNietBekend ? ' wel' : '';
  const vond = o.onzeker
    ? aantal === 1
      ? `Ik weet niet zeker of dit past. Dit lijkt er het meest op in de ${g.appNaam}:`
      : `Ik weet niet zeker of deze passen. Deze lijken er het meest op in de ${g.appNaam}:`
    : aantal === 1
      ? `Dit vond ik${wel} in de ${g.appNaam}:`
      : `Deze ${aantal} vond ik${wel} in de ${g.appNaam}:`;
  const vooraf = [
    o.gevaar ? tekstGevaar() : '',
    // Gevraagd naar een bedrijf dat er niet in staat: dat zeggen we eerst.
    o.naamNietBekend ? `${o.naamNietBekend} staat niet in de ${g.appNaam}.` : '',
    // Gevraagd naar een dag, maar op die dag staat er niets passends in de agenda: dat zeggen we erbij.
    o.geenActiviteit ? 'In de UitAgenda staat hiervoor niets op de gevraagde dag.' : '',
  ].filter(Boolean);
  const basis = [...vooraf, vond].join(' ');
  const overTijd = o.tijdenOpKaart ? onbekend.filter(overOpenOfDicht) : [];
  const rest = onbekend.filter((e) => !overTijd.includes(e));
  const zinnen = [basis];
  if (overTijd.length || (o.tijdenOpKaart && o.vraagOverOpen)) zinnen.push('Of het open is, zie je bij de openingstijden op de kaart.');
  if (rest.length) zinnen.push(`Dit weet ik niet: ${rest.join(', ')}. Vraag het daar zelf na.`);
  return zinnen.join(' ');
}

// Een reden van het model mag alleen blijven als er geen gegeven in staat dat niet in de bron staat.
export function veiligeReden(reden: string, k: Kandidaat, vraag = ''): string {
  const r = reden.replace(/\s+/g, ' ').trim().slice(0, 160);
  if (!r) return '';
  // Een naam (woord met hoofdletter, niet aan het begin van de zin) moet in de eigen gegevens van deze kandidaat of in de vraag staan.
  const eigen = norm(`${k.naam} ${k.aanbod} ${k.omschrijving} ${k.tekst || ''} ${k.adres} ${k.zoekwoorden} ${k.labels.join(' ')} ${vraag}`);
  const woorden = r.split(' ');
  for (let i = 1; i < woorden.length; i++) {
    const w = woorden[i] || '';
    if (!/^[A-ZÀ-Ý]/.test(w) || /[.!?]$/.test(woorden[i - 1] || '')) continue;
    const n = norm(w);
    if (n.length >= 3 && !eigen.includes(n)) return '';
  }
  if (/€|\beuro\b|\bprijs van\b/i.test(r)) return '';
  if (/\b\d{1,2}[:.]\d{2}\b/.test(r)) return '';
  if (/https?:|www\.|@/i.test(r)) return '';
  // Of iets open is leest de bezoeker zelf af aan de openingstijden op de kaart; het model mag daar geen uitspraak over doen.
  if (/\b(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|vandaag|morgen|vanavond|vanmiddag|vanochtend|vannacht|open|geopend|gesloten|dicht)\b|openingstijd/i.test(r)) return '';
  // Een reden die over de werking gaat ("staat in de regel", "weet ik niet") hoort niet op een kaart.
  if (/\b(regel|lijst|kandidaat|kandidaten)\b|weet ik niet|onbekend/i.test(r)) return '';
  const bron = `${k.naam} ${k.aanbod} ${k.omschrijving} ${k.adres} ${k.labels.join(' ')}`;
  const cijfers = r.match(/\d+/g) || [];
  for (const c of cijfers) {
    if (!bron.includes(c)) return '';
  }
  return r;
}

// Vaste volgorde binnen één dag, zodat leden onderling rouleren zonder dat de lijst bij elke vraag verspringt.
function dagvolgorde(naam: string): string {
  const dag = new Date().toISOString().slice(0, 10);
  return createHash('sha256').update(dag + naam).digest('hex');
}

// De ledenregel: sterk boven redelijk; bij gelijke geschiktheid lid eerst; leden onderling rouleren.
export function rangschik<T extends { geschiktheid: 'sterk' | 'redelijk'; kandidaat: Kandidaat; volgnr: number }>(keuzes: T[]): T[] {
  return [...keuzes].sort(
    (a, b) =>
      Number(b.geschiktheid === 'sterk') - Number(a.geschiktheid === 'sterk') ||
      Number(b.kandidaat.lid) - Number(a.kandidaat.lid) ||
      (a.kandidaat.lid && b.kandidaat.lid ? dagvolgorde(a.kandidaat.naam).localeCompare(dagvolgorde(b.kandidaat.naam)) : 0) ||
      a.volgnr - b.volgnr,
  );
}

// De plek die bij de vraag past staat voorop, zodat de kaart laat zien waarom dit bedrijf getoond wordt.
function kaart(k: Kandidaat, reden: string, voorkeur: Set<string>): Kaart {
  const plekken = [...k.labels].sort((a, b) => Number(voorkeur.has(norm(b))) - Number(voorkeur.has(norm(a))));
  return {
    id: k.sleutel,
    naam: k.naam,
    plek: plekken[0] || '',
    plekken,
    reden,
    omschrijving: k.omschrijving,
    adres: k.adres,
    telefoon: k.telefoon,
    website: k.website,
    lid: k.lid,
    soort: k.soort === 'activiteit' ? 'activiteit' : 'aanbieder',
    wanneer: k.soort === 'activiteit' ? k.aanbod : '',
    openingstijden: k.openingstijden || '',
  };
}

function leeg(g: Gemeente, uitkomst: Uitkomst, antwoord: string, start: number, zorg = false): Antwoord {
  return { uitkomst, antwoord, kaarten: [], onbekend: [], doorsturen: false, zorg, lidLabel: g.lidLabel, duur_ms: Date.now() - start };
}

function isoOfLeeg(s: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '';
}

// De dagen bij een periode worden hier uitgerekend, niet door het model.
export function dagenVan(periode: Periode, van: string, tot: string, vandaag: string = vandaagIso()): { van: string; tot: string } {
  const weekdag = new Date(`${vandaag}T12:00:00Z`).getUTCDay(); // 0 = zondag
  const totZondag = (7 - weekdag) % 7;
  switch (periode) {
    case 'vandaag':
      return { van: vandaag, tot: vandaag };
    case 'morgen':
      return { van: plusDagen(vandaag, 1), tot: plusDagen(vandaag, 1) };
    case 'dit_weekend':
      // Op zaterdag en zondag is het al weekend; anders de eerstvolgende zaterdag en zondag.
      return weekdag === 0 ? { van: vandaag, tot: vandaag } : weekdag === 6 ? { van: vandaag, tot: plusDagen(vandaag, 1) } : { van: plusDagen(vandaag, 6 - weekdag), tot: plusDagen(vandaag, totZondag) };
    case 'deze_week':
      return { van: vandaag, tot: plusDagen(vandaag, totZondag) };
    case 'volgende_week':
      return { van: plusDagen(vandaag, totZondag + 1), tot: plusDagen(vandaag, totZondag + 7) };
    case 'anders':
      return { van: isoOfLeeg(van), tot: isoOfLeeg(tot) || isoOfLeeg(van) };
    default:
      return { van: '', tot: '' };
  }
}

export interface Opties {
  debug?: boolean;
  modelKiezen?: string;
}

export async function beantwoord(g: Gemeente, vraag: string, opties: Opties = {}): Promise<Antwoord & { soort: string }> {
  const start = Date.now();
  const stappen: { stap: string; verbruik?: Verbruik }[] = [];
  const metDebug = <T extends Antwoord>(a: T, soort: string, extra: Record<string, unknown> = {}): T & { soort: string } => {
    a.duur_ms = Date.now() - start;
    if (opties.debug) a.debug = { stappen, ...extra };
    return Object.assign(a, { soort });
  };

  if (SPOED.test(vraag)) return metDebug(leeg(g, 'spoed', tekstSpoed(), start, true), 'spoed', { door: 'woordenlijst' });

  const v = await laad(g.sleutel);
  let begrip: Begrip;
  try {
    const r = await begrijp(g, v.labels, vraag);
    begrip = r.begrip;
    stappen.push({ stap: 'begrijpen', verbruik: r.verbruik });
  } catch (fout) {
    if (fout instanceof Geweigerd) return metDebug(leeg(g, 'afgewezen', tekstAfgewezen(g), start), 'geweigerd');
    throw fout;
  }

  if (begrip.soort === 'spoed') return metDebug(leeg(g, 'spoed', tekstSpoed(), start, true), 'spoed', { begrip });
  if (begrip.soort === 'zorg_advies') return metDebug(leeg(g, 'zorg_verwijzing', tekstZorgAdvies(), start, true), 'zorg_advies', { begrip });
  if (begrip.soort === 'buiten_gemeente' || begrip.soort === 'misbruik') {
    return metDebug(leeg(g, 'afgewezen', tekstAfgewezen(g), start), begrip.soort, { begrip });
  }

  const geldig = new Set(v.labels.map(norm));
  const categorieen = begrip.categorieen.filter((c) => geldig.has(norm(c))).slice(0, 4);
  const kandidaten = zoek(v, {
    categorieen,
    zoekwoorden: begrip.zoekwoorden.slice(0, 6),
    bedrijfsnaam: begrip.bedrijfsnaam,
    plaats: begrip.plaats,
    activiteiten: begrip.soort === 'activiteit' ? dagenVan(begrip.periode, begrip.datum_van, begrip.datum_tot) : undefined,
  }).slice(0, MAX_KANDIDATEN);
  const zorg = begrip.soort === 'zorg';
  const onveilig = begrip.soort === 'onveilig';

  // Vraagt iemand naar een bedrijf bij naam en staat dat nergens in de gegevens, dan zeggen we dat erbij.
  // De naam nemen we alleen over als hij letterlijk in de vraag staat.
  const gevraagdeNaam = begrip.bedrijfsnaam.replace(/\s+/g, ' ').trim();
  const naamNietBekend =
    gevraagdeNaam && !naamBekend(v, gevraagdeNaam, [g.naam, ...g.kernen]) ? (gevraagdeNaam.length <= 60 && norm(vraag).includes(norm(gevraagdeNaam)) ? gevraagdeNaam : 'Dat bedrijf') : '';

  // Staat er niets passends in de gegevens? Bij een onveilige situatie blijft dan in elk geval 112 staan.
  const nietsGevonden = (): Antwoord =>
    onveilig
      ? leeg(g, 'spoed', `${tekstGevaar()} In de ${g.appNaam} staat hier verder niets over.`, start, true)
      : leeg(g, 'geen_passend', tekstGeenPassend(g, naamNietBekend), start, zorg);

  if (!kandidaten.length) return metDebug(nietsGevonden(), begrip.soort, { begrip, kandidaten: [] });

  const eisen = begrip.eisen.map((e) => e.replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean).slice(0, 4);
  let keuze: Keuze;
  try {
    const r = await kies(g, vraag, eisen, kandidaten, opties.modelKiezen || MODEL_KIEZEN);
    keuze = r.keuze;
    stappen.push({ stap: 'kiezen', verbruik: r.verbruik });
  } catch (fout) {
    if (fout instanceof Geweigerd) return metDebug(leeg(g, 'afgewezen', tekstAfgewezen(g), start), 'geweigerd');
    throw fout;
  }

  const debugExtra = { begrip, kandidaten: kandidaten.map((k, i) => `${i + 1}. ${k.naam} [${k.labels.join(' / ')}]${k.lid ? ' LID' : ''}`), keuze };

  const gevraagd = new Set(categorieen.map(norm));
  const gezien = new Set<number>();
  const gekozen = keuze.keuzes
    .filter((x) => Number.isInteger(x.nummer) && x.nummer >= 1 && x.nummer <= kandidaten.length && !gezien.has(x.nummer) && gezien.add(x.nummer))
    .map((x, volgnr) => {
      const kandidaat = kandidaten[x.nummer - 1] as Kandidaat;
      // Staat een bedrijf in de app in precies de gevraagde categorie, dan telt het als sterk. Zo hangt de ledenregel niet af van een oordeel dat per keer kan verschillen.
      const inCategorie = kandidaat.labels.some((l) => l.includes(' > ') && gevraagd.has(norm(l)));
      return { geschiktheid: inCategorie ? ('sterk' as const) : x.geschiktheid, reden: x.reden, kandidaat, volgnr };
    });

  // Kandidaten die volgens het model even goed passen als de sterke keuzes tellen mee als sterk, zonder eigen reden.
  // Zo hangt de ledenregel niet af van welke gelijke kandidaten het model toevallig als eerste noemt.
  if (gekozen.some((x) => x.geschiktheid === 'sterk')) {
    for (const nummer of Array.isArray(keuze.even_goed) ? keuze.even_goed : []) {
      if (!Number.isInteger(nummer) || nummer < 1 || nummer > kandidaten.length || gezien.has(nummer)) continue;
      gezien.add(nummer);
      gekozen.push({ geschiktheid: 'sterk' as const, reden: '', kandidaat: kandidaten[nummer - 1] as Kandidaat, volgnr: gekozen.length });
    }
  }

  if (keuze.geen_passend || !gekozen.length) {
    return metDebug(nietsGevonden(), begrip.soort, debugExtra);
  }

  // Bij een vraag naar activiteiten staan de gekozen activiteiten voorop, in de volgorde van het model.
  const volgorde = begrip.soort === 'activiteit' ? [...gekozen.filter((x) => x.kandidaat.soort === 'activiteit'), ...rangschik(gekozen.filter((x) => x.kandidaat.soort !== 'activiteit'))] : rangschik(gekozen);
  const getoond = volgorde.slice(0, MAX_KAARTEN);
  const kaarten = getoond.map((x) => kaart(x.kandidaat, veiligeReden(x.reden, x.kandidaat, vraag), gevraagd));
  const onzeker = !getoond.some((x) => x.geschiktheid === 'sterk');

  const metDag = begrip.soort === 'activiteit' && begrip.periode !== 'geen';

  // Alleen eisen die de vraagsteller zelf noemde mogen als "onbekend" terugkomen.
  const eisNorm = new Map(eisen.map((e) => [norm(e), e]));
  const onbekend = [...new Set(keuze.onbekend.map((o) => eisNorm.get(norm(o))).filter((o): o is string => Boolean(o)))];

  const a: Antwoord = {
    uitkomst: 'antwoord',
    antwoord: tekstAntwoord(g, kaarten.length, onbekend, {
      geenActiviteit: metDag && !kaarten.some((k) => k.soort === 'activiteit'),
      tijdenOpKaart: kaarten.some((k) => k.openingstijden),
      naamNietBekend,
      vraagOverOpen: overOpenOfDicht(vraag),
      gevaar: onveilig,
      onzeker,
    }),
    kaarten,
    onbekend,
    // Een vraag over een onveilige situatie gaat nooit door naar bedrijven.
    doorsturen: !onveilig && kaarten.some((k) => k.lid),
    zorg,
    lidLabel: g.lidLabel,
    duur_ms: 0,
  };
  return metDebug(a, begrip.soort, debugExtra);
}
