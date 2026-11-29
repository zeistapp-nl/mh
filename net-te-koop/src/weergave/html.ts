/** Kleine hulp om veilig HTML te schrijven: alles wat je invoegt wordt ontsnapt, tenzij het al veilig is. */
export class Veilig {
  constructor(public readonly waarde: string) {}
  toString() {
    return this.waarde;
  }
}

export const ruw = (tekst: string) => new Veilig(tekst);

export function ontsnap(tekst: unknown): string {
  return String(tekst ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function zet(waarde: unknown): string {
  if (waarde === null || waarde === undefined || waarde === false) return '';
  if (waarde instanceof Veilig) return waarde.waarde;
  if (Array.isArray(waarde)) return waarde.map(zet).join('');
  return ontsnap(waarde);
}

export function html(delen: TemplateStringsArray, ...waarden: unknown[]): Veilig {
  let uit = delen[0];
  for (let i = 0; i < waarden.length; i++) uit += zet(waarden[i]) + delen[i + 1];
  return new Veilig(uit);
}
