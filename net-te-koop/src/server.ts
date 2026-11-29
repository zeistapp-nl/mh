import { migreer, pglite, postgres } from './db.js';
import { alleGemeenten, laadGemeenten } from './gemeente.js';
import { leesInstellingen } from './instellingen.js';
import { maakTaken } from './taken.js';
import { maakApp } from './web.js';

const inst = leesInstellingen();
const db = inst.databaseUrl ? await postgres(inst.databaseUrl) : await pglite(inst.lokaleMap);
const nieuw = await migreer(db);
if (nieuw.length) console.log('database bijgewerkt:', nieuw.join(', '));
await laadGemeenten(db);

const taken = maakTaken(db, inst, () => alleGemeenten(db));
const app = await maakApp({ db, inst, taken: { ronde: taken.ronde, opvolging: taken.opvolging }, steekproef: taken.steekproef });
await app.listen({ host: '0.0.0.0', port: inst.poort });
console.log(`Net te koop luistert op poort ${inst.poort} (${inst.basisUrl})`);
if (!process.env.BEHEER_TOKEN) {
  console.log(inst.databaseUrl ? 'Let op: BEHEER_TOKEN is niet ingesteld; inloggen op /beheer kan niet.' : `Lokale beheersleutel: ${inst.beheerToken}`);
}
if (!inst.databaseUrl) console.log('Let op: geen DATABASE_URL; de gegevens staan alleen in het geheugen of in de lokale map.');
if (inst.planner) taken.start();

const stop = async () => {
  await app.close();
  await db.sluit();
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
