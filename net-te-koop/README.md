# Net te koop

Overzicht per gebied van woningen die deze week nieuw te koop kwamen en die verkocht zijn, met aanvragen voor bezichtiging en waardebepaling. Gebouwd voor de ZeistApp; een tweede gemeente is alleen configuratie.

De afspraken en keuzes staan in `../docs/net-te-koop-uitwerking.md`.

## Wat het doet

- **Overzicht** (`/`): nieuw te koop en verkocht in de laatste 7 dagen, met filter op gebied. Partners krijgen een vermelding met foto en korte beschrijving; andere kantoren een titel met link en een korte tekst met de vraagprijs.
- **Aanvragen**: "Wat is mijn huis waard?" en, bij woningen van een partner, "Bezichtiging aanvragen". De makelaar krijgt een mail zonder persoonsgegevens en ziet die pas na een tik op de knop. Zo meten we *bekeken* en *gereageerd*.
- **Opvolging**: herinnering na 1 werkdag, melding voor de beheerder na 2, één vraag aan de inwoner na 5 dagen, persoonsgegevens gewist na 90 dagen.
- **Toestemming**: elk kantoor geeft één keer digitaal toestemming via een eigen link (`/aansluiten/<code>`). Zonder geldige toestemming wordt er niets uitgelezen of getoond.
- **Ophaalronde**: elke dag vanaf 06:00. Regels: bestaand aanbod van een nieuw kantoor telt niet als nieuw; uit de bron verdwenen is dezelfde dag weg; plotseling nul woningen is een storing; twee dagen geen geslaagde ronde verbergt het kantoor en geeft een melding.
- **Meten**: weergaven en doorkliks per woning per dag, zonder cookies en zonder IP-adressen. Per kantoor per maand in `/beheer`, ook als CSV.

## Starten

```
npm install
npm test              # 28 tests, zonder internet
npx tsx scripts/lokaal.ts   # lokaal bekijken op http://127.0.0.1:3111, database in het geheugen
npm run build && npm start  # productie
```

`/voorbeeld` toont het overzicht met verzonnen woningen en kantoren.

De tests draaien standaard op een database in het geheugen. Met `TEST_PG_URL=postgres://...` draaien ze op een echte Postgres.

## Railway

Project `net-te-koop`, dienst `koopwoningen-zeistapp` met een Postgres ernaast. De dienst bouwt vanuit de map `net-te-koop/` van deze repo met `npm ci && npm run build`, start met `npm start` en wordt gecontroleerd op `/health`. Die instellingen staan op de dienst zelf, niet in een bestand in de repo.

## Instellingen (omgevingsvariabelen)

| Naam | Waarvoor |
|---|---|
| `DATABASE_URL` | Postgres. Zonder deze variabele draait de app op een database in het geheugen. |
| `BASIS_URL` | Het openbare adres, voor links in mails. |
| `BEHEER_TOKEN` | Sleutel om in te loggen op `/beheer`. |
| `TAKEN_TOKEN` | Sleutel voor `/api/weekregel` (de regel voor het weekendoverzicht). |
| `GEHEIM` | Voor het ondertekenen van de inlog. |
| `BREVO_API_KEY` | Voor het versturen van mail. Zonder sleutel blijven mails in de wachtrij staan. |
| `MAIL_AFZENDER` | Afzenderadres, als het afwijkt van de gemeente-instelling. |
| `MAIL_TESTADRES` | Staat dit aan, dan gaat élke mail naar dit adres. Gebruik dit tot de livegang. |
| `BEHEER_MAIL` | Adres voor meldingen aan de beheerder. |
| `VINDBAAR` | `ja` maakt de site vindbaar voor zoekmachines. Standaard niet. |
| `STANDAARD_GEMEENTE` | Gemeente als het webadres bij geen enkele gemeente hoort. Standaard `zeist`. |
| `LEZER_CONTACT` | Contactadres dat de lezer aan makelaarssites meldt. |

## Een kantoor aansluiten

1. Open `/beheer`, kies het kantoor en kopieer de link voor het toestemmingsformulier. Stuur die naar het kantoor.
2. Het kantoor vult het formulier in. Er komt een melding in `/beheer`.
3. Kies bij het kantoor de lezer en vul de instellingen in (zie hieronder). Zet de bron aan. Dat kan alleen als er toestemming is.
4. De eerste ronde legt het bestaande aanbod vast als basis. Vanaf de tweede ronde verschijnen nieuwe woningen.
5. Controleer met de knop "Steekproef" of het overzicht gelijk is aan de bron.

Een partner maak je door "Partner tot en met" in te vullen en een adres voor aanvragen op te geven.

## Lezers

Een lezer haalt het aanbod van één soort bron op en geeft per woning adres, postcode, plaats, vraagprijs, status en link terug (`src/lezers/soorten.ts`).

- `site`: leest de eigen site van het kantoor met CSS-selectors. Eén set instellingen per soort site, bijvoorbeeld voor alle sites van één bouwer:

```json
{
  "lijsten": ["https://www.voorbeeld.nl/aanbod/"],
  "item": "article.object",
  "link": "a.link",
  "adres": ".adres",
  "postcode": ".plaats",
  "plaats": ".plaats",
  "prijs": ".prijs",
  "status": ".status",
  "volgende": "a.volgende",
  "detail": { "tekst": ".omschrijving", "foto": "meta[property='og:image']" },
  "metDetail": false
}
```

  `metDetail` zet je alleen aan bij een partner die toestemming gaf voor foto en tekst.
- `voorbeeld`: geeft de woningen uit de instellingen terug. Voor tests.

De lezer meldt zich met naam en contactadres, doet één verzoek per seconde, volgt robots.txt en stopt bij 150 verzoeken per ronde. Een nieuwe soort bron (bijvoorbeeld de Realworks-koppeling) voeg je toe als extra lezer in `src/lezers/index.ts`.

**De selectors per makelaarssite zijn nog niet ingevuld.** Dat kan pas als het kantoor toestemming heeft gegeven en de site bekeken mag worden.

## Een tweede gemeente

Voeg een bestand toe in `gemeenten/` (zie `gooise-meren.json`): naam, huisstijl, teksten, afzender en de gebieden. Een gebied is een lijst woonplaatsen of CBS-wijkcodes; de woonplaats gaat voor. Zet het webadres van die gemeente in `hosts`. Bij de volgende start staat de gemeente in de database.

## Adres naar gebied

`src/gebied.ts` vraagt PDOK (gratis, zonder sleutel) om woonplaats en CBS-wijk en bewaart het antwoord. Toets met 50 adressen tegen het CBS-bestand "Buurt, wijk en gemeente voor postcode huisnummer":

```
npx tsx scripts/toets-adressen.ts <CBS-rijen van de gemeente> 50 2026 testdata/toets-adressen-zeist.json
```

Uitkomst van 29 november 2026: 50 van 50 goed (`testdata/toets-adressen-zeist.json`).
