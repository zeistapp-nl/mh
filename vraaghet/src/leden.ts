import { pool } from './db.js';

// Koppelingen tussen een klant uit de ledenlijst en een vermelding in de gegevens.
// Ze staan in een eigen tabel en worden na elke import opnieuw toegepast, zodat een nieuwe import een partner niet ongemerkt laat verdwijnen.
export async function pasKoppelingenToe(gemeente: string): Promise<number> {
  if (!pool) return 0;
  const r = await pool.query(
    `update aanbieder a set lid = true, lid_klant = k.klant, lid_pakket = k.pakket
       from lid_koppeling k
      where k.gemeente = a.gemeente and k.aanbieder = a.sleutel and a.gemeente = $1
        and (not a.lid or a.lid_klant <> k.klant or a.lid_pakket <> k.pakket)`,
    [gemeente],
  );
  return r.rowCount ?? 0;
}
