import type { Gemeente } from './gemeenten.js';
import { pool } from './db.js';

// Zet pagina's uit het CMS om naar regels voor het zoeken. Zonder AI: alleen wat letterlijk in de pagina staat.

export interface BronPagina {
  sleutel: string;
  rubriek: string;
  cms_id: string;
  titel: string;
  html: string;
  live: boolean;
  lijst_tekst: string;
  extra: string;
}

export interface AanbiederRegel {
  sleutel: string;
  rubriek: string;
  bron_cms_id: string;
  bron_zichtbaar: boolean;
  soort: string;
  naam: string;
  aanbod: string;
  omschrijving: string;
  adres: string;
  telefoon: string;
  email: string;
  website: string;
  zoekwoorden: string;
  openingstijden: string;
  tekst: string;
}

export interface ActiviteitRegel {
  sleutel: string;
  bron_cms_id: string;
  zichtbaar: boolean;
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

const ENTITEITEN: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', euro: '€',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', rsaquo: '›', lsaquo: '‹', laquo: '«', raquo: '»', bull: '•', middot: '·',
  reg: '®', copy: '©', trade: '™', deg: '°', szlig: 'ß',
  eacute: 'é', egrave: 'è', euml: 'ë', ecirc: 'ê', aacute: 'á', agrave: 'à', acirc: 'â', auml: 'ä', iacute: 'í', iuml: 'ï', icirc: 'î',
  oacute: 'ó', ouml: 'ö', ocirc: 'ô', uacute: 'ú', uuml: 'ü', ucirc: 'û', ccedil: 'ç', ntilde: 'ñ', Eacute: 'É', Euml: 'Ë', Ouml: 'Ö', Uuml: 'Ü',
};

export function ontcijfer(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (heel, code: string) => {
    if (code.startsWith('#')) {
      const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
    }
    return ENTITEITEN[code] ?? ENTITEITEN[code.toLowerCase()] ?? heel;
  });
}

// Tekst zonder opmaak; elke alinea, regel of tabelrij op een eigen regel.
export function platteTekst(html: string): string {
  return ontcijfer(
    html
      .replace(/<(br|hr)[^>]*>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr|section|ul|ol|table)>/gi, '\n')
      .replace(/<\/t[dh]>/gi, ' ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function kort(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const deel = t.slice(0, max);
  const punt = Math.max(deel.lastIndexOf('. '), deel.lastIndexOf('! '), deel.lastIndexOf('? '));
  if (punt > max * 0.5) return deel.slice(0, punt + 1);
  const spatie = deel.lastIndexOf(' ');
  return `${deel.slice(0, spatie > 0 ? spatie : max)}…`;
}

// Verborgen zoekwoorden staan in een blok dat de lezer niet ziet.
function verborgen(html: string): { zoekwoorden: string; rest: string } {
  const woorden: string[] = [];
  const rest = html.replace(/<div[^>]*aria-hidden="true"[^>]*>([\s\S]*?)<\/div>/gi, (_heel, inhoud: string) => {
    woorden.push(platteTekst(inhoud).replace(/\n/g, ', '));
    return ' ';
  });
  return { zoekwoorden: woorden.join(', '), rest };
}

const DAGEN = 'maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag';

export function openingstijden(tekst: string): string {
  const regels: string[] = [];
  const kop = new RegExp(`^(${DAGEN})\\b\\s*:?\\s*(.*)$`, 'i');
  for (const regel of tekst.split('\n')) {
    const r = regel.trim();
    if (r.length > 70) continue;
    const m = kop.exec(r);
    if (!m) continue;
    // Sommige pagina's zetten bij elke dag het woord "vandaag" klaar; dat hoort niet bij de tijden.
    const rest = (m[2] || '').replace(/\bvandaag\b/gi, '').replace(/\s+/g, ' ').trim();
    if (!/\d|gesloten|afspraak|open/i.test(rest)) continue;
    const dag = (m[1] || '').charAt(0).toUpperCase() + (m[1] || '').slice(1).toLowerCase();
    regels.push(/^(t\/m|tot en met|en |- ?[a-z])/i.test(rest) ? `${dag} ${rest}` : `${dag}: ${rest}`);
  }
  if (regels.length < 2 && !regels.some((r) => /t\/m|tot en met/i.test(r))) return '';
  return regels.join('; ').slice(0, 400);
}

function adresUit(tekst: string, kernen: string[]): string {
  const plaats = `(${kernen.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}|[A-Z][a-zà-ÿ]+)`;
  const re = new RegExp(`([A-Z][A-Za-zÀ-ÿ'’.\\- ]{2,40}? \\d+[A-Za-z0-9\\- ]{0,8}?),? ?\\n?(\\d{4} ?[A-Z]{2}),? ${plaats}`);
  const m = re.exec(tekst);
  if (!m) return '';
  return `${(m[1] || '').trim()}, ${(m[2] || '').replace(/^(\d{4}) ?/, '$1 ')} ${m[3] || ''}`.replace(/\s+/g, ' ').trim();
}

function telefoonUit(html: string, tekst: string, ookUitTekst: boolean): string {
  const link = /href="tel:([^"]+)"/i.exec(html);
  if (link) return (link[1] || '').replace(/[^\d+]/g, '');
  if (!ookUitTekst) return '';
  const alle = [...new Set((tekst.match(/(?:\+31[ -]?|\b0)\d(?:[ -]?\d){8}\b/g) || []).map((n) => n.replace(/[^\d+]/g, '')))];
  return alle.length === 1 ? alle[0] || '' : '';
}

const GEEN_WEBSITE = /linkstracker|facebook\.|instagram\.|wa\.me|whatsapp|google\.[a-z.]+\/maps|maps\.app|goo\.gl|linkedin\.|youtube\.|youtu\.be|tiktok\.|businessapps|blob\.core\.windows/i;

function websiteUit(html: string): string {
  const ankers = [...html.matchAll(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)];
  for (const a of ankers) {
    const zichtbaar = platteTekst(a[2] || '').trim();
    if (/^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(zichtbaar) && !zichtbaar.includes('@') && !GEEN_WEBSITE.test(zichtbaar)) {
      return zichtbaar.replace(/^https?:\/\//i, '').replace(/\/$/, '');
    }
  }
  for (const a of ankers) {
    const href = a[1] || '';
    if (/^https?:\/\//i.test(href) && !GEEN_WEBSITE.test(href)) return href.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  }
  return '';
}

function eersteAlinea(tekst: string, titel: string): string {
  const regels = tekst.split('\n').map((r) => r.trim());
  const goed = regels.filter(
    (r) =>
      r.length >= 40 &&
      r.toLowerCase() !== titel.toLowerCase() &&
      // Een adresregel of een regel met openingstijden is geen omschrijving; die staan al in eigen velden.
      !/\b\d{4}\s?[A-Z]{2}\b/.test(r) &&
      !/\b(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b.*\d{1,2}[:.]\d{2}/i.test(r),
  );
  return kort(goed.slice(0, 2).join(' '), 300);
}

interface Extra {
  categorieen?: { naam?: string }[];
  adres?: string;
  postcode?: string;
  plaats?: string;
  telefoon?: string;
  email?: string;
  website?: string;
  evenement?: { startdatum?: string; starttijd?: string; einddatum?: string; eindtijd?: string; heeft_einddatum?: boolean; locatie?: string; adres?: string; plaats?: string };
  overige_velden?: { locatie?: string; adres?: string; plaats?: string };
}

function leesExtra(s: string): Extra {
  try {
    const o = JSON.parse(s) as unknown;
    return o && typeof o === 'object' ? (o as Extra) : {};
  } catch {
    return {};
  }
}

// dd-mm-jjjj naar jjjj-mm-dd, zodat datums als tekst te vergelijken zijn.
function isoDatum(s: string | undefined): string {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})/.exec(s || '');
  return m ? `${m[3]}-${(m[2] || '').padStart(2, '0')}-${(m[1] || '').padStart(2, '0')}` : '';
}

function tijd(s: string | undefined): string {
  const m = /^(\d{1,2})[:.](\d{2})/.exec(s || '');
  return m ? `${(m[1] || '').padStart(2, '0')}:${m[2]}` : '';
}

export function naarActiviteit(g: Gemeente, p: BronPagina): ActiviteitRegel | null {
  const extra = leesExtra(p.extra);
  const e = extra.evenement || {};
  const begin = isoDatum(e.startdatum);
  if (!p.titel || !begin) return null;
  const { rest } = verborgen(p.html);
  const tekst = platteTekst(rest);
  const eind = e.heeft_einddatum ? isoDatum(e.einddatum) : '';
  return {
    sleutel: `${g.sleutel}|${p.cms_id}|a`,
    bron_cms_id: p.cms_id,
    zichtbaar: p.live,
    titel: p.titel.trim(),
    begin_datum: begin,
    begin_tijd: tijd(e.starttijd),
    eind_datum: eind && eind >= begin ? eind : '',
    eind_tijd: tijd(e.eindtijd),
    locatie: (e.locatie || '').trim() === p.titel.trim() ? '' : (e.locatie || '').trim(),
    adres: [e.adres, e.plaats].map((x) => (x || '').trim()).filter(Boolean).join(', '),
    omschrijving: eersteAlinea(tekst, p.titel),
    website: websiteUit(rest),
    tekst: tekst.slice(0, 3000),
  };
}

export function naarAanbieder(g: Gemeente, p: BronPagina): AanbiederRegel | null {
  if (!p.titel || /data-pb-type="Aanmeldpagina"/i.test(p.html)) return null;
  const info = g.infoRubrieken.includes(p.rubriek);
  const extra = leesExtra(p.extra);
  const { zoekwoorden, rest } = verborgen(p.html);
  const tekst = platteTekst(rest);
  const categorieen = (extra.categorieen || []).map((c) => (c.naam || '').trim()).filter(Boolean);
  const branches = categorieen.filter((c) => !c.startsWith('📍'));
  const gebieden = categorieen.filter((c) => c.startsWith('📍')).map((c) => c.replace('📍', '').trim());
  const adresVelden = [extra.adres, [extra.postcode, extra.plaats].filter(Boolean).join(' ')].map((x) => (x || '').trim()).filter(Boolean).join(', ');
  return {
    sleutel: `${g.sleutel}|${p.cms_id}|1`,
    rubriek: p.rubriek,
    bron_cms_id: p.cms_id,
    bron_zichtbaar: p.live,
    soort: info ? 'infopagina' : 'pagina',
    naam: p.titel.trim(),
    aanbod: branches.join(', ').slice(0, 200),
    omschrijving: eersteAlinea(tekst, p.titel),
    adres: adresVelden || (info ? '' : adresUit(tekst, g.kernen)),
    telefoon: (extra.telefoon || '').replace(/[^\d+]/g, '') || (info ? '' : telefoonUit(rest, tekst, true)),
    email: (extra.email || '').trim() || (info ? '' : (/href="mailto:([^"?]+)/i.exec(rest)?.[1] || '').trim()),
    website: (extra.website || '').replace(/^https?:\/\//i, '').replace(/\/$/, '') || (info ? '' : websiteUit(rest)),
    zoekwoorden: [zoekwoorden, gebieden.join(', ')].filter(Boolean).join(', ').slice(0, 600),
    openingstijden: info ? '' : openingstijden(tekst),
    tekst: tekst.slice(0, 5000),
  };
}

export async function bewaarPaginas(g: Gemeente, paginas: BronPagina[]): Promise<number> {
  if (!pool) return 0;
  let n = 0;
  for (const p of paginas) {
    if (!p.sleutel || !p.cms_id) continue;
    await pool.query(
      `insert into bron_pagina (sleutel, gemeente, rubriek, cms_id, titel, html, live, lijst_tekst, extra, bijgewerkt)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())
       on conflict (sleutel) do update set gemeente = excluded.gemeente, rubriek = excluded.rubriek, cms_id = excluded.cms_id, titel = excluded.titel,
         html = excluded.html, live = excluded.live, lijst_tekst = excluded.lijst_tekst, extra = excluded.extra, bijgewerkt = now()`,
      [p.sleutel, g.sleutel, p.rubriek, p.cms_id, p.titel, p.html, p.live, p.lijst_tekst, p.extra],
    );
    n += 1;
  }
  return n;
}

// Leidt uit alle bewaarde pagina's de regels af. Mag vaker draaien; ledengegevens blijven staan.
export async function verwerk(g: Gemeente): Promise<{ paginas: number; aanbieders: number; activiteiten: number; overgeslagen: number }> {
  if (!pool) return { paginas: 0, aanbieders: 0, activiteiten: 0, overgeslagen: 0 };
  const r = await pool.query('select sleutel, rubriek, cms_id, titel, html, live, lijst_tekst, extra from bron_pagina where gemeente = $1', [g.sleutel]);
  let aanbieders = 0;
  let activiteiten = 0;
  let overgeslagen = 0;
  for (const p of r.rows as BronPagina[]) {
    if (g.agendaRubrieken.includes(p.rubriek)) {
      const a = naarActiviteit(g, p);
      if (!a) {
        overgeslagen += 1;
        continue;
      }
      await pool.query(
        `insert into activiteit (sleutel, gemeente, bron_cms_id, zichtbaar, titel, begin_datum, begin_tijd, eind_datum, eind_tijd, locatie, adres, omschrijving, website, tekst, bijgewerkt)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14, now())
         on conflict (sleutel) do update set zichtbaar = excluded.zichtbaar, titel = excluded.titel, begin_datum = excluded.begin_datum, begin_tijd = excluded.begin_tijd,
           eind_datum = excluded.eind_datum, eind_tijd = excluded.eind_tijd, locatie = excluded.locatie, adres = excluded.adres, omschrijving = excluded.omschrijving,
           website = excluded.website, tekst = excluded.tekst, bijgewerkt = now()`,
        [a.sleutel, g.sleutel, a.bron_cms_id, a.zichtbaar, a.titel, a.begin_datum, a.begin_tijd, a.eind_datum, a.eind_tijd, a.locatie, a.adres, a.omschrijving, a.website, a.tekst],
      );
      activiteiten += 1;
      continue;
    }
    const a = naarAanbieder(g, p);
    if (!a) {
      overgeslagen += 1;
      // Een aanmeldpagina is geen aanbieder: een eerder aangemaakte regel verdwijnt uit het zoeken.
      await pool.query(`update aanbieder set bron_zichtbaar = false where sleutel = $1 and not lid`, [`${g.sleutel}|${p.cms_id}|1`]);
      continue;
    }
    await pool.query(
      `insert into aanbieder (sleutel, gemeente, rubriek, categorie, bron_cms_id, bron_zichtbaar, soort, naam, aanbod, omschrijving, adres, telefoon, email, website, zoekwoorden, openingstijden, tekst, bijgewerkt)
       values ($1,$2,$3,'',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, now())
       on conflict (sleutel) do update set rubriek = excluded.rubriek, bron_cms_id = excluded.bron_cms_id, bron_zichtbaar = excluded.bron_zichtbaar, soort = excluded.soort,
         naam = excluded.naam, aanbod = excluded.aanbod, omschrijving = excluded.omschrijving, adres = excluded.adres, telefoon = excluded.telefoon, email = excluded.email,
         website = excluded.website, zoekwoorden = excluded.zoekwoorden, openingstijden = excluded.openingstijden, tekst = excluded.tekst, bijgewerkt = now()`,
      [a.sleutel, g.sleutel, a.rubriek, a.bron_cms_id, a.bron_zichtbaar, a.soort, a.naam, a.aanbod, a.omschrijving, a.adres, a.telefoon, a.email, a.website, a.zoekwoorden, a.openingstijden, a.tekst],
    );
    aanbieders += 1;
  }
  return { paginas: r.rows.length, aanbieders, activiteiten, overgeslagen };
}
