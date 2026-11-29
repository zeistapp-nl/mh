# Net te koop — onderbouwing bij fase 1

Stand: 29 november 2026. **Nagelezen bij de bron:** de werkwijze van Realworks en Kolibri, het Kadaster-tarief, de CBS-cijfers, PDOK en de wijkindeling van de gemeente. **Uit zoekresultaten, niet nagelezen:** de kantorenlijst, de prijzen van Realworks en Kolibri, de juridische punten en de overige verkoopprijsbronnen. Makelaarssites en Funda zijn niet geopend. Er zijn geen woninggegevens opgehaald en er is niemand benaderd.

## 1. Kantoren en startgroep

Schatting: ongeveer 20 actieve kantoren in de gemeente (18 tot 24), alle in Zeist of Den Dolder. Het systeem is afgeleid uit webadressen en bestandsnamen in zoekresultaten, niet uit de sites zelf. De verkoopcijfers komen van vergelijkingssites, gaan over twaalf maanden en spreken elkaar tegen; lees ze als orde van grootte. Die sites tellen samen 300 tot 340 verkopen in Zeist.

| Kantoor | Plaats | Verkopen in Zeist | Systeem | Sitebouwer | Start |
|---|---|---|---|---|---|
| Molenbeek Makelaars | Zeist | 56 tot 131 | onbekend | maatwerk | ja, eigen lezer |
| Van Pas Makelaars | Zeist | 55 tot 115 | Realworks (waarschijnlijk) | onbekend | ja, eigen lezer |
| Patist Makelaardij | Zeist | 17 | Realworks | Realworks Websites | ja, partner |
| Giesberts Makelaars | Zeist | 18 tot 23 | Realworks | Realworks Websites | ja, lezer van Patist |
| Nijland Makelaars | Zeist, Den Dolder | 12 tot 30 | Realworks | Realworks Websites | ja, lezer van Patist |
| Visser & van Ingen | Zeist | 14 tot 33 | Realworks | Goes & Roos | ja |
| DIRK Makelaars | Zeist | 13 tot 30 | Realworks (waarschijnlijk) | Goes & Roos | ja |
| Halbertsma van den Boom | Zeist | onbekend | Realworks (waarschijnlijk) | Goes & Roos | ja |
| Antoon Verkaik | Zeist | onbekend | onbekend | Goes & Roos | ja |
| Drieklomp | Zeist | onbekend | onbekend | Goes & Roos | ja |
| Parkland Makelaardij | Den Dolder | onbekend | onbekend | Goes & Roos | ja |
| DM van de Kuil | Den Dolder | onbekend | onbekend | Goes & Roos | ja |
| Style Makelaars | Zeist | onbekend | onbekend | Goes & Roos | ja |
| Van Ee Makelaars | Zeist | 13 | Kolibri (waarschijnlijk) | Kolibri of Goes & Roos | daarna |
| Burgersdijk Makelaars | Zeist, Den Dolder | onbekend | onbekend | maatwerk | daarna |
| WVO Makelaars | Zeist | onbekend | Realworks (waarschijnlijk) | onbekend | daarna |
| Woningadviseurs | Zeist | onbekend | Kolibri (waarschijnlijk) | Kolibri Websites | daarna |
| Nassau Makelaars | Zeist | onbekend | onbekend | onbekend | daarna |
| Ralph van Vulpen | Zeist | onbekend | Realworks (waarschijnlijk) | onbekend | daarna |
| Sträter Makelaardij | Soest | 21 | onbekend | onbekend | daarna |

**Startgroep (voorstel).** De dertien met "ja" doen samen naar schatting twee derde van de verkopen; Molenbeek en Van Pas alleen al ruwweg een derde. Vier lezers dekken ze: het sitesysteem van Realworks (Patist, Giesberts, Nijland), Goes & Roos (acht kantoren), Molenbeek en Van Pas. Dat de acht sites van Goes & Roos met één lezer te lezen zijn is een aanname uit hun webadressen. Molenbeek heeft ook vestigingen buiten Zeist; daar filter ik op gemeente. Parkland en DM van de Kuil vullen Den Dolder en Bosch en Duin; Van Ee is daarna de eerste voor Austerlitz.

**Ook genoemd, niet onderzocht.** DPS Real Estate (Bosch en Duin), Mark Renkema, Van Groningen, Carine Fabisch, Meijs, Jeannette van Veen en DVC. Van buiten de gemeente actief in Zeist: Brecheisen en De Keizer (beide Utrecht).

Telling systemen: Realworks 9 (4 zeker, 5 waarschijnlijk) plus 3 met een zwakke aanwijzing; Kolibri 2; onbekend 8. Vindplaatsen verkoopcijfers: [Krib](https://krib.nl/en/real-estate-agent/zeist), [JuisteMakelaar](https://juistemakelaar.nl/makelaars/utrecht/zeist/), [Makelaarsscan](https://makelaarsscan.nl/makelaars/zeist).

## 2. Toegang per systeem

- **Realworks Wonen API.** Wij registreren ons eenmalig als ontwikkelaar en krijgen een nummer. De makelaar bestelt in zijn eigen Realworks de Wonen API (Marketplace), vult ons nummer in en kiest wat hij vrijgeeft. Realworks stuurt ons een sleutel met voorwaarden; na ondertekening staat de koppeling aan. Kosten voor de makelaar volgens leveranciers: ± € 140 eenmalig en € 10 per maand. De koppeling levert alleen het actuele aanbod; wat verkocht is moeten we dus zelf bijhouden. Nagelezen op realworks.nl: deze werkwijze, en dat de koppeling ook aanvragen en statistieken naar het systeem van de makelaar kan sturen. Niet nagelezen: de voorwaarden en de officiële prijs; het ontwikkelaarsportaal gaf geen toegang. Vindplaatsen: [realworks.nl/api](https://www.realworks.nl/api), [uitleg API Manager](https://faq.realworks.nl/article/hoe-werkt-de-api-manager), [Huispedia over koppelen](https://huispedia.nl/help/artikel/471/hoe-koppel-ik-automatisch-mijn-aanbod-vanuit-realworks), [LeadFollow over kosten](https://lead-follow.nl/realworks-kolibri-koppelen).
- **Kolibri SiteLink.** De makelaar zet SiteLink aan en krijgt een sleutel; wij halen één keer per dag een bestand op en moeten foto's zelf opslaan. Verkochte woningen blijven 8 dagen in het bestand. Kosten voor de makelaar: ± € 21,50 per maand (prijslijst januari 2025). Nagelezen in de documentatie: hooguit 10 keer per dag ophalen, en het bestand is bedoeld voor "een externe website van de makelaar". Of een derde het mag gebruiken staat er niet. Vindplaatsen: [SiteLink-documentatie](https://development.kolibri24.com/sitelink/), [activeren](https://support.kolibri.software/portal/nl/kb/articles/activeren-van-sitelink).
- **Eigen site.** Acht kantoren zitten bij één bouwer, dus één lezer dekt ze alle acht. Vraag Goes & Roos of er een bestand per kantoor bestaat; dat is steviger dan de pagina's lezen. Vindplaats: [goesenroos.nl](https://www.goesenroos.nl/).
- **Tussenpartijen.** Geen betaalbare dienst gevonden die actueel aanbod per gemeente levert en publiek tonen toestaat. Huisly verzamelt aanbod door sites af te struinen; dat past niet bij "met toestemming".

## 3. Juridisch

- **Funda.** De gebruiksvoorwaarden verbieden scrapen, kopiëren en verspreiden zonder schriftelijke toestemming van Funda. Toestemming van de makelaar verandert dat niet. Vindplaats: [gebruiksvoorwaarden Funda](https://www.funda.nl/voorwaarden-en-beleid/gebruiksvoorwaarden/).
- **Rechtspraak.** Oude uitspraken (Zoekallehuizen 2006, Jaap.nl 2007) lieten adres, vraagprijs, één kleine foto en een link toe. Het Hof Amsterdam was op 20 oktober 2026 (HowardsHome) strenger voor commercieel overnemen. Bouw dus op toestemming, niet op die oude ruimte. Vindplaats: [uitspraak](https://uitspraken.rechtspraak.nl/details?id=ECLI%3ANL%3AGHAMS%3A2026%3A2977).
- **Foto's.** Het auteursrecht ligt bij de fotograaf; de makelaar heeft een licentie voor de verkoop van die woning en mag die meestal niet zomaar doorgeven. Alleen de partner krijgt een foto en een korte beschrijving; hij verklaart in de toestemming dat hij die mag laten tonen, en wij halen ze binnen 2 werkdagen weg op verzoek. Niet-leden staan er met alleen een titel en link, dus daar speelt dit niet.
- **Brancheregels.** Geen verbod gevonden voor NVM-leden om eigen aanbod aan derden te leveren. Verkoopprijzen gaan het uitwisselingssysteem van de NVM in; die data is alleen voor leden.
- **AVG, aanbod.** Adres met prijs behandelen als persoonsgegeven (naar analogie van de WOZ-waarde). Funda toont verkochte woningen tot een jaar; wij 7 dagen, zonder foto, zonder naam.
- **AVG, aanvragen.** Toestemming moet de ontvangende makelaar bij naam noemen, met een vakje dat niet vooraf is aangevinkt. Sinds 1 juli 2026 mag commercieel bellen alleen met toestemming vooraf; de aanvraag dekt het contact over deze waardebepaling, niet latere reclame. 90 dagen bewaren is een keuze, geen wettelijke termijn.
- **Raad de vraagprijs.** Zonder prijzen gelden geen kansspelregels. Bezwaren van verkopers of makelaars zijn niet gevonden, maar ook nauwelijks gezocht.

## 4. Verkoopprijzen

| Bron | Prijs | Publiek tonen per adres | Vertraging |
|---|---|---|---|
| Kadaster Koopsom API | € 0,45 per adres, abonnement € 40,20 per jaar | niet bevestigd; navragen | 2 tot 4 maanden na "verkocht" |
| Kadaster Woningtransacties (bestand) | € 1,81 per transactie, minimaal € 80 | niet bevestigd | periodiek |
| Altum AI | ± € 0,79 per opvraging | niet gevonden | als Kadaster |
| brainbay (NVM) | op aanvraag | nee, alleen voor NVM-leden | geen |
| WOZ-waardeloket | gratis | massaal opvragen verboden | geen verkoopprijs |
| CBS | gratis | alleen gemiddelde per gemeente | per jaar |

Nagelezen bij het Kadaster: € 0,45 per adres; de prijs is bekend zodra de akte is ingeschreven en het overzicht wordt maandelijks bijgewerkt. De 2 tot 4 maanden zijn mijn inschatting.

Vindplaatsen: [tarieven Kadaster](https://www.kadaster.nl/zakelijk/over-ons/financieel/tarieven), [Woningtransacties](https://www.kadaster.nl/zakelijk/producten/vastgoed/woningtransacties), [Altum AI](https://docs.altum.ai/platform/kadaster-transactie-api-abonnement), [voorwaarden brainbay](https://brainbay.nl/wp-content/uploads/Voorwaarden-Datalevering.pdf).

## 5. Markt en gebieden

Zeist heeft 30.196 woningen, waarvan 53 procent koop (CBS, 2024, nagelezen), en een gemiddelde verkoopprijs van € 663.706 in 2025 (CBS, nagelezen). NVM meldde 166 verkopen in het eerste kwartaal van 2025 (lokale berichtgeving, niet nagelezen). Een officieel jaartotaal is niet gevonden.

De gemeente en het CBS gebruiken vijf wijken; jij wilt de kernen apart. Dat geeft acht gebieden. De laatste kolom is mijn schatting bij volledige dekking, met de aanname dat per jaar 5 procent van de koopwoningen te koop komt.

| Gebied | Woningen | Koopwoningen | Nieuw te koop per week |
|---|---|---|---|
| Zeist-Centrum | 7.823 | ± 4.600 | ± 4,4 |
| Zeist-Noord | 7.635 | ± 3.200 | ± 3,1 |
| Zeist-West | 6.149 | ± 3.200 | ± 3,1 |
| Zeist-Oost (zonder Austerlitz) | 3.642 | ± 1.800 | ± 1,7 |
| Den Dolder | ± 1.890 | ± 1.200 | ± 1,2 |
| Huis ter Heide (met Sterrenberg en Beukbergen) | ± 1.520 | ± 650 | ± 0,6 |
| Austerlitz | 802 | ± 630 | ± 0,6 |
| Bosch en Duin | 741 | ± 600 | ± 0,6 |

Samen ongeveer 15 per week, dus 13 tot 18. Met de startgroep van dertien kantoren is dat naar schatting 9 tot 12 per week. Welke buurt bij welke kern hoort is hier mijn afleiding uit de buurtnamen; in de bouw bepaalt de woonplaats uit de basisregistratie het gebied, en binnen de woonplaats Zeist de CBS-wijk.

Getest bij PDOK: adressen in Austerlitz, Den Dolder, Bosch en Duin en Huis ter Heide komen terug met de juiste woonplaats; een adres aan Het Rond geeft wijk Zeist Centrum. Voor de toets van 50 adressen gebruik ik het CBS-bestand "Buurt, wijk en gemeente voor postcode huisnummer" plus de woonplaats. Vindplaats: [CBS-bestand 2026](https://www.cbs.nl/nl-nl/maatwerk/2026/38/buurt-wijk-en-gemeente-2026-voor-postcode-huisnummer).

## 6. Te bevestigen

1. **Realworks:** voorwaarden voor afnemers (publiek tonen, foto's), prijs, limieten.
2. **Kolibri:** mag een derde SiteLink gebruiken?
3. **Goes & Roos:** bestaat er een bestand per kantoor?
4. **Makelaars:** fotolicentie en eventuele afspraken met hun branchevereniging.
5. **Jurist:** rolverdeling onder de AVG, toestemmingstekst, hoe lang "verkocht" zichtbaar blijft.
6. **Kadaster:** voorwaarden voor het tonen van koopsommen per adres (voor een latere versie).
