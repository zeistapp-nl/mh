import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  sluit(): Promise<void>;
}

const hier = dirname(fileURLToPath(import.meta.url));
export const projectMap = join(hier, '..');

/** Echte Postgres (Railway). */
export async function postgres(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  // Datums als tekst (JJJJ-MM-DD), zodat ze niet door tijdzones verschuiven.
  pg.types.setTypeParser(1082, (v: string) => v);
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  return {
    query: async (sql, params) => {
      const r = await pool.query(sql, params as any[]);
      return { rows: r.rows };
    },
    sluit: () => pool.end(),
  };
}

/** Postgres in het geheugen of in een map: voor tests en lokaal proberen. */
export async function pglite(map?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(map);
  return {
    query: async (sql, params) => {
      const r = await db.query(sql, params as any[], {
        parsers: { 1082: (v: string) => v },
      });
      return { rows: r.rows as any[] };
    },
    sluit: () => db.close(),
  };
}

export async function migreer(db: Db): Promise<string[]> {
  await db.query(
    'create table if not exists migratie (naam text primary key, op timestamptz not null default now())',
  );
  const gedaan = new Set((await db.query<{ naam: string }>('select naam from migratie')).rows.map((r) => r.naam));
  const map = join(projectMap, 'migraties');
  const nieuw: string[] = [];
  for (const naam of readdirSync(map).filter((f) => f.endsWith('.sql')).sort()) {
    if (gedaan.has(naam)) continue;
    const sql = readFileSync(join(map, naam), 'utf8');
    for (const deel of splitsSql(sql)) await db.query(deel);
    await db.query('insert into migratie (naam) values ($1)', [naam]);
    nieuw.push(naam);
  }
  return nieuw;
}

/** Splitst een migratiebestand in losse opdrachten (geen functies of dollar-quotes in gebruik). */
function splitsSql(sql: string): string[] {
  return sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n')
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean);
}
