# Vraag het Zeist — uitwerking fase 1

Stand: 29 november 2026, avond. Fase 2 loopt. Er draait een niet-vindbare testversie op Railway (project `vraag-het-zeist-test`, Amsterdam) die echte antwoorden geeft; de stand staat in hoofdstuk 9. De code staat in de map `vraaghet/`, de testset van 30 vragen in `vraaghet/testset/vragen.json`. Er is niets live gezet in de ZeistApp en er is niemand gemaild.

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

## 9. Stand fase 2 (29-11, avond)

**Wat werkt in de testversie**

- Vraag stellen en antwoord met maximaal drie kaarten, op de losse pagina en in het venster voor een app-pagina (`/zeist` en `/zeist/venster`).
- Vier stappen: spoedwoorden in code, begrijpen (Haiku 5.5), zoeken in code, kiezen (Sonnet 5.5). Het model geeft alleen nummers van kandidaten terug; de antwoordtekst is vast en elke kaart komt uit de database. Een reden van het model blijft alleen staan als er geen prijs, tijd, adres of naam in staat die niet bij die kandidaat hoort.
- Ledenregel in code: wie in de app in de gevraagde categorie staat is even geschikt, dan lid eerst; leden rouleren per dag.
- Dagen ("zaterdag", "dit weekend") rekent de code uit, niet het model.
- Doorsturen: formulier met toestemming (extra vinkje bij zorg), alleen naar partners (de server kijkt dat zelf na), pagina voor het bedrijf met de contactgegevens en de knoppen "Ik neem contact op" / "Ik kan niet helpen", bericht aan de inwoner na 48 uur stilte, link waarmee de inwoner alles wist, opruimen na 90 dagen.
- Meting per maand (`/beheer/meting`): per aanbieder getoond, bovenaan, tikken op bellen/website/route, aanvragen, bekeken, reactie; plus de vragen zonder goed antwoord.

**Gegevens** (stand 30-11, na het volledig inlezen)

| Bron | In de testversie |
|---|---|
| Diensten, Zorgverleners, Beauty & Wellness | 846 vermeldingen uit 222 categoriepagina's |
| UitAgenda | 130 activiteiten, 25-11-2026 t/m 23-10-2027, met datum, tijd en locatie |
| Winkelen | 182 zichtbare pagina's volledig gelezen: 172 met adres, 177 met openingstijden, 43 met telefoon |
| Horeca & Verblijf | 77 pagina's: 74 met adres, 70 met openingstijden, 40 met telefoon |
| Bezorgen & Afhalen | 46 pagina's, alle met adres, telefoon en openingstijden |
| Sport & Bewegen | 54 pagina's: 42 met adres, 35 met telefoon |
| Sociale hulp, Scholen, Goede doelen, Welzijnsorganisaties | 52, 17, 19 en 15 organisaties, vrijwel alle met adres, telefoon en website |
| Vrije tijd, Kunst & Cultuur, Lokale webshops, Cursus & Opleiding, Kinderopvang, Business Connect | 23, 22, 17, 12, 9 en 6 pagina's |
| Gemeente, Fit & Vitaal, Duurzaam wonen, Fietsen & Wandelen, Bouwen & Wonen, Winkelgebieden | uitlegpagina's: 29, 14, 14, 10, 4 en 5 |

In totaal 776 gelezen pagina's uit 21 rubrieken. Alleen pagina's die nu in de app zichtbaar zijn, zijn gelezen. Veel winkelpagina's bevatten alleen adres en openingstijden; daar is dus geen telefoonnummer of omschrijving te tonen. Openingstijden worden letterlijk overgenomen en op de kaart getoond als "Openingstijden volgens de app".

Lezen gaat sinds 30-11 via een omgebouwde workflow (`1HASiES7w3cgO12J`): één verzoek tegelijk, twee seconden pauze, en de run stopt bij de eerste fout. Daarmee zijn 598 pagina's in negen rondes gelezen zonder één fout.

**Testset**

| Run | Goed | Verzonnen | Traagste | Mediaan |
|---|---|---|---|---|
| Eerste run, oorspronkelijke verwachtingen, Sonnet 5.5 | 28/30 | 0 | 5,4 s | 3,8 s |
| Zelfde, kiezen met Opus 5.5 | 28/30 | 0 | 6,2 s | 4,0 s |
| Zelfde, kiezen met Haiku 5.5 | 25/30 | 0 | 7,3 s | 3,2 s |
| Na uitbreiding gegevens, twee losse runs | 29/30 en 26/30 | 0 | 6,5 s | 3,7 s |
| Na vastzetten van dagen en ledenregel, drie runs achter elkaar | 30/30, 30/30, 30/30 | 0 | 8,0 s | 3,8 s |

- De twee missers in de eerste run: vraag 3 (de UitAgenda was nog niet ingelezen) en vraag 28 (mijn verwachting was fout: er staat wél een zwembad in de gegevens).
- Twee verwachtingen zijn daarna aangepast en dat staat bij de vraag zelf: 28 (zwembad tonen, geen tijd verzinnen) en 24 (echte voorstellingen uit de UitAgenda in plaats van agendapagina's).
- De 26/30 liet zien dat antwoorden per run verschilden: de volgorde lid/niet-lid hing af van een oordeel van het model en "dit weekend" van zijn datumrekenen. Beide zitten nu in code.
- Bij 7 van de 30 vragen wisselt nog welke niet-leden op plek 2 en 3 staan. Uitkomst, leden en gegevens blijven gelijk.
- Haiku als kiezer valt af: het zegt "weet ik niet" als een eis niet na te gaan is, in plaats van de zorgverleners te tonen. Opus scoort gelijk aan Sonnet en is duurder. Keuze blijft Haiku 5.5 + Sonnet 5.5.

**Tweede testset: 30 nieuwe vragen (29-11, nacht)**

De eerste set is gebruikt om bij te stellen; een score daarop zegt dus weinig over vragen die er niet in staan. Daarom een tweede set van 30 nieuwe vragen (`testset/vragen-nieuw.json`), met de verwachtingen in git vastgelegd vóór de eerste run.

| Run | Goed | Verzonnen | Traagste | Mediaan |
|---|---|---|---|---|
| Eerste run, niets bijgesteld | 29/30 | 0 | 6,7 s | 3,6 s |
| Na de eerste drie herstelpunten hieronder | 29/30 | 0 | 5,1 s | 3,5 s |
| Na aanscherpen van de afwijsregel, drie runs | 30/30, 30/30, 30/30 | 0 | 5,8 s | 3,4 s |
| Eerste set opnieuw na dezelfde wijzigingen, twee runs | 30/30, 30/30 | 0 | 5,9 s | 3,6 s |

De eerlijke maat is de eerste regel: 29 van 30 op vragen waar niet op was bijgesteld. De 30/30 daarna is gehaald nadat de set bekend was en telt dus niet meer als onafhankelijke meting.

Wat de nieuwe set liet zien, en wat eraan gedaan is:

- **Bedrijf bij naam gevraagd dat er niet in staat** (de ene fout in de eerste run): het systeem toonde andere garages zonder te zeggen dat het gevraagde bedrijf niet in de app staat. Nu zegt het antwoord dat eerst ("… staat niet in de ZeistApp") en toont daarna wat wel past. De verwachting bij die vraag is daarop aangepast; dat staat bij de vraag zelf. Keuze van Martijn (30-11): na die melding wel andere passende bedrijven tonen.
- **Hetzelfde bedrijf onder twee namen** (Profile Verkade, zelfde adres en telefoon) nam bij 3 van de 30 vragen twee van de drie kaarten in. Zulke regels worden nu samengevoegd tot één kaart.
- **Vraag of iets open is**: de kaart toonde de openingstijden, maar de tekst zei "dit weet ik niet" en de reden op de kaart ging over de werking van het systeem. De tekst verwijst nu naar de openingstijden op de kaart; zo'n reden komt niet meer op de kaart. Het systeem zegt zelf nog steeds niet of iets open of dicht is.
- **Wisselende uitkomst**: "Wanneer wordt het oud papier opgehaald?" ging in de eerste run goed en werd in de tweede run afgewezen als "niet over Zeist". De regel is aangescherpt: vragen over gemeentezaken horen bij zoeken, en bij twijfel wordt niet afgewezen.
- Met de hand nagekeken: de huisartsen bij "huisarts in Den Dolder" zitten echt in Den Dolder; bij "pizza bestellen" kwam alleen Villa Ducale, omdat de meeste horecapagina's nog niet gelezen zijn.

**Derde testset en bijstellen op de volledige gegevens (30-11)**

Na het inlezen van alle rubrieken zijn de gegevens wezenlijk anders: ruim 600 pagina's hebben nu tekst, adres en openingstijden in plaats van alleen een naam. De eerste twee sets waren toen al gebruikt om bij te stellen. Daarom een derde set van 20 nieuwe vragen over de nieuw ingelezen rubrieken (`testset/vragen-derde.json`), weer met de verwachtingen in git vóór de eerste run.

| Meting | Goed | Verzonnen | Traagste |
|---|---|---|---|
| Derde set, eerste run (de onafhankelijke meting op de volledige gegevens) | 19/20 | 0 | 7,9 s |
| Eerste en tweede set direct na het inlezen, niets bijgesteld | 29/30 en 29/30 | 0 | 6,6 s |
| Slotmeting na het bijstellen, alle drie de sets, twee runs (160 antwoorden) | eerste 29/30 en 29/30; tweede 30/30 en 30/30; derde 19/20 en 19/20 | 0 | 7,2 s |
| Controle-run daarna, alle drie de sets (80 antwoorden) | 30/30, 30/30, 19/20 | 0 | **11,0 s** (één antwoord boven de 10 s) |
| Laatste controle-run, na het herstel van de snelheid (80 antwoorden) | 29/30, 30/30, 20/20 | 0 | 6,2 s |

De vier missers in de slotmeting: twee keer de vraag over winkelcentrum Vollenhove (fout in de verwachting, zie hierna), één keer "Ik heb hulp nodig in huis" (toonde de pagina's over hulp thuis uit Sociale hulp; de verwachting was van vóór die rubriek en is aangepast) en één keer "Ik zoek een dierenarts" (toonde het dierentehuis). Die laatste is de enige echte zwakke plek die overblijft: het gebeurt niet elke keer. Sindsdien begint een antwoord waarin geen enkele kaart duidelijk past met "Ik weet niet zeker of dit past".

De ene afwijking in de derde set: bij "Welke winkels zitten er in winkelcentrum Vollenhove?" stond een partner-winkel uit dat winkelcentrum bij de kaarten en verscheen daardoor de doorstuurknop; de verwachting had daar geen partner voorzien. Het antwoord zelf klopte.

Wat de volledige gegevens lieten zien, en wat eraan gedaan is:

- **Voorselectie bij grote rubrieken.** Met 77 volledige horecapagina's viel bij "Indiaas eten" de enige Indiase zaak (een partner) soms buiten de voorselectie, omdat algemene woorden als "restaurant" en "eten" andere zaken omhoog duwden. Nu tellen woorden die bij veel regels in de gekozen rubriek passen niet mee, vindt een zoekwoord ook verwante vormen (indiaas, India, Indiase), is de voorselectie verruimd van 20 naar 40 en is een deel van de plekken voor wie het best bij de zoekwoorden past, ook buiten de gekozen rubriek.
- **Ledenregel hing af van toeval bij brede vragen.** Bij "sportschool" koos het model soms acht sportscholen waar toevallig geen partner tussen zat. Het model noemt nu ook de andere kandidaten die even goed passen; de code past daarna de ledenregel toe. Zes keer achter elkaar gaf dezelfde vraag daarna dezelfde drie partners.
- **Iets wat op het onderwerp lijkt.** Bij "dierenarts" kwam één keer het dierentehuis in beeld. Er is een regel bij gekomen dat een kandidaat van een ander soort niet past. De eerste formulering daarvan was te breed (bij "fysio met avondspreekuur" viel één keer alles weg) en is gecorrigeerd: een eis die niet na te gaan is, blijft geen reden om een kandidaat weg te laten.
- **Onveilige situaties.** "Ik word thuis geslagen" gaf het medische spoedblok met een verwijzing naar de huisarts. Er is nu een eigen route: het antwoord begint met "Ben je nu in gevaar? Bel 112." en toont daarna de hulppagina's uit de app (Huiselijk geweld, Crisisopvang). Zo'n vraag krijgt nooit een doorstuurknop.
- Kleiner: dezelfde naam met of zonder spaties telt als één bedrijf; bij een vraag over open of dicht verwijst de tekst altijd naar de openingstijden op de kaart; een adresregel wordt niet meer als omschrijving gebruikt.

Twee dingen kwamen pas in de controle-runs boven:

- **Snelheid.** Eén antwoord duurde 11,0 seconden, boven de grens van 10. De twee AI-stappen kostten samen 4,5 seconden; de rest ging op aan het klaarzetten van tekst: met ruim 600 volledige pagina's werd bij elke vraag de tekst van elke regel opnieuw bewerkt, en eens per vijf minuten wachtte een vraag op het verversen van de gegevens. De zoekvormen worden nu één keer bij het laden gemaakt, verversen gebeurt op de achtergrond en de gegevens worden bij het opstarten geladen. Buiten de AI-stappen kost een vraag nu 5 tot 50 ms.
- **Rouw als spoed.** "Mijn man is overleden, waar vind ik steun?" kreeg één keer het medische spoedblok. Spoed is nu afgebakend tot levensgevaar of acute nood bij iemand die nog leeft; daarna gaf dezelfde vraag vijf keer de pagina's over rouw.

**Wat nog wankel is**

- **Ledenvoorrang bij brede vragen in de grote rubrieken.** Bij "sportschool in Zeist" staat de ene keer een partner bovenaan en de andere keer niet (in de laatste controle-run niet). De oorzaak is tweeledig. In Diensten, Zorgverleners en Beauty & Wellness bepaalt de categorie van de app wie past, en dat is vast. In rubrieken met een eigen pagina per bedrijf (Sport & Bewegen, Horeca, Winkelen) oordeelt het model wie "even goed past", en dat oordeel wisselt. Daar komt bij dat vier partnerpagina's in de app geen categorie hebben: BOOSTClubs Zeist en Fitcentrale Zeist (Sport & Bewegen), Punjabi Rasoi en Restaurant Dubrovnik (Horeca). Andere sportscholen staan wel onder "Sportschool", "Cardio Fitness" of "Krachtsport". Vervolgstap: de categorieën van de app ook in deze rubrieken gebruiken zoals in Diensten (vaste regel in code), en die vier pagina's in het CMS een categorie geven.
- **"Dierenarts"** toont soms het dierentehuis in plaats van "dat weet ik niet".

Wat dit leert: de uitkomst van dezelfde vraag kan per keer verschillen, en elke bijstelling kan elders iets verschuiven. Een score op één run zegt daarom weinig; de sets worden bij elke wijziging opnieuw gedraaid, en een nieuwe wijziging van enige omvang vraagt weer een verse set.

**Wat misging**

- **CMS-inlog van de sessiedienst geweigerd (29-11 20:35 tot 22:40; hersteld).** De sessiedienst is buiten deze sessie opnieuw uitgerold en met een 2FA-code ingelogd; sindsdien geen weigeringen. Tijden hieronder zijn Nederlandse tijd.
  - De CMS-sessie verloopt elk kwartier; de sessiedienst op Railway (`cms-sessie`) logt dan opnieuw in met het wachtwoord. Dat ging de hele dag goed, voor het laatst om 20:20.
  - Om 20:35 verliep de sessie terwijl twee leesruns van Vraag het Zeist én de zondagse Linktracking tegelijk liepen. Elk verzoek startte een eigen inlogpoging; vanaf dat moment weigert het CMS de inlog van de sessiedienst. Daarna probeerde elk volgend verzoek het opnieuw: honderden pogingen in vijf minuten door de leesruns, daarna 6 per 5 minuten door Linktracking tot 22:00.
  - Niet de oorzaak: het wachtwoord (werkte om 20:20), 2FA (geen code gevraagd) en het account zelf (Martijn kan inloggen; het Platform gebruikt hetzelfde account en werkt).
  - Linktracking | Rubriek verwerken (`Bld2G21UyF6RFpEf`) is om 22:05 met akkoord van Martijn gepauzeerd. 107 pagina's staan in `linktracking_migratie` op status "fout" (91 keer inlog geweigerd, 16 keer 429); alle bij het lezen, er is niets in het CMS geschreven. Terugzetten in de wachtrij en weer aanzetten moet nog.
  - 27 minuten zonder één inlogpoging was niet genoeg: pogingen om 22:27 en 22:29 (uit een andere sessie) zijn ook geweigerd.
  - Lessen: nooit twee leesruns tegelijk, niet lezen terwijl Linktracking draait, pauze tussen verzoeken, en stoppen bij de eerste fout. De sessiedienst zelf start bij een verlopen sessie voor elk gelijktijdig verzoek een eigen inlogpoging en wacht niet na een weigering; dat is het eigenlijke lek.
  - Alle ruim 40 gepubliceerde n8n-workflows die het CMS gebruiken lopen via deze sessiedienst en mislukken zolang dit duurt. Martijn wil dat ze via de inlog van het BuurtApps Platform gaan lopen; dat is een apart project (zie projectregister, CMS-sessieservice).
- Door die fout staan er ongeveer 140 lege regels (sleutel `zeist|onbekend-…`) in de n8n-tabel `vhz_bron_paginas`. Ze gaan niet mee naar de testversie; opruimen kan later.
- De AI-sleutel stond in Railway onder een naam met streepjes; die kwam niet aan bij de dienst. Er staat nu een verwijzing `ANTHROPIC_API_KEY` naar die variabele. De waarde is niet uitgelezen.

**Nog niet af**

1. Mail: staat uit tot `BREVO_API_KEY`, `MAIL_AFZENDER` en `TEST_MAILADRES` in Railway staan. Daarna gaat elke mail alleen naar het testadres. Het criterium "aanvraag komt aan op testadres" is dus nog niet aangetoond.
2. Lezen van de rest: gedaan op 30-11 (zie Gegevens). Nog niet geregeld: verversen. De gegevens zijn een momentopname; er is nog geen vaste dagelijkse of wekelijkse leesronde.
3. Bronlink: de kaart toont de plek in de app als tekst. Een klikbare link naar de app-pagina kan pas als er per CMS-pagina een adres bestaat dat in de app opent.
4. Duurzaam wonen bevat categoriepagina's; die staan nu als één pagina in de gegevens, niet per bedrijf.
5. Formulier in het venster in de app (iPhone en Android): proefpagina 32324399 in de TemplateApp wijst naar de testversie; nog niet door Martijn getest.
6. Aanvraagadres per partner: staat er nu in, in een eigen tabel (`lid_adres`), ingelezen uit de ledenlijst (55 adressen). Alle 41 partners die in de gegevens gekoppeld zijn hebben een adres. Er wordt nog steeds alleen naar het testadres gemaild; het bedoelde adres staat in de testmail. **Koppeling ledenlijst en vermeldingen (30-11):** 14 van de 55 klanten uit de ledenlijst waren aan geen vermelding gekoppeld en werden dus nergens als partner getoond. Na akkoord van Martijn zijn er 12 gekoppeld: Az Kurk & Parket Specialist, Lin-Fa, CIR, Echte Bakker van der Woerd, Pandarve, 't Jagershuys, Een Een Negen, trainmetgrip, Wereldwinkel Zeist, Kaashandel BSM (staat in de app als Daalder Kaas), Peer Attention (Vrolijkmakers) en Nonvisiongames (de pagina heet Retro Kingdom en verwijst naar fantasy-kingdom.nl). De laatste twee zijn nagekeken op telefoon, e-mailadres en domein uit de ledenlijst. Nu staan 53 van de 55 leden als partner in de gegevens, alle 53 met aanvraagadres. Voor 2 leden staat er nergens in de app een pagina of vermelding, ook niet onder een andere naam (gezocht op naam, telefoon, e-mailadres en domein in alle gelezen rubrieken): Fit & Funclub en Pedicurepraktijk Marjolein. De koppelingen staan in een eigen tabel (`lid_koppeling`) en worden na elke import opnieuw toegepast; `/beheer/lidadressen` laat zien wie nog niet gekoppeld is en `/beheer/zoek` zoekt een vermelding op naam, telefoon, e-mailadres of website.
7. Tweede gemeente: Gooise Meren staat als tweede blok in de configuratie (`/gooisemeren`), zonder één regel code erbij. Er zijn nog geen gegevens ingelezen, dus elk antwoord is "dat weet ik niet"; kleuren en adres zijn voorlopig.
8. Export van de meting naar Sheets en het telefoonnummer van de huisartsenpost in de zorgtekst.
9. Twee leden hebben geen pagina of vermelding in de app: Fit & Funclub en Pedicurepraktijk Marjolein (voor de laatste bestaan de categoriepagina's Pedicure en Medische pedicure al). De partnerpagina van AZ Kurk & Parketspecialist bevat alleen adres en openingstijden. De pagina van Nonvisiongames heet in de app Retro Kingdom en verwijst naar fantasy-kingdom.nl.
10. Keuzes voor Martijn: (a) mag een uitlegpagina die de vraag rechtstreeks beantwoordt (zoals de pagina van een winkelcentrum) boven een partner staan; (b) één kaart per lid of één kaart per filiaal; (c) hoe vaak de gegevens ververst worden; (d) of bij een onveilige situatie naast 112 ook een vast landelijk nummer genoemd wordt.
