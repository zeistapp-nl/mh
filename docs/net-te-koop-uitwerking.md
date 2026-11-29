# Net te koop — uitwerking fase 1

Stand: 29 november 2026. Wacht op akkoord; er is niets gebouwd, uitgelezen, verstuurd of gewijzigd.

**Bouw een kleine webapp; de vaste tegel in de ZeistApp is de ingang.** Een vaste pagina via de bestaande straat kan het overzicht tonen, maar niet per woning meten, geen aanvraag met toestemming naar de juiste makelaar sturen en geen reactie volgen. Drie dingen wringen:

1. **Dekking bepaalt de waarde.** Zeist telt ongeveer 20 kantoren en 13 tot 18 verkopen per week, over vijf wijken. Met vijf kantoren is dat per wijk ongeveer één nieuwe woning per week. Laat makelaars daarom gratis meedoen en vraag geld voor aanvragen.
2. **"Eén keer toestemming" klopt alleen via de eigen site van de makelaar.** Bij Realworks, het meest gebruikte systeem, bestelt hij de koppeling zelf, voor ongeveer € 10 per maand.
3. **Weinig aanvragen, hoge waarde.** Schatting: 3 tot 10 waardebepalingen per maand bij 1.000 weergaven (aanname: 0,3 tot 1 procent vraagt aan). Eén verkoopopdracht is een makelaar ruwweg € 7.000 waard (ruim 1 procent van € 660.000). Rapporteer daarom ook weergaven en doorkliks.

## 1. Bronnen

| Bron | Mag het? | Hoe uitlezen | Kosten |
|---|---|---|---|
| Eigen site van de makelaar (8 kantoren bij één bouwer) | Ja, met schriftelijke toestemming | Eén lezer per sitebouwer, dagelijks | € 0; onderhoud als de site wijzigt |
| Realworks Wonen API (9 tot 12 kantoren) | Ja: makelaar bestelt de koppeling, wij tekenen voorwaarden | Dagelijks, met status tot en met verkocht | Makelaar ± € 140 eenmalig, € 10 per maand |
| Kolibri SiteLink (2 kantoren) | Navragen: bedoeld voor de eigen site | Sleutel van de makelaar, dagelijks | Makelaar ± € 21,50 per maand |
| Funda, portalen, diensten die sites afstruinen | Nee | – | – |
| Verkoopprijs | Van de makelaar: ja, met vinkje. Kadaster: publiek tonen niet bevestigd en 2 tot 4 maanden te laat | Veld in de koppeling; Kadaster per adres | € 0; Kadaster € 0,45 per adres |

"Verkocht" is in versie 1 dus alleen de status, tenzij de makelaar de prijs deelt. De wijkindeling komt uit open data van CBS en PDOK (€ 0). Nagelezen bij de bron: werkwijze Realworks en Kolibri, Kadaster-tarief, CBS-cijfers en wijken. Niet nagelezen: prijs en voorwaarden van de Realworks-koppeling, de juridische punten en de makelaarssites. Details: `net-te-koop-onderbouwing.md`.

## 2. Spelregels

- **Wie doet mee.** Elk kantoor dat in Zeist verkoopt, gratis: adres, vraagprijs, één buitenfoto, link naar de eigen site. Partners (betalend) krijgen de knop "Bezichtiging aanvragen", de waardebepalingen, hun logo en een maandoverzicht.
- **Voorrang.** Altijd nieuwste eerst; betalen verandert de volgorde niet, anders is het een advertentielijst.
- **Eerlijke titel.** "Net te koop bij Zeister makelaars", met eronder "Aanbod van 6 van de ± 20 kantoren: [namen]. Bijgewerkt vandaag 06:00."
- **Nieuw en verkocht.** Nieuw is 7 dagen; bestaand aanbod van een net aangesloten kantoor telt niet mee. Verkocht staat 7 dagen, zonder foto. Uit de bron verdwenen is dezelfde dag weg. Bron twee dagen stil: kantoor verborgen, melding naar jou.
- **Waardebepaling.** De inwoner kiest één partner, de volgorde rouleert. Alleen die makelaar krijgt de aanvraag, met zijn naam in de toestemming.
- **Raad de vraagprijs.** Niet in versie 1: de uitkomst is een oordeel over de prijs terwijl de woning te koop staat. Later als proef, met akkoord van de makelaar per woning.

## 3. Stappen

**Inwoner:** opent de vaste tegel of een link, zonder login → ziet per wijk wat in 7 dagen nieuw te koop kwam en verkocht is → tikt door naar de makelaar of, bij partners, op "Bezichtiging aanvragen" → of tikt "Wat is mijn huis waard?": adres, naam, telefoon of e-mail, één makelaar, vinkje → krijgt na 5 dagen één vraag: "Heeft de makelaar contact opgenomen?"

**Makelaar:** krijgt van jou één link → vult kantoor en aanvraagadres in, zet vinkjes voor aanbod, foto en eventueel verkoopprijs, kiest de route (eigen site of koppeling) → ziet zijn aanbod de volgende ochtend staan, daarna loopt het vanzelf mee → krijgt bij een aanvraag een mail zonder persoonsgegevens → opent "Bekijk aanvraag" (meetpunt *bekeken*) → tikt "Ik heb contact opgenomen" (meetpunt *gereageerd*). Herinnering na 1 werkdag, Cockpit-melding na 2. Per maand krijgt hij weergaven, doorkliks, aanvragen en reactietijd.

## 4. Opbouw, gegevens en kosten

Makelaar (feed of eigen site) → ophaalronde 06:00 (lezer per soort bron, postcode naar wijk) → database → webapp → inwoner → aanvraag → mail via Brevo → makelaar.

Eén dienst op Railway (EU): TypeScript, Postgres, lichte pagina's, net als bij Vraag het Zeist; de aanvraagstroom is dezelfde, dus één keer bouwen. n8n doet alleen de regel in Weekend in Zeist, de Cockpit-melding en het maandrapport. Een tweede gemeente is een rij in `gemeente` plus wijktabel en makelaars.

**Gegevens:** `gemeente` · `wijk` en `postcode_wijk` · `makelaar` (aanvraagadres, partner tot) · `toestemming` (wie, wanneer, tekstversie, waarvoor, ingetrokken) · `bron` (soort, adres of sleutel, laatste geslaagde ronde) · `woning` (adres, wijk, vraagprijs, foto, link, status, eerst gezien; geen eigenaar) · `weergave` (woning, dag, aantallen; geen IP-adres) · `aanvraag` (soort, adres, naam, contact, toestemming, vervaldatum) · `aanvraag_ontvanger` (makelaar, verstuurd, bekeken, gereageerd, bevestigd).

**Kosten per maand:** Railway € 5 tot € 15 (schatting); Brevo, CBS en PDOK € 0; verkoopprijzen € 0. Naar keuze € 10 per partner als je de Realworks-koppeling vergoedt.

## 5. Risico's

- **Te weinig kantoren.** Gratis meedoen via de eigen site; per wijk tonen vanaf de helft van het aanbod, tot dan één lijst.
- **Te weinig aanvragen.** Verwachting vooraf uitspreken, ook weergaven en doorkliks rapporteren, grens na 8 weken.
- **Bron wijzigt, valt weg of stelt voorwaarden.** Twee routes per kantoor, de eigen site is de terugval; plotseling nul woningen is een storing, niet "alles verkocht".
- **Foto's en privacy van de verkoper.** Eén buitenfoto met vinkje van de makelaar, weg bij verkoop; verwijderen binnen 2 werkdagen.

## 6. Eerste versie

**Wel:** overzicht per wijk; lezers voor de sites van één bouwer en voor Realworks; toestemmingsformulier; aanvragen met opvolging; meting en maandoverzicht in Sheets; regel in Weekend in Zeist; GooiseMerenApp als tweede configuratie (proef).

**Niet:** Kadaster-prijzen, raad de vraagprijs, zoekfilters, kaart, huur, nieuwbouw, bedrijfspanden, melding per wijk, inlog voor makelaars.

## 7. Open vragen

1. **Wie eerst?** Welke makelaars zijn betalend lid, en met welke twee of drie begin je? Zonder hun toestemming kan ik niets uitlezen. Ik lever eerst het toestemmingsformulier; jij benadert ze.
2. **Regels en route.** Gratis meedoen voor niet-leden, waardebepaling naar één partner die de inwoner kiest, eerst de eigen sites en Realworks voor wie dat wil: akkoord? Vergoed je partners de € 10?
3. **Wijken.** De vijf van gemeente en CBS (Centrum, Noord, West, Oost, Den Dolder en omgeving), met buurt of kern als label? Dan is het CBS-bestand de toets voor de 50 adressen.
4. **Plaats en grens.** Vaste tegel op het startscherm, regel in Weekend in Zeist, adres nettekoop.zeistapp.nl? Grens na 8 weken: 1.000 weergaven en 3 waardebepalingen per maand? Zijn de 4.216 weergaven van Weekend in Zeist per week, per maand of in totaal?
5. **AVG en bouw.** Welke rechtspersoon is verantwoordelijk, 90 dagen bewaren akkoord, en bouw ik de aanvraagstroom samen met Vraag het Zeist?

**Nodig bij de start van fase 2:** Brevo-sleutel en testadres (via het beveiligde formulier), een ontwikkelaarsaccount bij Realworks, netwerktoegang tot de bronnen van de deelnemende makelaars.
