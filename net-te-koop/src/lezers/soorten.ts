export type Status = 'beschikbaar' | 'onder_bod' | 'verkocht_ov' | 'verkocht';

/** Wat een lezer per woning teruggeeft. Bewust weinig: geen namen, geen volledige teksten. */
export interface GelezenWoning {
  /** Vaste sleutel van de woning in de bron, meestal het webadres of het objectnummer. */
  sleutel: string;
  url: string;
  /** Straat met huisnummer, zoals het kantoor het schrijft. */
  adres: string;
  postcode?: string;
  plaats?: string;
  vraagprijs?: number;
  prijsToevoeging?: string;
  status: Status;
  /** Datum waarop het kantoor de woning aanmeldde (JJJJ-MM-DD), als de bron die geeft. */
  aangemeldOp?: string;
  /** Alleen gebruikt bij een partner met toestemming voor foto en tekst. */
  tekst?: string;
  fotoUrl?: string;
  /** Alleen als het kantoor de verkoopprijs zelf deelt. */
  verkoopprijs?: number;
}

export interface BronRij {
  id: number;
  makelaar_id: number;
  soort: string;
  adres: string | null;
  instellingen: any;
}

export interface Pagina {
  url: string;
  status: number;
  tekst: string;
}

export interface Ophaler {
  /** Haalt een pagina op, met pauze tussen verzoeken en met respect voor robots.txt. */
  pagina(url: string): Promise<Pagina>;
  bestand(url: string, maxBytes: number): Promise<{ mime: string; data: Buffer } | null>;
}

export interface Lezer {
  lees(bron: BronRij, ophaler: Ophaler): Promise<GelezenWoning[]>;
}

/** "€ 595.000 k.k." wordt { bedrag: 595000, toevoeging: "k.k." }. */
export function leesPrijs(tekst: string | undefined): { bedrag?: number; toevoeging?: string } {
  if (!tekst) return {};
  const m = tekst.replace(/\s+/g, ' ').match(/(\d{1,3}(?:[.\s]\d{3})+|\d{4,})/);
  const bedrag = m ? Number(m[1].replace(/[.\s]/g, '')) : undefined;
  const t = tekst.toLowerCase();
  const toevoeging = /k\.?\s?k\.?/.test(t) ? 'k.k.' : /v\.?\s?o\.?\s?n\.?/.test(t) ? 'v.o.n.' : undefined;
  return { bedrag: bedrag && bedrag >= 10000 ? bedrag : undefined, toevoeging };
}

/** Leest de status uit de woorden die het kantoor gebruikt. */
export function leesStatus(tekst: string | undefined): Status {
  const t = (tekst ?? '').toLowerCase();
  if (/verkocht\s*(onder|o\.?\s?v)/.test(t)) return 'verkocht_ov';
  if (/verkocht/.test(t)) return 'verkocht';
  if (/onder\s*bod|onder\s*optie/.test(t)) return 'onder_bod';
  return 'beschikbaar';
}

/** Korte beschrijving: de eerste zinnen, hooguit ongeveer 160 tekens. */
export function kortTekst(tekst: string | undefined, max = 160): string | undefined {
  const schoon = (tekst ?? '').replace(/\s+/g, ' ').trim();
  if (!schoon) return undefined;
  if (schoon.length <= max) return schoon;
  const deel = schoon.slice(0, max);
  const zin = deel.lastIndexOf('. ');
  if (zin > 60) return deel.slice(0, zin + 1);
  return deel.slice(0, deel.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…';
}
