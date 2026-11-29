# Vraag het Zeist — uitwerking fase 1

Stand: 29 november 2026. Fase 2 is gestart. Er draait een niet-vindbare testversie op Railway (project `vraag-het-zeist-test`, Amsterdam) met de bedrijventabel van 1.343 regels erin. De code staat in de map `vraaghet/`, de testset van 30 vragen in `vraaghet/testset/vragen.json`. De antwoordstappen zijn nog niet gebouwd; de testversie geeft een proefantwoord. Er is niets live gezet in de ZeistApp en er is niemand gemaild.

**Besluiten van Martijn (29-11)**: het vraagveld staat in een pagina in de app, niet achter een tegel; een plek bovenaan het startscherm kan niet; doorsturen alleen naar leden; ZeistApp is verantwoordelijk voor de gegevens; de ledenlijst komt uit het Excelbestand met lidmaatschappen (peildatum 29-11: 56 leden, inclusief 4 in behandeling); aanvragen gaan naar het e-mailadres uit dat bestand; akkoord voor één proefpagina in de TemplateApp; testversie op Railway en volledige CMS-uitlezing wachten nog.

## 0. Wat nu wringt in het plan

1. **Bereik is het grootste risico, niet de techniek.** Diensten krijgt 6 opens per dag op ongeveer 200 app-starts. Een extra pagina tussen 29 rubrieken verandert dat niet vanzelf. Mijn schatting als gewone pagina: 150 tot 300 vragen en 15 tot 35 doorgestuurde aanvragen per maand, verdeeld over álle dienstverleners. Per ondernemer is dat meestal 0 tot 2. Bovenaan het startscherm kan niet. Nodig is dus promotie in de app (pop-up, vastgezet bericht, banner in Deze week) én buiten de app (zeistapp.nl, nieuwsbrief, socials, QR).
2. **Rapporteer drie niveaus**: getoond in een antwoord, klik op bellen/website/route, doorgestuurde aanvraag. Met alleen aanvragen staat in de meeste maandrapporten een nul.
3. **27 van 30 zegt niets over de handel.** Spreek vooraf een grens af, bijvoorbeeld na 8 weken minstens 150 vragen en 20 aanvragen per maand; anders plaatsing aanpassen of stoppen.
4. **Leden dekken 16% van de dienstencategorieën** (gemeten 29-11). Van de 55 leden staan er 25 in Diensten, Zorgverleners of Beauty & Wellness. Diensten: 23 leden in 25 van de 97 categorieën. Zorgverleners: 2 leden in 2 van de 39. Beauty & Wellness: 1 lid in 3 van de 57. Geen lid bij onder meer CV Installateur, Loodgieter, Fysiotherapeut, Electricien, Schilder en Tandarts. Met doorsturen alleen naar leden leveren de twee voorbeeldvragen uit de opdracht dus geen aanvraag op. De lijst met gemiste aanvragen per branche is in het begin de belangrijkste opbrengst.

## 1. Stappen

**Inwoner**
1. Opent de pagina in de app (of de link daarbuiten): één vraagveld en vier voorbeeldvragen om aan te tikken.
2. Krijgt een kort antwoord met maximaal drie kaarten: naam, wat ze doen, adres, openingstijden, knoppen bellen/website/route, link naar de bron, label "ZeistApp-partner". Past er niets, dan staat dat er, met de dichtstbijzijnde rubriek als uitweg.
3. Tikt "Stuur mijn vraag naar deze bedrijven": kiest welke, vult naam en e-mail in (telefoon mag), kan de vraag aanpassen, vinkt toestemming aan.
4. Krijgt een bevestiging per mail. Na 2 werkdagen stilte: mail met de telefoonnummers en de knop "stuur door naar andere bedrijven". Na 3 dagen één tik: "Ben je geholpen? Ja/Nee".

**Ondernemer**
1. Krijgt de mail "Nieuwe aanvraag via de ZeistApp" met de vraag, zonder persoonsgegevens.
2. Tikt "Bekijk aanvraag": pagina met contactgegevens (meetpunt *bekeken*) en de knoppen "Ik neem contact op" / "Past niet bij ons" (meetpunt *gereageerd*).
3. Niet bekeken na 1 werkdag: herinnering. Na 2 werkdagen: melding in jouw Cockpit, zodat je kunt bellen.
4. Per maand: getoond, kliks, aanvragen, reactietijd.

Gereageerd = de ondernemer tikt een knop óf de inwoner bevestigt contact.

## 2. Regels

- **Leden.** Eerst bepaalt het systeem wie past op de eisen in de vraag. Wie niet past, staat er niet in, lid of niet. Daarna: sterk passend boven redelijk passend; bij gelijke geschiktheid lid eerst; leden onderling rouleren. Een beter passend niet-lid staat dus boven een lid. De volgorde wordt in code bepaald, niet door het model. Label plus één regel uitleg onder het antwoord; bij betaalde voorrang is die vermelding ook wettelijk verplicht.
- **Doorsturen alleen naar leden** (voorstel). Niet-leden krijgen wel contactknoppen. Dat verschil verkoop je, en niet-leden krijgen maandelijks te horen hoe vaak ze getoond zijn.
- **Zorg.** Geen advies, alleen aanbieders. Spoedwoorden (vaste lijst plus model): direct het blok 112 / huisarts / huisartsenpost, geen doorsturen. Zorgvraag doorsturen: waarschuwing, tekst aanpasbaar, apart vinkje.
- **Niet over Zeist of misbruik.** Vriendelijke afwijzing, nooit een antwoord uit algemene kennis.

## 3. Gegevensmodel

| Tabel | Inhoud |
|---|---|
| `gemeente` | naam, kernen, huisstijl, teksten, noodnummers, afzender, CMS-app-id |
| `aanbieder` | type (bedrijf/organisatie), naam, categorieën, wat ze doen, adres, contact, openingstijden, bron-link, lid tot, aanvraagadres, volledigheid, laatst gecontroleerd |
| `activiteit` | titel, begin/eind, locatie, omschrijving, doelgroep, bron-link |
| `vraag` | tijd, tekst (zonder contactgegevens), soort, categorie, zorg/spoed, uitkomst, getoonde aanbieders met positie, duur, kosten |
| `klik` | vraag, aanbieder, soort knop |
| `aanvraag` | naam, e-mail, telefoon, tekst, toestemming (tijd en versie), verwijdercode, vervaldatum |
| `aanvraag_ontvanger` | aanbieder, verstuurd, afgeleverd, bekeken, reactie, herinnerd, bevestigd door inwoner |

De gegevenslaag wordt 's nachts gevuld uit het CMS. Een model haalt de velden uit de paginatekst; code controleert dat elk telefoonnummer, adres en tijdstip letterlijk in de bron staat. Wat er niet staat, blijft leeg. Dunne pagina's komen op een lijst.

**Stand gegevenslaag 29-11**: 222 categoriepagina's van de ZeistApp gelezen (Diensten 99, Zorgverleners 65 waarvan 25 nog onzichtbare concepten, Beauty & Wellness 58), alleen lezen, zonder fouten. Daaruit zijn met code 846 vermeldingen gehaald (688 unieke namen); AI was daar niet voor nodig. De pagina's hebben drie formaten: nieuwe Wizard-pagina's met Plus- en Basisvermelding, oude pagina's met lijnen, en kaarten zonder kenmerken. De n8n-tabellen heten `vhz_bron_paginas` (pagina's zonder opmaak), `vhz_aanbieders` (één regel per vermelding) en `vhz_leden` (55 leden uit het Excelbestand). Leden zijn gekoppeld op telefoonnummer, e-mailadres en naam. De overige rubrieken komen uit de n8n-scan van 17 oktober, alleen met naam. Samen telt de tabel 1.343 regels. Van de 55 leden zijn er 41 met zekerheid gekoppeld, 5 waarschijnlijk en 9 nog niet, omdat hun naam in de gids afwijkt. Nog niet gelezen: de niet-commerciële rubrieken en de UitAgenda.

**Bijvangst**: het getal achter elke pagina in het CMS groeit en is zeer waarschijnlijk het aantal keer geopend. Tussen 17 oktober en 29 november: Diensten +163 over 97 pagina's (bijna 4 per dag), Beauty & Wellness +196 over 58 pagina's (ruim 4,5 per dag). Minstens 9 oud-leden staan nog uitgelicht op een categoriepagina.

## 4. Opbouw

- **Eén dienst op Railway (EU)**: TypeScript, Postgres, lichte pagina zonder framework. n8n doet alleen de nachtelijke CMS-uitlezing (bestaande Gateway, alleen lezen), Cockpit-meldingen en de export naar Sheets. n8n zit niet in het pad van vraag naar antwoord.
- **In de app**: één CMS-pagina. Voorkeur 1 is een ingesloten venster naar de schermen op Railway: geen CMS-beperkingen en verbeteringen vragen geen wijziging in het CMS. Voorkeur 2 is de code van het vraagveld in de pagina zelf, die met Railway praat. Een proefpagina bepaalt welke werkt. Dezelfde schermen staan ook op een eigen adres, voor gebruik buiten de app en voor de pagina van de ondernemer.
- **Antwoord in vier stappen**: (1) begrijpen: soort vraag, categorie uit een vaste lijst, eisen, datum, zorg/spoed; (2) zoeken in Postgres, hooguit 15 kandidaten; (3) kiezen: het model kan technisch alleen id's uit die 15 teruggeven, plus één zin reden; (4) code controleert dat elke naam en elk getal in die zin in de bron staat, anders een standaardzin. Kaarten komen uit de database, nooit uit modeltekst.
- **Tweede gemeente** = een rij in `gemeente` plus eigen CMS-app-id. GooiseMerenApp gaat in fase 2 mee als proef op de configuratie.
- **Misbruik**: limiet per apparaat, maximale vraaglengte, dagplafond op AI-kosten, onzichtbare botcontrole op het formulier.
- **AVG**: vragen zonder identiteit en zonder IP-adres. Aanvraaggegevens 90 dagen, daarna alleen tellingen. Verwijderlink in elke mail; omdat de ondernemer een pagina opent, vervalt daarmee ook zijn toegang.

## 5. Model en kosten

Keuze: **Claude Haiku 5.5** voor stap 1, **Claude Sonnet 5.5** voor stap 3. Reden: stap 3 is kiezen uit 15 korte records, snelheid weegt zwaar door de grens van tien seconden. Opus 5.5 is sterker, maar denkt altijd na en is naar verwachting trager. In fase 2 draai ik de testset op alle drie en wissel alleen als de cijfers dat vragen.

| Antwoordmodel | Per 1.000 vragen |
|---|---|
| Haiku 5.5 | ± $1 |
| **Sonnet 5.5** | **± $12** |
| Opus 5.5 | ± $28 |

Aanname: 1.200 + 4.000 tokens invoer en 150 + 400 tokens uitvoer per vraag. Eenmalig vullen van de gegevenslaag: ± $5. Vaste kosten Railway: naar schatting €5 tot €15 per maand. Bij 300 vragen per maand zijn AI-kosten dus geen factor.

## 6. Risico's

| Risico | Maatregel |
|---|---|
| Te weinig gebruik | Promotie in en buiten de app, grens na 8 weken |
| Verouderde openingstijden | "Laatst gecontroleerd" tonen, bronlink, ontbrekend = niet tonen |
| Ondernemer zwijgt | Herinnering, Cockpit-melding, alleen leden met bevestigd aanvraagadres |
| Verzonnen gegevens | Alleen id's, kaarten uit database, tekstcontrole, testset bij elke wijziging |
| Voelt als reclame | Regel uit 2, zichtbaar label |
| Gezondheidsgegevens | Apart vinkje, geen persoonsgegevens in mail, bewaartermijn |
| CMS-opmaak wijzigt | App draait door op laatste goede gegevens |
| CMS-pagina laat een vraagveld niet toe | Getest op 29-11 in de TemplateApp op iPhone en Android. Op beide draait code in de pagina en komt een aanroep aan op een server buiten de app (bevestigd in n8n). Invoerveld met knop: bevestigd op iPhone, op Android nog niet uitgevoerd. Een ingesloten venster dat script en formulier uitdrukkelijk toestaat, toont op beide; zonder die toevoeging blijft het op iPhone leeg. Het CMS bewaart alles ongewijzigd. Nog niet getest: een formulier binnen het venster. De herkomst van een aanroep verschilt per toestel (iPhone: geen, Android: een app-adres); de server kan daar dus niet op vertrouwen |

## 7. Eerste versie

**Wel**: vraagveld, antwoord met kaarten, gids en agenda als bron, ledenregel, aanvraagformulier, mails en opvolging, zorgregels, meting, Sheets met per ondernemer per maand en de lijst "geen goed antwoord", testset van 30.
**Niet**: doorpraten in een chat, inlog of portaal voor ondernemers, sms/WhatsApp, prijzen, reviews, acties en vacatures als bron, afrekenen per aanvraag, andere talen.

## 8. Open vragen

Nog open na de antwoorden van 29-11:

1. **Leden informeren**: het adres voor aanvragen komt uit de factuurexport. Leden krijgen vóór de start bericht dat daar aanvragen binnenkomen; die mail gaat pas uit na akkoord.
2. **Grens** na 8 weken: een getal (voorstel 150 vragen en 20 aanvragen per maand) of alleen een datum om de cijfers te bekijken.
3. **Model**: Sonnet 5.5 met Haiku 5.5 of Opus 5.5. Voorstel: kiezen op de testscore per model.
4. **Wachten**: geldt dat voor heel fase 2, of alleen voor de testversie op Railway en de CMS-uitlezing?
5. **Proefpagina in de TemplateApp**: akkoord gegeven op 29-11; uitkomst volgt.
6. **AVG**: aangenomen zijn info@zeistapp.nl voor verzoeken en 90 dagen bewaren.

**Nodig van jou bij de start van fase 2**: een Anthropic-sleutel en een Brevo-sleutel (via het beveiligde formulier, niet in de chat), een testadres voor aanvragen, en het telefoonnummer van de huisartsenpost dat je wilt tonen.
