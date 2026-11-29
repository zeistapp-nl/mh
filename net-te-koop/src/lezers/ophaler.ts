import type { Ophaler, Pagina } from './soorten.js';

export interface OphalerOpties {
  /** Naam waarmee we ons bij de site melden, met contactadres. */
  naam: string;
  pauzeMs?: number;
  maxPaginas?: number;
  tijdMs?: number;
  fetch?: typeof fetch;
}

/**
 * Nette ophaler: één verzoek tegelijk, een pauze ertussen, een plafond per ronde,
 * en geen pagina's die de site in robots.txt afsluit.
 */
export function maakOphaler(o: OphalerOpties): Ophaler {
  const haal = o.fetch ?? fetch;
  const pauze = o.pauzeMs ?? 1000;
  const max = o.maxPaginas ?? 150;
  const tijd = o.tijdMs ?? 20000;
  let aantal = 0;
  let laatste = 0;
  const robots = new Map<string, string[]>();

  async function wacht() {
    const nog = laatste + pauze - Date.now();
    if (nog > 0) await new Promise((r) => setTimeout(r, nog));
    laatste = Date.now();
  }

  async function verzoek(url: string): Promise<Response> {
    if (++aantal > max) throw new Error(`plafond van ${max} verzoeken per ronde bereikt`);
    await wacht();
    return haal(url, {
      headers: { 'user-agent': o.naam, accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.5' },
      redirect: 'follow',
      signal: AbortSignal.timeout(tijd),
    });
  }

  async function magOphalen(url: string): Promise<boolean> {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return false;
    let regels = robots.get(u.origin);
    if (!regels) {
      regels = [];
      try {
        const r = await verzoek(`${u.origin}/robots.txt`);
        if (r.ok) regels = leesRobots(await r.text());
      } catch {
        regels = [];
      }
      robots.set(u.origin, regels);
    }
    return !regels.some((pad) => pad !== '' && u.pathname.startsWith(pad));
  }

  return {
    async pagina(url: string): Promise<Pagina> {
      if (!(await magOphalen(url))) throw new Error(`robots.txt sluit ${url} af`);
      const r = await verzoek(url);
      return { url: r.url || url, status: r.status, tekst: await r.text() };
    },
    async bestand(url: string, maxBytes: number) {
      if (!(await magOphalen(url))) return null;
      const r = await verzoek(url);
      if (!r.ok) return null;
      const mime = (r.headers.get('content-type') ?? '').split(';')[0].trim();
      if (!/^image\/(jpeg|png|webp)$/.test(mime)) return null;
      const data = Buffer.from(await r.arrayBuffer());
      if (data.length === 0 || data.length > maxBytes) return null;
      return { mime, data };
    },
  };
}

/** De Disallow-regels die voor alle bezoekers gelden. */
export function leesRobots(tekst: string): string[] {
  const uit: string[] = [];
  let geldt = false;
  for (const ruw of tekst.split(/\r?\n/)) {
    const regel = ruw.replace(/#.*$/, '').trim();
    const m = regel.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const sleutel = m[1].toLowerCase();
    if (sleutel === 'user-agent') geldt = m[2].trim() === '*';
    else if (sleutel === 'disallow' && geldt) uit.push(m[2].trim());
  }
  return uit;
}
