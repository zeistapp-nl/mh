# Servercode havenmedia.nl

| Map | Op de server | Inhoud |
|---|---|---|
| `public_html/` | de webmap | De PHP-bestanden die de pagina aanroept |
| `hm-data/` | naast de webmap, van buitenaf niet bereikbaar | `lib.php` (alle logica) en `opruimen.php` (dagelijkse taak) |

**Niet in deze repository en dat blijft zo:** `hm-data/config.php`, `wefact-config.php`, `kortingscodes.php` en `actie.php`. Daarin staan de sleutels van Mollie en WeFact, de kortingscodes en de lopende actie. Ze staan alleen op de server.

De eerste versie in deze map is de code zoals die op 28 november 2026 live stond. De versies daarna zijn het voorstel na de audit en staan pas live na akkoord. Welke versie live staat, staat in `../README.md`.
