import { opvolging } from './aanvraag.js';
import type { Db } from './db.js';
import type { Gemeente } from './gemeente.js';
import type { Instellingen } from './instellingen.js';
import { maakOphaler } from './lezers/ophaler.js';
import { verstuurWachtrij } from './mail.js';
import { draaiRonde, steekproef } from './ronde.js';
import { datumNl, uurNl } from './tijd.js';

export function maakTaken(db: Db, inst: Instellingen, gemeenten: () => Promise<Gemeente[]>) {
  // Elke ronde een eigen ophaler, zodat het plafond per ronde geldt. De naam vertelt de site wie we zijn.
  const ophaler = () => maakOphaler({ naam: `NetTeKoop/1.0 (+${inst.basisUrl}/uitleg; ${inst.contactVoorLezers})` });

  const taken = {
    ronde: async () => draaiRonde(db, await gemeenten(), { ophaler: ophaler() }),
    opvolging: async () => opvolging(db, await gemeenten(), inst, new Date()),
    steekproef: (makelaarId: number) => steekproef(db, makelaarId, ophaler()),
  };

  /** Neemt een taak in bezit als die sinds `sinds` nog niet gestart is. Zo draait hij maar één keer. */
  async function neem(naam: string, sinds: Date): Promise<boolean> {
    await db.query('insert into taak (naam) values ($1) on conflict (naam) do nothing', [naam]);
    const r = await db.query('update taak set laatst = now() where naam = $1 and (laatst is null or laatst < $2) returning naam', [naam, sinds]);
    return r.rows.length > 0;
  }

  async function tik() {
    const nu = new Date();
    try {
      // Dagelijkse ophaalronde: vanaf 06:00 Nederlandse tijd, één keer per dag.
      if (uurNl(nu) >= 6) {
        const vandaagZes = new Date(`${datumNl(nu)}T00:00:00Z`);
        if (await neem('ronde', vandaagZes)) {
          const uit = await taken.ronde();
          console.log('ophaalronde:', JSON.stringify(uit));
        }
      }
      // Opvolging en mail: elk uur.
      if (await neem('opvolging', new Date(nu.getTime() - 55 * 60 * 1000))) {
        const o = await taken.opvolging();
        const m = await verstuurWachtrij(db, inst, await gemeenten());
        if (o.herinnerd || o.gemeld || o.gevraagd || o.gewist || m.verstuurd || m.mislukt) console.log('opvolging:', JSON.stringify(o), 'mail:', JSON.stringify(m));
      }
    } catch (e) {
      console.error('vaste taak mislukt:', e);
    }
  }

  return {
    ...taken,
    start(): () => void {
      const klok = setInterval(tik, 5 * 60 * 1000);
      setTimeout(tik, 15 * 1000);
      return () => clearInterval(klok);
    },
  };
}
