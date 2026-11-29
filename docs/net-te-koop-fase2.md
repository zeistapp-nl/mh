# Net te koop — stand fase 2

Stand: 29 november 2026.

**Het systeem is gebouwd en draait als testversie op Railway**: https://koopwoningen-zeistapp-production.up.railway.app. De testversie is niet vindbaar voor zoekmachines, staat niet in de app en bevat geen aanbod van makelaars. Er is niets uitgelezen bij makelaars, niemand benaderd en niets in het CMS of in n8n gewijzigd. Een voorbeeld met verzonnen woningen staat op `/voorbeeld`.

Het adres dat je noemde (`koopwoningen.zeistapp.railway`) bestaat in die vorm niet; Railway geeft adressen die eindigen op `.up.railway.app`. Dit is de dichtstbijzijnde vorm.

## De drie controles uit de opdracht

| Controle | Uitkomst |
|---|---|
| 1. Overzicht gelijk aan de sites van de aangesloten makelaars | **Nog niet uit te voeren.** Geen kantoor heeft toestemming gegeven, dus er is niets uitgelezen. De regels zelf (geen woning ontbreekt, verkocht of ingetrokken staat niet als nieuw) zijn getest met nagemaakt aanbod. In het beheer staat per kantoor de knop "Steekproef", die het overzicht naast de bron legt zodra een kantoor is aangesloten. |
| 2. 48 van 50 testadressen in het juiste gebied | **Gehaald: 50 van 50.** Referentie: het CBS-bestand met wijk per postcode en huisnummer (peildatum 1 augustus 2026), en de postcode voor de kern. Alle acht gebieden zitten in de steekproef. De helft van de adressen ging erin als postcode en huisnummer, de andere helft als straat, huisnummer en plaats. |
| 3. Aanvraag voor een waardebepaling komt aan op een testadres | **Nog niet uit te voeren.** De keten tot en met de klaargezette mail is getest. Het echte versturen wacht op de Brevo-sleutel en een testadres. |

## Wat er staat

- **Overzicht** met filter op acht gebieden: nieuw te koop en verkocht, laatste 7 dagen. Partner met foto, korte beschrijving, vraagprijs en de knop "Bezichtiging aanvragen"; andere kantoren met een titel die naar hun site linkt en een korte tekst met de vraagprijs.
- **Aanvragen** voor waardebepaling en bezichtiging, met een vakje dat de makelaar bij naam noemt. De makelaar krijgt een mail zonder persoonsgegevens en ziet die pas na een tik; dat meet *bekeken* en *gereageerd*.
- **Opvolging**: herinnering na 1 werkdag, melding na 2, vraag aan de inwoner na 5 dagen, wissen na 90 dagen. De inwoner kan zijn aanvraag zelf intrekken.
- **Toestemming van kantoren**: per kantoor een eigen link naar een digitaal formulier. Zonder geldige toestemming wordt er niets uitgelezen of getoond; intrekken haalt het aanbod direct weg.
- **Ophaalronde** elke dag vanaf 06:00, met de regels uit de uitwerking.
- **Beheer** (`/beheer`): kantoren, toestemmingen, bronnen, meldingen, laatste rondes en aanvragen (zonder persoonsgegevens), en per kantoor per maand: weergaven, doorkliks, aanvragen, bekeken, gereageerd, reactietijd en het antwoord van de inwoner. Ook als CSV.
- **Tweede gemeente**: Gooise Meren staat erin als configuratie, met eigen gebieden.
- **Tests**: 28, groen op een database in het geheugen en op een echte Postgres 16.

## Wat afwijkt van de uitwerking

- **Lezers per makelaarssite ontbreken nog.** Er is één algemene lezer die met instellingen per soort site werkt, getest op nagemaakte pagina's. De instellingen per kantoor kan ik pas maken als het kantoor toestemming gaf en ik de site mag bekijken.
- **Maandcijfers staan in het beheer en als CSV**, niet in Sheets.
- **De regel voor Weekend in Zeist is niet aangesloten.** De gegevens ervoor zijn op te halen (`/api/weekregel`), maar aansluiten wijzigt de bestaande straat en het CMS.
- **Meldingen** staan in het beheer en kunnen per mail; ze gaan nog niet naar de Cockpit.
- **De privacytekst en de toestemmingstekst zijn door mij geschreven** en niet door een jurist nagelezen.

## Wat ik van je nodig heb

1. **Mail.** Zet in Railway, bij de dienst `koopwoningen-zeistapp`, de variabelen `BREVO_API_KEY`, `MAIL_TESTADRES` (jouw testadres) en `BEHEER_MAIL`. Zolang `MAIL_TESTADRES` is ingevuld, gaat elke mail alleen naar dat adres. Daarna doe ik controle 3 met de knop "Testaanvraag sturen".
2. **Patist.** Het adres waarop Patist aanvragen wil ontvangen. Tot dat is ingevuld, staat de knop "Wat is mijn huis waard?" uit.
3. **Toestemming van de kantoren.** In het beheer staat per kantoor de link voor het formulier. Na elke toestemming stel ik de lezer in en doe ik controle 1 voor dat kantoor.
4. **Teksten nalezen:** `/privacy`, `/uitleg` en het toestemmingsformulier.
5. **Akkoord voor de plaatsing:** de pagina in Bouwen & Wonen, de regel in Weekend in Zeist en het blok in de nieuwsbrief. Dat zijn wijzigingen in het live CMS en in de bestaande straat.

De beheersleutel staat in Railway als `BEHEER_TOKEN`.

## Kosten

Een nieuwe dienst met een Postgres-database op Railway. Schatting: € 5 tot € 15 per maand. Brevo, CBS en PDOK kosten niets.
