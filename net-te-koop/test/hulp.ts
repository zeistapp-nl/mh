import { migreer, pglite, postgres, type Db } from '../src/db.js';
import { alleGemeenten, laadGemeenten, type Gemeente } from '../src/gemeente.js';

/**
 * Database voor een test. Standaard in het geheugen; met TEST_PG_URL op een echte Postgres,
 * waar elke test een eigen schema krijgt.
 */
export async function testDb(): Promise<{ db: Db; zeist: Gemeente; gemeenten: Gemeente[] }> {
  let db: Db;
  if (process.env.TEST_PG_URL) {
    const schema = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const eerst = await postgres(process.env.TEST_PG_URL);
    await eerst.query(`create schema ${schema}`);
    await eerst.sluit();
    const u = new URL(process.env.TEST_PG_URL);
    u.searchParams.set('options', `-c search_path=${schema}`);
    db = await postgres(u.toString());
  } else {
    db = await pglite();
  }
  await migreer(db);
  await laadGemeenten(db);
  const gemeenten = await alleGemeenten(db);
  return { db, zeist: gemeenten.find((g) => g.id === 'zeist')!, gemeenten };
}

import type { Haal } from '../src/gebied.js';
import type { GelezenWoning, Ophaler } from '../src/lezers/soorten.js';

/** Ophaler die niets van internet haalt; geeft voor foto's een klein plaatje terug. */
export const nepOphaler: Ophaler = {
  async pagina(url) {
    return { url, status: 200, tekst: '' };
  },
  async bestand() {
    return { mime: 'image/jpeg', data: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) };
  },
};

const WIJK_BIJ_PC4: Record<string, [string, string]> = {
  '3701': ['Zeist', 'WK035501'],
  '3705': ['Zeist', 'WK035502'],
  '3704': ['Zeist', 'WK035503'],
  '3708': ['Zeist', 'WK035504'],
  '3711': ['Austerlitz', 'WK035504'],
  '3734': ['Den Dolder', 'WK035505'],
};

/** PDOK-nabootsing: leidt woonplaats en wijk af uit de postcode in de vraag. */
export const nepPdok: Haal = async (url) => {
  const pc = decodeURIComponent(url).match(/postcode:(\d{4})[A-Z]{2}/)?.[1];
  const [woonplaats, wijk] = (pc && WIJK_BIJ_PC4[pc]) || [];
  return {
    ok: true,
    status: 200,
    json: async () => ({ response: { docs: woonplaats ? [{ woonplaatsnaam: woonplaats, wijkcode: wijk, buurtnaam: 'Testbuurt', postcode: `${pc}AA` }] : [] } }),
  };
};

export function woning(nr: number, extra: Partial<GelezenWoning> = {}): GelezenWoning {
  return {
    sleutel: `w${nr}`,
    url: `https://kantoor.example/woning/${nr}`,
    adres: `Teststraat ${nr}`,
    postcode: '3701 AA',
    plaats: 'Zeist',
    vraagprijs: 400000 + nr * 1000,
    prijsToevoeging: 'k.k.',
    status: 'beschikbaar',
    ...extra,
  };
}

/** Geeft een kantoor toestemming en een bron met de lezer "voorbeeld". */
export async function sluitAan(
  db: Db,
  naam: string,
  opties: { woningen?: GelezenWoning[]; onderdelen?: Record<string, boolean>; zonderToestemming?: boolean; aanvraagEmail?: string } = {},
): Promise<{ makelaarId: number; bronId: number }> {
  const m = await db.query<{ id: number }>("select id from makelaar where gemeente_id = 'zeist' and naam = $1", [naam]);
  const makelaarId = m.rows[0].id;
  if (opties.aanvraagEmail) await db.query('update makelaar set aanvraag_email = $2 where id = $1', [makelaarId, opties.aanvraagEmail]);
  if (!opties.zonderToestemming) {
    await db.query(
      `insert into toestemming (makelaar_id, naam_ondertekenaar, email, tekst_versie, onderdelen) values ($1,'Test Persoon','test@kantoor.example','test',$2::jsonb)`,
      [makelaarId, JSON.stringify(opties.onderdelen ?? { aanbod: true })],
    );
  }
  const b = await db.query<{ id: number }>(
    `insert into bron (makelaar_id, soort, adres, instellingen, actief) values ($1,'voorbeeld','https://kantoor.example',$2::jsonb,true) returning id`,
    [makelaarId, JSON.stringify({ woningen: opties.woningen ?? [] })],
  );
  return { makelaarId, bronId: b.rows[0].id };
}

export async function zetAanbod(db: Db, bronId: number, woningen: GelezenWoning[]) {
  await db.query('update bron set instellingen = $2::jsonb where id = $1', [bronId, JSON.stringify({ woningen })]);
}
