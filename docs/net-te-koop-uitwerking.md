# Net te koop — uitwerking, versie 5 (besloten)

Stand: 29 november 2026. Fase 2 is akkoord en het systeem is gebouwd; de stand daarvan staat in `net-te-koop-fase2.md`. Er is niets uitgelezen bij makelaars, niemand benaderd en niets in het CMS gewijzigd.

**Bouw een kleine webapp en zet die in een pagina in Bouwen & Wonen.** Een losse CMS-pagina via de bestaande straat kan het overzicht tonen, maar niet per woning meten, geen aanvraag met toestemming doorsturen en geen reactie volgen. Jouw keuzes leveren drie knelpunten op:

1. **De plek bepaalt het bereik.** Een pagina in een rubriek krijgt weinig bezoek: Diensten haalt 6 opens per dag voor alle dienstverleners samen. Zonder aanvoer reken ik op 0 tot 2 waardebepalingen per maand (aanname: 50 tot 200 weergaven, 0,3 tot 1 procent vraagt aan). Zet er daarom elke week een regel met link in Weekend in Zeist bij.
2. **Eén partner, dertien kantoren.** Elke aanvraag gaat naar Patist, een van de kleinere kantoren. Molenbeek en Van Pas doen samen ruwweg een derde van de Zeister verkopen; haken zij daarom af, dan is het overzicht dun. Zeg het vooraf. Een proefperiode waarin ook zij waardebepalingen krijgen komt er niet.
3. **De pagina wordt vooral een lijst met titels.** Niet-leden staan er met alleen een titel en link. Patist verkoopt volgens een vergelijkingssite ongeveer 17 woningen per jaar, dus de meeste weken staat er geen vermelding met foto. De vraagprijs staat daarom in de korte tekst onder de titel; die maakt de lijst voor buren de moeite waard. Dertien kantoren leveren naar schatting 9 tot 12 nieuwe woningen per week.

## 1. Bronnen

| Bron | Mag het? | Hoe uitlezen | Kosten |
|---|---|---|---|
| Eigen site van de makelaar | Ja, met schriftelijke toestemming | Eén lezer per soort site, dagelijks | € 0; onderhoud als de site wijzigt |
| Koppeling uit het systeem: Realworks (Kolibri werkt vergelijkbaar) | Ja: makelaar bestelt de koppeling, wij tekenen voorwaarden | Dagelijks, met status tot en met verkocht | Makelaar ± € 140 eenmalig, € 10 per maand |
| Funda, portalen, diensten die sites afstruinen | Nee | – | – |
| Verkoopprijs | Van de makelaar: ja, met vinkje. Kadaster: publiek tonen niet bevestigd en maanden te laat | Veld in de koppeling; Kadaster per adres | € 0; Kadaster € 0,45 per adres |

**De startgroep: dertien kantoren, vier lezers.** Patist, Giesberts en Nijland hebben hetzelfde sitesysteem. Acht kantoren zitten bij één bouwer: Visser & van Ingen, DIRK, Halbertsma van den Boom, Antoon Verkaik, Drieklomp, Parkland, DM van de Kuil en Style. Molenbeek en Van Pas hebben elk een eigen site. Voorstel: beginnen met de eigen sites, want dat kost de makelaar niets; Realworks erbij zodra een partner dat wil. "Verkocht" is alleen de status, tenzij de makelaar de prijs deelt. Wat is nagelezen: `net-te-koop-onderbouwing.md`.

## 2. Spelregels

- **Wie doet mee.** Elk kantoor dat in Zeist verkoopt, gratis, met een titel (adres en gebied) die naar de eigen site linkt, en een korte tekst met de vraagprijs.
- **Leden** krijgen een uitgebreide vermelding (foto, korte beschrijving, vraagprijs, logo, knop "Bezichtiging aanvragen") met het label "Partner", de waardebepalingen en een maandoverzicht.
- **Volgorde.** Altijd nieuwste eerst; betalen verandert de volgorde niet.
- **Eerlijke titel.** "Net te koop bij Zeister makelaars", met eronder "Aanbod van 13 van de ± 20 kantoren: [namen]. Bijgewerkt vandaag 06:00."
- **Gebieden.** Acht: Zeist-Centrum, -Noord, -West en -Oost, plus Den Dolder, Bosch en Duin, Huis ter Heide en Austerlitz. De woonplaats bepaalt de kern; binnen Zeist bepaalt de CBS-wijk.
- **Nieuw en verkocht.** Nieuw is 7 dagen; bestaand aanbod van een net aangesloten kantoor telt niet mee. Verkocht staat 7 dagen, zonder foto. Uit de bron verdwenen is dezelfde dag weg. Bron twee dagen stil: kantoor verborgen, melding naar jou.
- **Waardebepaling.** Zolang Patist de enige partner is, gaat elke aanvraag naar Patist, met naam in de toestemming. Vanaf twee partners kiest de inwoner en rouleert de volgorde.

## 3. Stappen

**Inwoner:** opent de pagina in Bouwen & Wonen of een link uit Weekend in Zeist, zonder login → ziet één lijst van de laatste 7 dagen, nieuw en verkocht, en filtert op gebied → tikt door naar de makelaar of, bij een partner, op "Bezichtiging aanvragen" → of tikt "Wat is mijn huis waard?": adres, naam, telefoon of e-mail, vinkje met de naam van de makelaar → krijgt na 5 dagen één vraag: "Heeft de makelaar contact opgenomen?"

**Makelaar:** krijgt van jou één link → vult kantoor en aanvraagadres in, geeft toestemming voor het uitlezen van zijn aanbod (een partner ook voor foto en tekst) → ziet zijn aanbod de volgende ochtend staan, daarna loopt het vanzelf mee → krijgt als partner bij een aanvraag een mail zonder persoonsgegevens → opent "Bekijk aanvraag" (meetpunt *bekeken*) → tikt "Ik heb contact opgenomen" (meetpunt *gereageerd*). Herinnering na 1 werkdag, Cockpit-melding na 2. Per maand krijgt elk kantoor weergaven en doorkliks; een partner ook aanvragen en reactietijd.

## 4. Opbouw, gegevens en kosten

Makelaar (eigen site of koppeling) → ophaalronde 06:00 (lezer per soort bron, adres naar gebied) → database → webapp → inwoner → aanvraag → mail via Brevo → makelaar. De pagina in Bouwen & Wonen toont de webapp, zoals de agenda in de GooiseMerenApp; dezelfde link werkt in een gewone browser.

Eén dienst op Railway (EU): TypeScript, Postgres, lichte pagina's. n8n doet alleen de regel in Weekend in Zeist, de Cockpit-melding en het maandrapport. Een tweede gemeente is een rij in `gemeente` plus gebieden en makelaars. De ZeistApp is verantwoordelijk voor de gegevens; aanvragen worden na 90 dagen gewist, alleen tellingen blijven.

**Gegevens:** `gemeente` · `gebied` en `postcode_gebied` · `makelaar` (aanvraagadres, partner tot) · `toestemming` (wie, wanneer, tekstversie, waarvoor, ingetrokken) · `bron` (soort, adres of sleutel, laatste geslaagde ronde) · `woning` (adres, gebied, vraagprijs, link, status, eerst gezien; foto en korte tekst alleen bij een partner; geen eigenaar) · `weergave` (woning, dag, aantallen; geen IP-adres) · `aanvraag` (soort, adres, naam, contact, toestemming, vervaldatum) · `aanvraag_ontvanger` (makelaar, verstuurd, bekeken, gereageerd, bevestigd).

**Kosten per maand:** Railway € 5 tot € 15 (schatting); Brevo, CBS en PDOK € 0; verkoopprijzen € 0.

## 5. Risico's

- **Te weinig bezoek.** Regel in Weekend in Zeist, nieuwsbrief en een link buiten de app; grens na 8 weken.
- **Niet-leden haken af** omdat de aanvragen naar Patist gaan. Vooraf melden; hun vermelding linkt naar hun eigen site en ze krijgen maandelijks hun doorkliks.
- **Bron wijzigt of valt weg.** Plotseling nul woningen telt als storing, niet als "alles verkocht"; Realworks is de stevigere route.
- **Foto's en privacy van de verkoper.** Alleen de partner krijgt een foto, met zijn vinkje, weg bij verkoop; verwijderen binnen 2 werkdagen.

## 6. Eerste versie

**Wel:** één overzicht met filter op acht gebieden; lezers voor vier soorten sites, in volgorde van toestemming; toestemmingsformulier; titelregel voor niet-leden en uitgebreide vermelding voor de partner; aanvragen met opvolging; meting en maandoverzicht in Sheets; GooiseMerenApp als tweede configuratie (proef).

**Niet:** Realworks-koppeling (komt zodra een kantoor erom vraagt), Kadaster-prijzen, raad de vraagprijs (een oordeel over de prijs terwijl de woning te koop staat), zoekfilters, kaart, huur, nieuwbouw, bedrijfspanden, melding per gebied, inlog voor makelaars.

## 7. Besloten op 29 november

1. **Startgroep:** de dertien kantoren. Jij regelt hun toestemming.
2. **Vermelding:** Patist als partner met foto en korte beschrijving; de andere kantoren een titel met link en een korte tekst met de vraagprijs. De prijs staat niet in de titel.
3. **Proef:** geen proefperiode voor Molenbeek en Van Pas.
4. **Aanvoer:** wekelijks een regel met link in Weekend in Zeist en een blok in de nieuwsbrief.
5. **Grens:** na 8 weken minstens 500 weergaven en 2 waardebepalingen per maand, anders plaats of opzet aanpassen.
6. **Adres:** op Railway, nu `koopwoningen-zeistapp-production.up.railway.app`.

**Nog open:** het aanvraagadres van Patist, de Brevo-sleutel en een testadres, en of de 4.216 weergaven van Weekend in Zeist per week, per maand of in totaal zijn.
