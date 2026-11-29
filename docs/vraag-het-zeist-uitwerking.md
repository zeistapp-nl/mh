# Vraag het Zeist — uitwerking fase 1

Stand: 29 november 2026. Wacht op akkoord; er is niets gebouwd, verstuurd of gewijzigd.

## 0. Wat nu wringt in het plan

1. **Bereik is het grootste risico, niet de techniek.** Diensten krijgt 6 opens per dag op ongeveer 200 app-starts. Een extra tegel tussen 29 rubrieken verandert dat niet vanzelf. Mijn schatting als gewone tegel: 150 tot 300 vragen en 15 tot 35 doorgestuurde aanvragen per maand, verdeeld over álle dienstverleners. Per ondernemer is dat meestal 0 tot 2. Nodig: het vraagveld bovenaan het startscherm én buiten de app (zeistapp.nl, nieuwsbrief, socials, QR). Dat kan juist omdat het een losse webapp is.
2. **Rapporteer drie niveaus**: getoond in een antwoord, klik op bellen/website/route, doorgestuurde aanvraag. Met alleen aanvragen staat in de meeste maandrapporten een nul.
3. **27 van 30 zegt niets over de handel.** Spreek vooraf een grens af, bijvoorbeeld na 8 weken minstens 150 vragen en 20 aanvragen per maand; anders plaatsing aanpassen of stoppen.

## 1. Stappen

**Inwoner**
1. Opent tegel of link: één vraagveld en vier voorbeeldvragen om aan te tikken.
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

## 4. Opbouw

- **Eén dienst op Railway (EU)**: TypeScript, Postgres, lichte pagina zonder framework. n8n doet alleen de nachtelijke CMS-uitlezing (bestaande Gateway, alleen lezen), Cockpit-meldingen en de export naar Sheets. n8n zit niet in het pad van vraag naar antwoord.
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
| Te weinig gebruik | Plaatsing en kanalen buiten de app, grens na 8 weken |
| Verouderde openingstijden | "Laatst gecontroleerd" tonen, bronlink, ontbrekend = niet tonen |
| Ondernemer zwijgt | Herinnering, Cockpit-melding, alleen leden met bevestigd aanvraagadres |
| Verzonnen gegevens | Alleen id's, kaarten uit database, tekstcontrole, testset bij elke wijziging |
| Voelt als reclame | Regel uit 2, zichtbaar label |
| Gezondheidsgegevens | Apart vinkje, geen persoonsgegevens in mail, bewaartermijn |
| CMS-opmaak wijzigt | App draait door op laatste goede gegevens |
| Webview gedraagt zich anders | Vroeg testen in de TemplateApp |

## 7. Eerste versie

**Wel**: vraagveld, antwoord met kaarten, gids en agenda als bron, ledenregel, aanvraagformulier, mails en opvolging, zorgregels, meting, Sheets met per ondernemer per maand en de lijst "geen goed antwoord", testset van 30.
**Niet**: doorpraten in een chat, inlog of portaal voor ondernemers, sms/WhatsApp, prijzen, reviews, acties en vacatures als bron, afrekenen per aanvraag, andere talen.

## 8. Open vragen

1. **Wie is lid?** In de n8n-tabel `puzzel_bedrijven` (425 rijen) is de kolom `lid` nergens gevuld. Welke lijst is leidend, en naar welk adres gaan aanvragen?
2. **Doorsturen alleen naar leden**, akkoord?
3. **Plaatsing**: kan het vraagveld bovenaan het startscherm? Welk adres: bijvoorbeeld vraag.zeistapp.nl?
4. **Grens** na 8 weken: 150 vragen en 20 aanvragen per maand?
5. **AVG**: welke rechtspersoon is verantwoordelijk, welk adres voor verzoeken, 90 dagen akkoord?
6. **Model**: Sonnet 5.5 met Haiku 5.5, of wil je Opus 5.5?
7. **Testomgeving**: mag ik in fase 2 een niet-vindbare testversie op Railway zetten en het CMS 's nachts volledig uitlezen (alleen lezen)?

**Nodig van jou bij de start van fase 2**: een Anthropic-sleutel en een Brevo-sleutel (via het beveiligde formulier, niet in de chat), een testadres voor aanvragen, en het telefoonnummer van de huisartsenpost dat je wilt tonen.
