import type { Gemeente } from './gemeente.js';
import type { Overzicht, OverzichtWoning } from './overzicht.js';

/** Verzonnen woningen en kantoren, alleen voor de voorbeeldpagina. Niets hiervan komt uit de database. */
export function voorbeeldOverzicht(g: Gemeente, nu: Date, gebied?: string | null): Overzicht {
  const uur = 60 * 60 * 1000;
  const geb = g.instellingen.gebieden;
  const naam = (sleutel: string) => geb.find((x) => x.sleutel === sleutel)?.naam ?? geb[0].naam;
  const s = geb.map((x) => x.sleutel);
  const kies = (n: number) => s[n % s.length];
  let id = 0;
  const w = (extra: Partial<OverzichtWoning> & { straat: string; gebiedSleutel: string }): OverzichtWoning => ({
    id: ++id,
    huisnummer: String(3 + id * 7),
    plaats: g.naam,
    gebiedNaam: naam(extra.gebiedSleutel),
    vraagprijs: 425000 + id * 37500,
    prijsToevoeging: 'k.k.',
    tekst: null,
    fotoId: null,
    status: 'beschikbaar',
    nieuwVanaf: new Date(nu.getTime() - id * 19 * uur),
    verkochtOp: null,
    verkoopprijs: null,
    makelaarId: 2,
    makelaarNaam: 'Kantoor Eikenlaan',
    logoUrl: null,
    partner: false,
    ...extra,
  });
  const alle: OverzichtWoning[] = [
    w({ straat: 'Voorbeeldlaan', gebiedSleutel: kies(0), makelaarId: 1, makelaarNaam: 'Voorbeeld Makelaars', partner: true, fotoId: 1, tekst: 'Lichte tussenwoning met vier slaapkamers, een diepe tuin op het zuiden en een nieuwe keuken. Op loopafstand van het centrum.' }),
    w({ straat: 'Kastanjeweg', gebiedSleutel: kies(1) }),
    w({ straat: 'Beukenhof', gebiedSleutel: kies(2), makelaarId: 3, makelaarNaam: 'Makelaardij De Brink', status: 'onder_bod' }),
    w({ straat: 'Dorpsstraat', gebiedSleutel: kies(4), vraagprijs: null }),
    w({ straat: 'Lindenplein', gebiedSleutel: kies(0), makelaarId: 3, makelaarNaam: 'Makelaardij De Brink' }),
    w({ straat: 'Berkenpad', gebiedSleutel: kies(3) }),
    w({ straat: 'Molenweg', gebiedSleutel: kies(1), status: 'verkocht_ov', nieuwVanaf: null, verkochtOp: new Date(nu.getTime() - 20 * uur) }),
    w({ straat: 'Schoolstraat', gebiedSleutel: kies(2), status: 'verkocht', nieuwVanaf: null, verkochtOp: new Date(nu.getTime() - 70 * uur), makelaarId: 1, makelaarNaam: 'Voorbeeld Makelaars', partner: true }),
  ];
  const gekozen = gebied && s.includes(gebied) ? gebied : null;
  const past = (x: OverzichtWoning) => !gekozen || x.gebiedSleutel === gekozen;
  const verkocht = (x: OverzichtWoning) => x.status === 'verkocht' || x.status === 'verkocht_ov';
  const zes = new Date(nu);
  zes.setUTCHours(5, 0, 0, 0);
  return {
    nieuw: alle.filter((x) => !verkocht(x) && past(x)),
    verkocht: alle.filter((x) => verkocht(x) && past(x)),
    kantoren: [
      { naam: 'Kantoor Eikenlaan', partner: false },
      { naam: 'Makelaardij De Brink', partner: false },
      { naam: 'Voorbeeld Makelaars', partner: true },
    ],
    bijgewerkt: zes <= nu ? zes : new Date(zes.getTime() - 24 * uur),
    gebieden: geb.map((x) => ({ sleutel: x.sleutel, naam: x.naam, aantal: alle.filter((y) => y.gebiedSleutel === x.sleutel).length })),
    partners: [{ id: 1, naam: 'Voorbeeld Makelaars' }],
    gekozenGebied: gekozen,
  };
}

/** Getekend plaatje van een huis, in plaats van een echte woningfoto. */
export const voorbeeldFoto = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" role="img" aria-label="Tekening van een huis">
<rect width="640" height="400" fill="#FCEFD3"/>
<rect y="300" width="640" height="100" fill="#DDE8C9"/>
<path d="M170 300V190L320 90l150 100v110z" fill="#fff" stroke="#D4471A" stroke-width="8" stroke-linejoin="round"/>
<path d="M150 200L320 80l170 120" fill="none" stroke="#D4471A" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="295" y="225" width="50" height="75" rx="4" fill="#F5A623"/>
<rect x="205" y="215" width="55" height="45" rx="4" fill="#FCEFD3" stroke="#D4471A" stroke-width="6"/>
<rect x="380" y="215" width="55" height="45" rx="4" fill="#FCEFD3" stroke="#D4471A" stroke-width="6"/>
<circle cx="540" cy="90" r="34" fill="#F5A623"/>
</svg>`;
