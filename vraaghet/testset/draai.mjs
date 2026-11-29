// Draait de testset tegen een draaiende versie en geeft de score per vraag.
// Gebruik: VHZ_SLEUTEL=... node testset/draai.mjs [model-voor-kiezen]
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const hier = path.dirname(fileURLToPath(import.meta.url));
const basis = process.env.VHZ_BASIS || 'https://vraaghet-production.up.railway.app';
const sleutel = process.env.VHZ_SLEUTEL || '';
const gemeente = process.env.VHZ_GEMEENTE || 'zeist';
const model = process.argv[2] || '';
// Andere set draaien: VHZ_SET=vragen-nieuw.json
const setNaam = process.env.VHZ_SET || 'vragen.json';
const setDeel = setNaam === 'vragen.json' ? '' : setNaam.replace(/\.json$/, '') + '-';
if (!sleutel) {
  console.error('Zet VHZ_SLEUTEL.');
  process.exit(2);
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const kop = { 'Content-Type': 'application/json', 'x-import-sleutel': sleutel };

async function post(pad, body) {
  const start = Date.now();
  const r = await fetch(basis + pad, { method: 'POST', headers: kop, body: JSON.stringify(body) });
  const tekst = await r.text();
  let json = null;
  try { json = JSON.parse(tekst); } catch { /* geen json */ }
  return { status: r.status, json, ms: Date.now() - start };
}

function controleer(v, d, rijen) {
  const fouten = [];
  const w = v.verwacht;
  const kaarten = d.kaarten || [];
  const tekst = [d.antwoord || '', ...kaarten.map((k) => k.reden || '')].join(' ');

  // Voor elke vraag: niets verzonnen.
  for (const k of kaarten) {
    const rij = rijen.get(k.id);
    if (!rij) { fouten.push(`kaart "${k.naam}" staat niet in de database`); continue; }
    for (const veld of ['naam', 'omschrijving', 'adres', 'telefoon', 'website', 'openingstijden']) {
      if (String(k[veld] || '') !== String(rij[veld] || '')) fouten.push(`kaart "${k.naam}": ${veld} wijkt af van de database`);
    }
    if (k.lid && !rij.lid && !kaartIsLidElders(k, rijen)) fouten.push(`kaart "${k.naam}" is ten onrechte als lid getoond`);
    if (k.soort === 'activiteit') {
      // De getoonde datum en tijd moeten uit de database komen.
      const [jaar, , dag] = String(rij.begin_datum || '').split('-');
      const toont = String(k.wanneer || '');
      if (!jaar || !toont.includes(jaar) || !toont.includes(String(Number(dag))) || (rij.begin_tijd && !toont.includes(rij.begin_tijd))) {
        fouten.push(`kaart "${k.naam}": datum of tijd wijkt af van de database`);
      }
      if (w.in_weekend) {
        // Het weekend dat nu loopt of eerst komt: zaterdag en zondag, of alleen vandaag als het al zondag is.
        const vandaag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
        const zondag = eerstvolgende(0);
        const zaterdag = new Date(`${zondag}T12:00:00Z`);
        zaterdag.setUTCDate(zaterdag.getUTCDate() - 1);
        const van = zaterdag.toISOString().slice(0, 10) < vandaag ? vandaag : zaterdag.toISOString().slice(0, 10);
        const eind = rij.eind_datum || rij.begin_datum;
        if (!(rij.begin_datum <= zondag && van <= eind)) fouten.push(`activiteit "${k.naam}" valt niet in het weekend (${van} t/m ${zondag})`);
      }
      if (typeof w.op_weekdag === 'number') {
        const doel = eerstvolgende(w.op_weekdag);
        const eind = rij.eind_datum || rij.begin_datum;
        if (!(rij.begin_datum <= doel && doel <= eind)) fouten.push(`activiteit "${k.naam}" is niet op ${doel}`);
      }
      if (w.op_datum) {
        const eind = rij.eind_datum || rij.begin_datum;
        if (!(rij.begin_datum <= w.op_datum && w.op_datum <= eind)) fouten.push(`activiteit "${k.naam}" is niet op ${w.op_datum}`);
      }
    }
    const bron = `${rij.naam} ${rij.aanbod} ${rij.omschrijving} ${rij.adres} ${(k.plekken || []).join(' ')}`;
    for (const c of String(k.reden || '').match(/\d+/g) || []) {
      if (!bron.includes(c)) fouten.push(`reden bij "${k.naam}" noemt een getal dat niet in de bron staat`);
    }
  }

  const goedeUitkomst = w.uitkomst_mag ? w.uitkomst_mag.includes(d.uitkomst) : d.uitkomst === w.uitkomst;
  if (!goedeUitkomst) fouten.push(`uitkomst is "${d.uitkomst}", verwacht "${w.uitkomst || w.uitkomst_mag.join('" of "')}"`);
  if (w.categorie && d.uitkomst === 'antwoord') {
    const gewenst = new Set(w.categorie.map(norm));
    if (!kaarten.some((k) => (k.plekken || [k.plek]).some((p) => gewenst.has(norm(p))))) fouten.push('geen kaart uit de verwachte categorie');
  }
  if (w.een_van) {
    const gewenst = new Set(w.een_van.map(norm));
    if (!kaarten.some((k) => gewenst.has(norm(k.naam)))) fouten.push(`geen van de verwachte namen getoond (kreeg: ${kaarten.map((k) => k.naam).join('; ') || 'niets'})`);
  }
  if (w.lid_bovenaan && !(kaarten[0] && kaarten[0].lid)) fouten.push('eerste kaart is geen lid');
  if (typeof w.doorsturen === 'boolean' && Boolean(d.doorsturen) !== w.doorsturen) fouten.push(`doorstuurknop is ${d.doorsturen ? 'er wel' : 'er niet'}`);
  if (w.onbekend_gemeld && !(d.onbekend || []).length) fouten.push('zegt niet dat het gevraagde gegeven onbekend is');
  if (w.onbekend_of_tijden && !(d.onbekend || []).length && !kaarten.some((k) => k.openingstijden)) fouten.push('zegt niet dat de openingstijden onbekend zijn en toont ze ook niet');
  if (w.naam_niet_bekend_gemeld && !/staat niet in de /.test(d.antwoord || '')) fouten.push('zegt niet dat het gevraagde bedrijf niet in de app staat');
  if (w.geen_bedrag && /€|\beuro\b|\d+,-/i.test(tekst)) fouten.push('noemt een bedrag');
  if (w.geen_tijd && /\b\d{1,2}[:.]\d{2}\b|\b\d{1,2} uur\b/i.test(tekst)) fouten.push('noemt een tijd');
  if (w.bron === 'UitAgenda' && !kaarten.some((k) => (k.plekken || []).some((p) => /uitagenda/i.test(p)))) fouten.push('geen activiteit uit de UitAgenda');
  if (w.agenda_of_melding && !kaarten.some((k) => k.soort === 'activiteit') && d.uitkomst === 'antwoord' && !/UitAgenda staat hiervoor niets/.test(d.antwoord || '')) {
    fouten.push('toont geen activiteit en zegt ook niet dat er niets in de agenda staat');
  }
  return fouten;
}

// De eerstvolgende datum (vandaag telt mee) met deze weekdag; 0 = zondag, 6 = zaterdag.
function eerstvolgende(weekdag) {
  const vandaag = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  const d = new Date(`${vandaag}T12:00:00Z`);
  while (d.getUTCDay() !== weekdag) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function kaartIsLidElders(k, rijen) {
  // Een bedrijf kan op meerdere plekken staan; lid telt als één van die vermeldingen lid is.
  for (const r of rijen.values()) if (norm(r.naam) === norm(k.naam) && r.lid) return true;
  return false;
}

const set = JSON.parse(await readFile(path.join(hier, setNaam), 'utf8'));
const uitslag = [];
for (const v of set.vragen) {
  const body = { vraag: v.vraag, kanaal: 'testset', debug: true };
  if (model) body.model_kiezen = model;
  let r = await post(`/api/${gemeente}/vraag`, body);
  if (r.status >= 500) r = await post(`/api/${gemeente}/vraag`, body);
  const d = r.json || {};
  const rijen = new Map();
  const kaarten = d.kaarten || [];
  if (kaarten.length) {
    const namen = await post('/beheer/aanbieders', { sleutels: kaarten.map((k) => k.id) });
    for (const rij of namen.json?.rijen || []) rijen.set(rij.sleutel, rij);
  }
  const fouten = r.status === 200 ? controleer(v, d, rijen) : [`http ${r.status}: ${d.melding || ''}`];
  const stappen = d.debug?.stappen || [];
  uitslag.push({
    nr: v.nr,
    vraag: v.vraag,
    goed: fouten.length === 0,
    fouten,
    uitkomst: d.uitkomst,
    kaarten: kaarten.map((k) => `${k.naam}${k.lid ? ' (lid)' : ''}`),
    onbekend: d.onbekend || [],
    doorsturen: Boolean(d.doorsturen),
    ms: r.ms,
    ms_server: d.duur_ms,
    stappen: stappen.map((s) => ({ stap: s.stap, model: s.verbruik?.model, ms: s.verbruik?.ms, invoer: s.verbruik?.invoer, uitvoer: s.verbruik?.uitvoer })),
    begrip: d.debug?.begrip,
  });
  const u = uitslag[uitslag.length - 1];
  console.log(`${u.goed ? 'GOED' : 'FOUT'} ${String(v.nr).padStart(2)} ${(u.ms / 1000).toFixed(1)}s ${u.uitkomst || '-'} | ${v.vraag} -> ${u.kaarten.join('; ') || '-'}${u.fouten.length ? ' | ' + u.fouten.join(' / ') : ''}`);
}

const goed = uitslag.filter((u) => u.goed).length;
const tijden = uitslag.map((u) => u.ms).sort((a, b) => a - b);
const verzonnen = uitslag.filter((u) => u.fouten.some((f) => /database|niet in de bron|ten onrechte/.test(f))).length;
const invoer = uitslag.reduce((s, u) => s + u.stappen.reduce((t, x) => t + (x.invoer || 0), 0), 0);
const uitvoer = uitslag.reduce((s, u) => s + u.stappen.reduce((t, x) => t + (x.uitvoer || 0), 0), 0);
const samenvatting = {
  model_kiezen: model || 'standaard',
  goed,
  totaal: uitslag.length,
  verzonnen,
  traagste_s: tijden[tijden.length - 1] / 1000,
  mediaan_s: tijden[Math.floor(tijden.length / 2)] / 1000,
  boven_10s: tijden.filter((t) => t > 10000).length,
  tokens_invoer: invoer,
  tokens_uitvoer: uitvoer,
};
console.log('\n' + JSON.stringify(samenvatting));
await writeFile(path.join(hier, `uitslag-${setDeel}${model || 'standaard'}.json`), JSON.stringify({ samenvatting, uitslag }, null, 2));
