const ZONE = 'Europe/Amsterdam';
const DAG_MS = 24 * 60 * 60 * 1000;

export const dagenTerug = (nu: Date, dagen: number) => new Date(nu.getTime() - dagen * DAG_MS);
export const dagenVooruit = (nu: Date, dagen: number) => new Date(nu.getTime() + dagen * DAG_MS);

/** Datum in Nederland als JJJJ-MM-DD. */
export function datumNl(d: Date): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return p;
}

export function uurNl(d: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', hour12: false }).format(d));
}

function weekdagNl(d: Date): number {
  const naam = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, weekday: 'short' }).format(d);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(naam);
}

/** Telt hele werkdagen (maandag tot en met vrijdag) die tussen twee momenten zijn verstreken. */
export function werkdagenTussen(van: Date, tot: Date): number {
  let n = 0;
  for (let t = van.getTime() + DAG_MS; t <= tot.getTime(); t += DAG_MS) {
    const w = weekdagNl(new Date(t));
    if (w >= 1 && w <= 5) n++;
  }
  return n;
}

/** "vandaag 06:00", "gisteren 06:00" of "dinsdag 25 november". */
export function wanneer(d: Date, nu: Date): string {
  const tijd = new Intl.DateTimeFormat('nl-NL', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' }).format(d);
  const dag = datumNl(d);
  if (dag === datumNl(nu)) return `vandaag ${tijd}`;
  if (dag === datumNl(dagenTerug(nu, 1))) return `gisteren ${tijd}`;
  return new Intl.DateTimeFormat('nl-NL', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long' }).format(d);
}

/** "vandaag", "gisteren", "dinsdag" (binnen een week) of "25 november". */
export function dagNaam(d: Date, nu: Date): string {
  const dag = datumNl(d);
  if (dag === datumNl(nu)) return 'vandaag';
  if (dag === datumNl(dagenTerug(nu, 1))) return 'gisteren';
  if (nu.getTime() - d.getTime() < 7 * DAG_MS) {
    return new Intl.DateTimeFormat('nl-NL', { timeZone: ZONE, weekday: 'long' }).format(d);
  }
  return new Intl.DateTimeFormat('nl-NL', { timeZone: ZONE, day: 'numeric', month: 'long' }).format(d);
}

export function maandNaam(jaarMaand: string): string {
  const [j, m] = jaarMaand.split('-').map(Number);
  return new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(j, m - 1, 15)));
}

export function euro(bedrag: number): string {
  return '€ ' + new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 0 }).format(bedrag);
}
