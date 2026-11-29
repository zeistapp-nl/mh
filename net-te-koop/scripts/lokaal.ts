/**
 * Start de app lokaal met een database in het geheugen, om de schermen te bekijken.
 * Zet alleen lokaal een proefadres bij de partner, zodat de formulieren te zien zijn. Haalt niets van internet.
 */
import { migreer, pglite } from '../src/db.js';
import { laadGemeenten } from '../src/gemeente.js';
import { leesInstellingen } from '../src/instellingen.js';
import { maakApp } from '../src/web.js';

const inst = leesInstellingen({ ...process.env, PORT: process.env.PORT ?? '3111', BEHEER_TOKEN: process.env.BEHEER_TOKEN ?? 'lokaal', PLANNER: 'uit' });
const db = await pglite();
await migreer(db);
await laadGemeenten(db);
await db.query("update makelaar set aanvraag_email = 'proef@voorbeeld.example' where partner_tot is not null");
const app = await maakApp({ db, inst });
await app.listen({ host: '127.0.0.1', port: inst.poort });
console.log(`lokaal op http://127.0.0.1:${inst.poort} (beheersleutel: ${inst.beheerToken})`);
