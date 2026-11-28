# Haven Media: redesign havenmedia.nl

Werk voor de herpositionering en het redesign van havenmedia.nl. **De nieuwe homepage staat sinds 28 november 2026 live**, met de beveiliging hieronder.

> **Live sinds 28 november 2026, 18:09 uur:** de optimalisatie na de audit, commit `2eb7355`. Pagina (`site/`) en servercode (`server/`) in deze repository zijn gelijk aan wat op de server staat. Zie het hoofdstuk Optimalisatie onderaan voor wat er is vervangen en hoe je terugdraait.

## Mappen

| Map | Inhoud |
|---|---|
| `site/` | De homepage. Tot en met commit `1e3832d` gelijk aan live, daarna de voorgestelde versie |
| `server/` | De servercode: eerst zoals live op 28 november 2026, daarna het voorstel. Zonder sleutels |
| `proeven/` | De vier typografische proefontwerpen uit fase 2 |
| `fonts/` | Lettertypen van de proefontwerpen met hun licenties (SIL OFL 1.1) |

## Wat er op 28 november 2026 op de server is gedaan

| Bestand op de server | Wijziging |
|---|---|
| `index.html` | Vervangen door de nieuwe homepage, later dezelfde dag opnieuw met de typografie van proef 2. De vorige versie staat ernaast als `index-oud.html` en is van buitenaf niet te openen |
| `fonts/newsreader.woff2`, `fonts/hanken-grotesk.woff2` | Nieuw. De lettertypen van de site: Newsreader voor koppen en bedragen, Hanken Grotesk voor tekst en knoppen (typografie van proef 2) |
| `fonts/bricolage-grotesque.woff2`, `fonts/source-sans-3.woff2` | Staan nog op de server van de eerste plaatsing (proef 1), worden niet meer gebruikt en mogen weg |
| `media/opening.mp4`, `media/opening.jpg`, `media/muziekwinkel-960.jpg`, `media/bakfietsadviseur-960.jpg`, `media/og-marketingvideo.jpg`, `media/sinterfair-feed-720.jpg` | Nieuw. De deelafbeelding (`og-marketingvideo.jpg`) is opnieuw gemaakt in de letters van proef 2 |
| `meet.php`, `hm-rem.php` | Nieuw |
| `.htaccess` | Beveiligingsblok onderaan toegevoegd; de bestaande regels zijn ongewijzigd |
| `korting.php` | Drie regels toegevoegd: de rem |
| `bestel.php` | Zes regels toegevoegd: de rem. Het origineel staat buiten de webmap als `hm-meting/bestel-origineel-2026-11-28.php.txt` |
| `bedankt.php` | Alleen het stijlblok vervangen: dezelfde letters en vorm als de homepage (Newsreader, Hanken Grotesk, vlak kader, gele rechthoekige knop). De PHP-code is ongewijzigd. Het origineel staat buiten de webmap als `hm-meting/bedankt-origineel-2026-11-28.php.txt` |
| `sitemap.xml` | Datum bijgewerkt |
| `hm-meting/` (naast `hm-data/`, buiten de webmap) | Nieuw: telling per maand en de gegevens van de rem |

De voorbeeldvakken zijn in elke rij even hoog: een smal vak krijgt de hoogte van een liggend vak ernaast. Het vak van Sinterfair toont daarom het beeld in feedformaat; de video zelf blijft staand.

Niet aangeraakt: `download.php`, `webhook.php`, alles in `hm-data/`, de bestaande bestanden in `media/` en `fonts/` (`fonts/bricolage.woff2` en `fonts/instrument-sans.woff2` zijn in gebruik door `bedankt.php`).

### Terugdraaien

| Wat | Hoe |
|---|---|
| Homepage | Zet `index-oud.html` terug als `index.html` |
| Serverregels | Haal in `.htaccess` alles weg vanaf de regel `# ===== Beveiliging` |
| Rem op kortingscodes | Haal in `korting.php` de commentaarregel en de twee regels met `hm-rem` weg |
| Rem op bestellen | Haal in `bestel.php` het blok `Rem tegen misbruik` weg, of zet het origineel uit `hm-meting/` terug |
| Bedanktpagina | Zet `hm-meting/bedankt-origineel-2026-11-28.php.txt` terug als `bedankt.php` |

## Beveiliging

### In de pagina

| Maatregel | Wat het tegenhoudt |
|---|---|
| Inhoudsbeleid (CSP) in `index.html` | De pagina laadt alleen van de eigen site, plus plaatjes en video's van YouTube. Vreemde scripts, plaatjes, kaders en verzendingen worden geweigerd |
| Tekst van de server blijft tekst | Een serverantwoord met opmaak of script wordt letterlijk getoond, niet uitgevoerd |
| Veilig doorsturen | Na het bestellen alleen naar een `https`-adres of de eigen site |
| Programmabestanden als upload | Worden in de pagina geweigerd. Dit is een eerste zeef, geen vervanging van controle op de server |
| `meet.php` | Alleen meldingen van de eigen site, vaste lijst gebeurtenissen, geen tekens die een rekenblad als formule leest, opslag buiten de webmap |

### Op de server, gecontroleerd op de live site

| Maatregel | Uitkomst van de controle |
|---|---|
| Serverregels in `.htaccess` (zie `site/beveiliging-htaccess.txt`) | Niet te tonen in een kader op een andere site, PHP-versie verborgen, browsers gebruiken altijd de beveiligde verbinding (HSTS, 180 dagen). `index-oud.html`, `.user.ini` en reservekopieën geven 403 |
| Rem op kortingscodes in `korting.php` | Hooguit 15 pogingen per 10 minuten per verbinding. Live getest: van 17 gelijktijdige pogingen kwamen er 15 door, 2 kregen "Te veel pogingen" |
| Rem op bestellen in `bestel.php` | Hooguit 10 verzendingen per 10 minuten en 40 per dag per verbinding. Dicht drie gaten: kortingscodes raden via het bestelformulier, de schijf vullen met uploads, en bevestigingsmails laten sturen naar willekeurige adressen via "prijs op aanvraag" |
| Doorsturen naar de beveiligde verbinding | `http` gaat naar `https`, `www` naar het hoofdadres |
| Foutmeldingen | Opzettelijk foute invoer op `bedankt.php`, `download.php` en `korting.php` toont geen paden of code |
| Maplijsten | Uit |

De rem telt per verbinding en laat de bezoeker bij een eigen storing altijd door. Hij houdt geen IP-adres bij, alleen een onomkeerbare code ervan.

Het certificaat is in orde: de test van SSL Labs van 28 november 2026 geeft beide serveradressen een A. Een eerdere meting met ongeldige certificaten kwam door de route vanuit de testomgeving, niet door de site.

### De code op de server: beoordeeld op 28 november 2026

Gelezen: `bestel.php`, `bedankt.php`, `download.php`, `webhook.php`, `korting.php`, `hm-data/lib.php`, `hm-data/opruimen.php` en `hm-data/actie.php`. Niet gelezen: de bestanden met sleutels en kortingscodes.

| Punt | Bevinding |
|---|---|
| Uploads | In orde. Staan buiten de webmap, krijgen een eigen naam, alleen een vaste lijst extensies. Het type wordt op de extensie gecontroleerd, niet op de inhoud; dat is aanvaardbaar omdat de webserver de bestanden nooit uitvoert en ze alleen als download met code op te halen zijn |
| Bedrag | In orde. Wordt op de server berekend uit pakket, formaten, actie en kortingscode |
| Betaling | In orde. De status wordt bij Mollie zelf opgehaald; de melding die binnenkomt wordt niet vertrouwd |
| Downloadlinks | In orde. Willekeurige code van 32 tekens, vergelijking in vaste tijd, vervalt als de bestanden na de bewaartermijn zijn gewist |
| E-mail | In orde. Regeleinden worden verwijderd, het adres wordt gecontroleerd |
| Sleutels | In orde. Staan in `hm-data/`, buiten de webmap |
| Bestelnummers en paden | In orde. Een bestelnummer moet aan een vast patroon voldoen voordat er een bestand mee wordt geopend |
| Rem op bestellen | Ontbrak. Toegevoegd, zie hierboven |
| Actieprijs | Pagina en server zijn gelijk: 15 seconden voor € 99 tot en met 30 november 2026, daarna vanzelf € 149 |

Nog te doen, niet via de bestanden te controleren:

- **Opruimtaak.** `hm-data/opruimen.php` wist uploads na de bewaartermijn en onbetaalde bestellingen na twee dagen, maar alleen als de dagelijkse taak (cronjob) in DirectAdmin aanstaat. Controleer dat.
- **FTP-account.** Het account waarmee de plaatsing is gedaan gebruikt gewone FTP. Verwijder het zodra het werk klaar is.

Deze repository is openbaar. De servercode staat er daarom niet in.

## Wat de pagina van de server verwacht

Het bestelformulier verstuurt dezelfde velden met dezelfde namen en waarden als de vorige versie, naar hetzelfde adres (`bestel.php`). Op 28 november 2026 vergeleken met de echte `bestel.php`: alle veldnamen en waarden komen overeen. Na de wijzigingen van 28 november is geen betaalde testbestelling gedaan; dat is een besluit van de eigenaar. De laatste betaalde test is van 12 november, met de vorige homepage en vóór de rem in `bestel.php`. Wel gecontroleerd: `bestel.php` antwoordt op een leeg formulier zoals voorheen.

Instellingen staan bovenaan het script in `index.html`:

| Instelling | Betekenis |
|---|---|
| `ACTIE` | Tijdelijke actie. Moet gelijk zijn aan `hm-data/actie.php`. Verdwijnt vanzelf na de einddatum |
| `MEET_ENDPOINT` | Adres van de anonieme telling. Leeg laten om niet te meten |
| `HERKOMST_MEESTUREN` | Zet op `true` zodra `bestel.php` het veld `herkomst` (UTM-codes) verwerkt |

## Kop per advertentie

Zet `?v=` in de link van een advertentie en de opening sluit aan op die advertentie. De bijpassende voorbeelden komen vooraan te staan. Zonder `?v=` of met een onbekende waarde verandert er niets.

| Link | Kop |
|---|---|
| `/?v=actie` | Een actie die gezien moet worden? Wij maken er een video van. |
| `/?v=vacature` | Een vacature die opvalt? Wij maken er een video van. |
| `/?v=evenement` | Een evenement aan te kondigen? Wij maken er een video van. |
| `/?v=fotos` | Stuur je foto's op. Wij maken er een marketingvideo van. |
| `/?v=tijd` | Geen tijd om zelf video's te maken? Wij doen het voor je, vanaf € 149. |
| `/?v=draaidag` | Een marketingvideo zonder draaidag? Binnen 2 tot 3 werkdagen in huis. |

Combineer met de codes voor de meting, bijvoorbeeld `/?v=actie&utm_source=meta&utm_medium=paid&utm_campaign=actievideo&utm_content=giant`. De variant komt mee in de telling als detail bij `bezoek`. De teksten staan in `VARIANTEN`, direct na de opening in `index.html`.

## Meten

`meet.php` telt anoniem: bezoek, video afgespeeld, klik op bestelknop, pakket gekozen, stap 2 bereikt, formulier verstuurd, aanvraag op maat en klik op WhatsApp. Geen cookies, geen IP-adres. De regels komen in `hm-meting/JJJJ-MM.csv` (puntkomma-gescheiden, te openen in Excel of Google Sheets). Die map staat naast `hm-data/`, buiten de webmap, en is alleen via FTP of het bestandsbeheer van DirectAdmin te openen.

Aankopen staan niet in de telling: die lees je af in Mollie. Wil je ze er wel in, dan vraagt dat één regel in `bedankt.php`, op de plek waar de betaling is bevestigd. De uitleg staat bovenaan `meet.php`. Dat is niet gedaan.

## Lokaal bekijken

De oorspronkelijke video's (`media/*.mp4`) staan niet in deze repository, wel op de server. Zonder die bestanden werkt alles behalve het afspelen van de vijf lokale video's.

```
cd site
php -S localhost:8000
```

## Optimalisatie na de audit (live sinds 28 november 2026, 18:09 uur)

Geplaatst na akkoord van Martijn, commit `2eb7355`. Eerst getest in een proefomgeving op de server met Mollie in testmodus.

### Wat er op de server is vervangen

| Bestand | Wijziging | Reservekopie in `hm-meting/` (buiten de webmap) |
|---|---|---|
| `hm-data/lib.php` | Vervangen | `lib-voor-optimalisatie-2026-11-28.php.txt` |
| `bestel.php`, `bedankt.php`, `meet.php`, `webhook.php` | Vervangen | `<naam>-voor-optimalisatie-2026-11-28.php.txt` |
| `index.html` | Vervangen | `index-voor-optimalisatie-2026-11-28.html.txt` |
| `prijzen.php`, `aanleveren.php`, `opnieuw.php`, `hm-pagina.php`, `dashboard.php` | Nieuw | – |
| `media/showreel.*` en de WebP-afbeeldingen | Nieuw | – |

Niet aangeraakt: `config.php`, `wefact-config.php`, `kortingscodes.php`, `actie.php`, `korting.php`, `download.php`, `hm-rem.php`, `opruimen.php`, `.htaccess`.

### Terugdraaien

| Wat | Hoe |
|---|---|
| Alleen de pagina | Zet `hm-meting/index-voor-optimalisatie-2026-11-28.html.txt` terug als `public_html/index.html`. De oude pagina werkt ook met de nieuwe servercode |
| Pagina en server | Zet ook de vijf reservekopieën van de PHP-bestanden terug op hun plek. De nieuwe bestanden mogen blijven staan |

### Stand per onderdeel

| Onderdeel | Wat | Status |
|---|---|---|
| Lengte | Telefoon 9.400 px (was 14.491), desktop 6.907 px (was 10.892). Acht onderdelen | Live |
| Bestellen | Stap 1 kiezen, stap 2 gegevens en betalen. Verhaal en beeld daarna via een persoonlijke link (`aanleveren.php`) | Live |
| Prijzen | Eén bron: `prijzen.php`. Een actie verloopt vanzelf op pagina en betaling | Live |
| Herkomst | Advertentiecodes, kop en landingspagina gaan mee met de bestelling | Live |
| Meta | Pixel alleen met toestemming en alleen als er een Pixel-ID in de serverinstellingen staat. Aankoop ook vanaf de server | Live, maar slapend tot er een Pixel-ID is ingesteld. Alleen getest tegen een nabootsing |
| Advertentiepagina | `?v=` geeft een korte pagina met twee of drie passende voorbeelden | Live |
| Opening | Showreel van tien seconden met fragmenten van vier klanten. Akkoord van Martijn op 28 november 2026 | Live |
| Afbeeldingen | WebP op de eigen site, geen plaatjes meer van YouTube | Live |
| Dashboard | `dashboard.php`, achter een eigen sleutel | Live, maar uit tot er een sleutel is ingesteld |
| Bundels | Alleen uitgewerkt | Niet gebouwd |
| Klantbeoordelingen | Geen echte reactie met toestemming beschikbaar | Geblokkeerd |

Getest in een lokale nabootsing van de hosting (85 servercontroles en 103 paginacontroles, alle geslaagd) en daarna in een proefomgeving op de server met Mollie in testmodus, op een iPhone: bestellen, betalen, aanleveren met foto, mails, teruggaan en opnieuw bestellen. Niet getest: het echte adres van Meta (er is nog geen Pixel ingesteld).

De pagina werkt alleen samen met de nieuwe serverbestanden. Die staan in `server/`, zonder de bestanden met sleutels, kortingscodes en de lopende actie. Het plaatsingsplan, de beslissingen en de uitwerkingen zitten in het ontwikkelpakket.

Links voor advertenties:

```
/?v=actie&utm_source=meta&utm_medium=paid&utm_campaign=...&utm_term=...&utm_content=...&ad_id=...
/?pakket=kort&soort=actie        kiest alvast lengte en onderwerp
```
