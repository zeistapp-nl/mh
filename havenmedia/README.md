# Haven Media: redesign havenmedia.nl

Werk voor de herpositionering en het redesign van havenmedia.nl. **Niets hiervan staat live.**

## Mappen

| Map | Inhoud |
|---|---|
| `site/` | De nieuwe homepage, klaar om te plaatsen |
| `proeven/` | De vier typografische proefontwerpen uit fase 2 |
| `fonts/` | Lettertypen van de proefontwerpen met hun licenties (SIL OFL 1.1) |

## De nieuwe homepage plaatsen

De serverkant blijft ongewijzigd. `bestel.php`, `korting.php`, `bedankt.php`, `download.php` en `hm-data/` raak je niet aan.

1. **Maak een reservekopie**: hernoem op de server `index.html` naar `index-oud.html`.
2. **Zet deze bestanden erbij** (allemaal nieuw, ze overschrijven niets):
   - `fonts/bricolage-grotesque.woff2`
   - `fonts/source-sans-3.woff2`
   - `media/opening.mp4`
   - `media/opening.jpg`
   - `media/muziekwinkel-960.jpg`
   - `media/bakfietsadviseur-960.jpg`
   - `media/og-marketingvideo.jpg`
   - `meet.php`
3. **Plaats de nieuwe `index.html`**.
4. **Laat staan**: `fonts/bricolage.woff2` en `fonts/instrument-sans.woff2` (in gebruik door `bedankt.php`) en alle bestaande bestanden in `media/`.

Terugdraaien: zet `index-oud.html` terug als `index.html`.

## Wat de pagina van de server verwacht

Het bestelformulier verstuurt dezelfde velden met dezelfde namen en waarden als de vorige versie, naar hetzelfde adres (`bestel.php`). Dit is getest tegen een nagemaakte serverkant, niet tegen de echte.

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

`meet.php` telt anoniem: bezoek, video afgespeeld, klik op bestelknop, pakket gekozen, stap 2 bereikt, formulier verstuurd, aanvraag op maat en klik op WhatsApp. Geen cookies, geen IP-adres. De regels komen in `hm-meting/JJJJ-MM.csv` (puntkomma-gescheiden, te openen in Excel of Google Sheets). Die map wordt automatisch aangemaakt en met `.htaccess` afgesloten.

Aankopen tellen vraagt één regel in `bedankt.php`, op de plek waar de betaling is bevestigd. De uitleg staat bovenaan `meet.php`.

## Lokaal bekijken

De oorspronkelijke video's (`media/*.mp4`) staan niet in deze repository, wel op de server. Zonder die bestanden werkt alles behalve het afspelen van de vijf lokale video's.

```
cd site
php -S localhost:8000
```
