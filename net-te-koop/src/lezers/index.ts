import * as cheerio from 'cheerio';
import { kortTekst, leesPrijs, leesStatus, type BronRij, type GelezenWoning, type Lezer, type Ophaler } from './soorten.js';

/**
 * Lezer "voorbeeld": geeft de woningen terug die in de instellingen van de bron staan.
 * Alleen voor tests en voor de voorbeeldpagina; haalt niets van internet.
 */
const voorbeeld: Lezer = {
  async lees(bron: BronRij): Promise<GelezenWoning[]> {
    return (bron.instellingen?.woningen ?? []) as GelezenWoning[];
  },
};

export interface SiteInstellingen {
  /** Overzichtspagina's met het aanbod op de eigen site van het kantoor. */
  lijsten: string[];
  /** CSS-selector van één woning in de lijst. */
  item: string;
  link: string;
  adres: string;
  postcode?: string;
  plaats?: string;
  prijs?: string;
  status?: string;
  /** Selector van de link naar de volgende pagina van de lijst. */
  volgende?: string;
  /** Alleen bij een partner: selectors op de woningpagina. */
  detail?: { tekst?: string; foto?: string };
  maxPaginas?: number;
}

/**
 * Lezer "site": leest het aanbod van de eigen site van het kantoor aan de hand van selectors.
 * Per soort site (bijvoorbeeld alle sites van één bouwer) is één set instellingen genoeg.
 */
const site: Lezer = {
  async lees(bron: BronRij, ophaler: Ophaler): Promise<GelezenWoning[]> {
    const i = bron.instellingen as SiteInstellingen;
    if (!i?.lijsten?.length || !i.item || !i.link || !i.adres) throw new Error('instellingen van de lezer zijn niet compleet');
    const gevonden = new Map<string, GelezenWoning>();
    const gezien = new Set<string>();
    const wachtrij = [...i.lijsten];
    let paginas = 0;
    while (wachtrij.length && paginas < (i.maxPaginas ?? 25)) {
      const url = wachtrij.shift()!;
      if (gezien.has(url)) continue;
      gezien.add(url);
      paginas++;
      const p = await ophaler.pagina(url);
      if (p.status >= 400) throw new Error(`${url} gaf status ${p.status}`);
      const $ = cheerio.load(p.tekst);
      $(i.item).each((_, el) => {
        const blok = $(el);
        const href = blok.find(i.link).first().attr('href') ?? blok.attr('href');
        const adres = tekstVan(blok.find(i.adres).first());
        if (!href || !adres) return;
        const doel = new URL(href, p.url).toString().split('#')[0];
        const prijs = leesPrijs(i.prijs ? tekstVan(blok.find(i.prijs).first()) : undefined);
        gevonden.set(doel, {
          sleutel: doel,
          url: doel,
          adres,
          postcode: i.postcode ? tekstVan(blok.find(i.postcode).first()).match(/\d{4}\s?[A-Za-z]{2}/)?.[0] : undefined,
          plaats: i.plaats ? tekstVan(blok.find(i.plaats).first()).replace(/\d{4}\s?[A-Za-z]{2}/, '').trim() || undefined : undefined,
          vraagprijs: prijs.bedrag,
          prijsToevoeging: prijs.toevoeging,
          status: leesStatus(i.status ? tekstVan(blok.find(i.status).first()) : blok.text()),
        });
      });
      if (i.volgende) {
        const verder = $(i.volgende).first().attr('href');
        if (verder) wachtrij.push(new URL(verder, p.url).toString());
      }
    }
    const lijst = [...gevonden.values()];
    if (i.detail && bron.instellingen?.metDetail) {
      for (const w of lijst) {
        if (w.status !== 'beschikbaar' && w.status !== 'onder_bod') continue;
        try {
          const p = await ophaler.pagina(w.url);
          const $ = cheerio.load(p.tekst);
          if (i.detail.tekst) w.tekst = kortTekst(tekstVan($(i.detail.tekst).first()));
          if (i.detail.foto) {
            const el = $(i.detail.foto).first();
            const bron2 = el.attr('content') ?? el.attr('src') ?? el.attr('data-src');
            if (bron2) w.fotoUrl = new URL(bron2, p.url).toString();
          }
        } catch {
          // Zonder woningpagina blijft het bij de gegevens uit de lijst.
        }
      }
    }
    return lijst;
  },
};

function tekstVan(el: cheerio.Cheerio<any>): string {
  return el.text().replace(/\s+/g, ' ').trim();
}

export const lezers: Record<string, Lezer> = { voorbeeld, site };
