import type { AanvraagVoorMakelaar } from '../aanvraag.js';
import type { Gemeente } from '../gemeente.js';
import type { Overzicht, OverzichtWoning, Partner } from '../overzicht.js';
import { toestemmingInwoner, toestemmingKantoor } from '../teksten.js';
import { dagNaam, euro, wanneer } from '../tijd.js';
import { html, ruw, type Veilig } from './html.js';
import { pagina } from './opmaak.js';

export interface Kader {
  vindbaar: boolean;
  /** Voorbeeldpagina met verzonnen woningen: links en knoppen doen niets. */
  voorbeeld?: boolean;
  /**
   * De pagina staat in een kader (iframe) in de app. Dan is er geen vastgeplakte knop en openen
   * alle links behalve het gebiedsfilter buiten het kader.
   */
  ingebed?: boolean;
}

const adres = (w: { straat: string; huisnummer: string | null }) => [w.straat, w.huisnummer].filter(Boolean).join(' ');
const plek = (w: OverzichtWoning) => w.gebiedNaam ?? w.plaats ?? '';
const prijs = (w: OverzichtWoning) => (w.vraagprijs ? `${euro(w.vraagprijs)}${w.prijsToevoeging ? ` ${w.prijsToevoeging}` : ''}` : null);

function opsomming(namen: string[]): string {
  if (namen.length <= 1) return namen.join('');
  return `${namen.slice(0, -1).join(', ')} en ${namen[namen.length - 1]}`;
}

const buiten = (k?: Kader) => (k?.ingebed ? ruw(' target="_blank"') : '');

function voet(g: Gemeente, k?: Kader): Veilig {
  return html`<nav class="voet" aria-label="Meer informatie">
<a href="/uitleg"${buiten(k)}>Hoe werkt dit overzicht?</a>
<a href="/privacy"${buiten(k)}>Privacy</a>
<a href="mailto:${g.instellingen.privacyContact}?subject=Meedoen%20met%20${encodeURIComponent(g.instellingen.titel)}">Makelaar? Doe mee</a>
</nav>`;
}

/** De korte tekst onder de titel bij een kantoor dat geen partner is. */
export function bijtekst(w: OverzichtWoning, nu: Date): string {
  const p = prijs(w);
  const sinds = w.nieuwVanaf ? ` Sinds ${dagNaam(w.nieuwVanaf, nu)}.` : '';
  if (w.status === 'onder_bod') return `${p ? `Onder bod. Vraagprijs ${p}, bij ${w.makelaarNaam}.` : `Onder bod, bij ${w.makelaarNaam}.`}${sinds}`;
  return `${p ? `Te koop voor ${p} bij ${w.makelaarNaam}.` : `Te koop bij ${w.makelaarNaam}.`}${sinds}`;
}

function verkochtTekst(w: OverzichtWoning, nu: Date): string {
  const hoe = w.status === 'verkocht_ov' ? 'Verkocht onder voorbehoud' : 'Verkocht';
  const voor = w.verkoopprijs ? ` voor ${euro(w.verkoopprijs)}` : '';
  return `${hoe} via ${w.makelaarNaam}${voor}${w.verkochtOp ? `, ${dagNaam(w.verkochtOp, nu)}` : ''}.`;
}

function woningItem(w: OverzichtWoning, nu: Date, k: Kader): Veilig {
  const titel = `${adres(w)}${plek(w) ? ` · ${plek(w)}` : ''}`;
  const link = k.voorbeeld ? '#' : `/w/${w.id}`;
  if (!w.partner) {
    return html`<li class="regel"><a class="titel" href="${link}" rel="nofollow noopener"${buiten(k)}>${titel}</a><p>${bijtekst(w, nu)}</p></li>`;
  }
  const p = prijs(w);
  return html`<li class="kaart">
${w.fotoId ? html`<img class="foto" src="${k.voorbeeld ? `/voorbeeld/foto/${w.fotoId}` : `/foto/${w.fotoId}`}" alt="Foto van ${adres(w)}" loading="lazy" width="640" height="400">` : ''}
<div class="in">
<h3>${titel}</h3>
${p ? html`<p class="prijs">${w.status === 'onder_bod' ? 'Onder bod · ' : ''}${p}</p>` : ''}
${w.tekst ? html`<p class="tekst">${w.tekst}</p>` : ''}
<p class="wie">${w.logoUrl ? html`<img src="${w.logoUrl}" alt="" loading="lazy">` : ''}<span>${w.makelaarNaam}</span><span class="label">Partner</span>${w.nieuwVanaf ? html`<span>sinds ${dagNaam(w.nieuwVanaf, nu)}</span>` : ''}</p>
<div class="knoppen">
<a class="knop" href="${k.voorbeeld ? '#' : `/bezichtiging/${w.id}`}"${buiten(k)}>Bezichtiging aanvragen</a>
<a class="knop licht" href="${link}" rel="nofollow noopener"${buiten(k)}>Bekijk bij ${w.makelaarNaam}</a>
</div>
</div></li>`;
}

export function overzichtPagina(g: Gemeente, o: Overzicht, nu: Date, k: Kader): string {
  const i = g.instellingen;
  const basis = k.voorbeeld ? '/voorbeeld' : '/';
  const heel = k.ingebed ? `${basis}?ingebed=1` : basis;
  const metGebied = (sleutel: string) => `${basis}?gebied=${sleutel}${k.ingebed ? '&ingebed=1' : ''}`;
  const waardeKnop = o.partners.length ? { tekst: 'Wat is mijn huis waard?', href: k.voorbeeld ? '#' : '/waardebepaling' } : undefined;
  const namen = o.kantoren.map((x) => x.naam);
  const bijgewerkt = o.bijgewerkt ? ` Bijgewerkt ${wanneer(o.bijgewerkt, nu)}.` : '';
  const onderKop =
    namen.length === 0
      ? 'Nog geen kantoren aangesloten. De eerste makelaars volgen binnenkort.'
      : namen.length <= 5
        ? `Aanbod van ${namen.length} van de ± ${i.kantorenTotaal} kantoren: ${opsomming(namen)}.${bijgewerkt}`
        : html`Aanbod van ${namen.length} van de ± ${i.kantorenTotaal} kantoren.${bijgewerkt} <a href="/uitleg#kantoren"${buiten(k)}>Welke kantoren?</a>`;
  const gebiedNaam = o.gekozenGebied ? i.gebieden.find((x) => x.sleutel === o.gekozenGebied)?.naam : null;
  const totaal = o.gebieden.reduce((s, x) => s + x.aantal, 0);

  const inhoud = html`
<nav class="chips" aria-label="Kies een gebied">
<a class="chip${o.gekozenGebied ? '' : ' aan'}" href="${heel}">Heel ${g.naam}<i>${totaal}</i></a>
${o.gebieden.map((x) => html`<a class="chip${o.gekozenGebied === x.sleutel ? ' aan' : ''}" href="${metGebied(x.sleutel)}">${x.naam}<i>${x.aantal}</i></a>`)}
</nav>
${k.ingebed && waardeKnop ? html`<div class="knoppen"><a class="knop" href="${waardeKnop.href}" target="_blank">${waardeKnop.tekst}</a></div>` : ''}

<h2>Nieuw te koop <small>laatste ${i.nieuwDagen} dagen${gebiedNaam ? ` in ${gebiedNaam}` : ''}</small></h2>
${o.nieuw.length
  ? html`<ul class="lijst">${o.nieuw.map((w) => woningItem(w, nu, k))}</ul>`
  : html`<p class="leeg">${gebiedNaam ? `Deze week niets nieuws in ${gebiedNaam}.` : 'Deze week nog niets nieuws.'}${o.gekozenGebied ? html` <a href="${heel}">Bekijk heel ${g.naam}</a>.` : ''}</p>`}

<h2>Verkocht <small>laatste ${i.verkochtDagen} dagen</small></h2>
${o.verkocht.length
  ? html`<ul class="lijst">${o.verkocht.map((w) => html`<li class="regel verkocht"><span class="titel">${adres(w)}${plek(w) ? ` · ${plek(w)}` : ''}</span><p>${verkochtTekst(w, nu)}</p></li>`)}</ul>`
  : html`<p class="leeg">${gebiedNaam ? `Deze week niets verkocht in ${gebiedNaam}.` : 'Deze week nog niets verkocht.'}</p>`}

${voet(g, k)}`;

  return pagina(g, {
    titel: `${i.titel} ${i.ondertitel}`,
    inhoud,
    onderKop,
    thuis: heel,
    vasteKnop: k.ingebed ? undefined : waardeKnop,
    band: k.voorbeeld ? 'Voorbeeld met verzonnen woningen en kantoren' : undefined,
    vindbaar: k.vindbaar,
  });
}

function fouten(lijst: string[]): Veilig | '' {
  if (!lijst.length) return '';
  return html`<div class="fout" role="alert"><strong>Dit klopt nog niet:</strong><ul>${lijst.map((f) => html`<li>${f}</li>`)}</ul></div>`;
}

const valkuil = html`<div class="valkuil" aria-hidden="true"><label>Laat dit veld leeg <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>`;

export interface FormulierWaarden {
  [veld: string]: string | undefined;
}

function makelaarKeuze(g: Gemeente, soort: 'waardebepaling' | 'bezichtiging', lijst: Partner[], w: FormulierWaarden, adresWoning?: string): Veilig {
  if (lijst.length === 1) {
    return html`<input type="hidden" name="makelaar" value="${lijst[0].id}">
<label class="vink"><input type="checkbox" name="toestemming" value="ja" required ${w.toestemming === 'ja' ? 'checked' : ''}><span>${toestemmingInwoner(g, soort, lijst[0].naam, adresWoning)}</span></label>`;
  }
  return html`<label id="kies-makelaar">Welke makelaar mag contact opnemen?</label>
${lijst.map((p) => html`<label class="keuze"><input type="radio" name="makelaar" value="${p.id}" required ${w.makelaar === String(p.id) ? 'checked' : ''}> ${p.naam}</label>`)}
<label class="vink"><input type="checkbox" name="toestemming" value="ja" required ${w.toestemming === 'ja' ? 'checked' : ''}><span>${toestemmingInwoner(g, soort, 'de makelaar die ik hierboven kies', adresWoning)}</span></label>`;
}

function contactVelden(w: FormulierWaarden): Veilig {
  return html`<label for="naam">Je naam</label>
<input type="text" id="naam" name="naam" value="${w.naam ?? ''}" autocomplete="name" maxlength="80" required>
<label for="telefoon">Telefoon <small>telefoon of e-mail is genoeg</small></label>
<input type="tel" id="telefoon" name="telefoon" value="${w.telefoon ?? ''}" autocomplete="tel" maxlength="20" inputmode="tel">
<label for="email">E-mail</label>
<input type="email" id="email" name="email" value="${w.email ?? ''}" autocomplete="email" maxlength="120">`;
}

export function waardebepalingPagina(g: Gemeente, lijst: Partner[], w: FormulierWaarden, f: string[], k: Kader): string {
  const inhoud = html`
<div class="blok">
<h2>Wat is mijn huis waard?</h2>
<p>Vraag een waardebepaling aan bij een makelaar uit ${g.naam}. De makelaar neemt contact met je op. Het kost niets en je zit nergens aan vast.</p>
${fouten(f)}
<form method="post" action="/waardebepaling" novalidate>
${valkuil}
<div class="rij">
<div><label for="postcode">Postcode</label><input type="text" id="postcode" name="postcode" value="${w.postcode ?? ''}" autocomplete="postal-code" maxlength="7" placeholder="3701 AB" required></div>
<div><label for="huisnummer">Huisnummer</label><input type="text" id="huisnummer" name="huisnummer" value="${w.huisnummer ?? ''}" maxlength="10" required></div>
</div>
${contactVelden(w)}
<label for="bericht">Wil je nog iets kwijt? <small>mag leeg blijven</small></label>
<textarea id="bericht" name="bericht" maxlength="500">${w.bericht ?? ''}</textarea>
${makelaarKeuze(g, 'waardebepaling', lijst, w)}
<div class="knoppen"><button class="knop" type="submit">Verstuur aanvraag</button></div>
</form>
<p class="klein">Je gegevens gaan alleen naar deze makelaar. Lees meer in de <a href="/privacy">privacyuitleg</a>.</p>
</div>
${voet(g)}`;
  return pagina(g, { titel: 'Wat is mijn huis waard?', inhoud, vindbaar: k.vindbaar });
}

export function bezichtigingPagina(g: Gemeente, woning: { id: number; straat: string; huisnummer: string | null; makelaarId: number; makelaarNaam: string }, w: FormulierWaarden, f: string[], k: Kader): string {
  const a = adres(woning);
  const inhoud = html`
<div class="blok">
<h2>Bezichtiging aanvragen</h2>
<p>Je vraagt een bezichtiging aan voor <strong>${a}</strong> bij ${woning.makelaarNaam}. De makelaar neemt contact met je op om een moment af te spreken.</p>
${fouten(f)}
<form method="post" action="/bezichtiging/${woning.id}" novalidate>
${valkuil}
${contactVelden(w)}
<label for="bericht">Wanneer kun je? <small>mag leeg blijven</small></label>
<textarea id="bericht" name="bericht" maxlength="500">${w.bericht ?? ''}</textarea>
${makelaarKeuze(g, 'bezichtiging', [{ id: woning.makelaarId, naam: woning.makelaarNaam }], w, a)}
<div class="knoppen"><button class="knop" type="submit">Verstuur aanvraag</button><a class="knop rustig" href="/">Terug naar het overzicht</a></div>
</form>
</div>
${voet(g)}`;
  return pagina(g, { titel: `Bezichtiging ${a}`, inhoud, vindbaar: k.vindbaar });
}

export function bedanktPagina(g: Gemeente, makelaar: string, metMail: boolean, k: Kader): string {
  const inhoud = html`
<div class="blok">
<h2>Je aanvraag is verstuurd</h2>
<p>${makelaar} neemt contact met je op.${metMail ? ' Je krijgt een bevestiging per e-mail. Daarin staat ook hoe je je aanvraag kunt intrekken.' : ''}</p>
<p>Over vijf dagen vragen we je één keer of het gelukt is.</p>
<div class="knoppen"><a class="knop" href="/">Terug naar het overzicht</a></div>
</div>`;
  return pagina(g, { titel: 'Aanvraag verstuurd', inhoud, vindbaar: k.vindbaar });
}

export function berichtPagina(g: Gemeente, titel: string, tekst: string, k: Kader, knop?: { tekst: string; href: string }): string {
  const inhoud = html`<div class="blok"><h2>${titel}</h2><p>${tekst}</p>
<div class="knoppen"><a class="knop" href="${knop?.href ?? '/'}">${knop?.tekst ?? 'Naar het overzicht'}</a></div></div>`;
  return pagina(g, { titel, inhoud, vindbaar: k.vindbaar });
}

/** Pagina voor de makelaar. Eerst zonder persoonsgegevens; pas na een tik op de knop met. */
export function makelaarAanvraagPagina(g: Gemeente, token: string, a: AanvraagVoorMakelaar, toon: boolean, nu: Date, k: Kader): string {
  const wat = a.soort === 'waardebepaling' ? 'Waardebepaling' : 'Bezichtiging';
  const waar = a.woning ?? a.gebied ?? g.naam;
  let inhoud: Veilig;
  if (a.gewist) {
    inhoud = html`<div class="blok"><h2>${wat}: gegevens gewist</h2><p>De gegevens van deze aanvraag zijn gewist. Dat gebeurt na ${g.instellingen.bewaarDagen} dagen, of eerder als de inwoner de aanvraag intrekt.</p></div>`;
  } else if (!toon) {
    inhoud = html`<div class="blok">
<h2>${wat} ${a.woning ? `voor ${waar}` : `in ${waar}`}</h2>
<p>Aangevraagd ${wanneer(a.aangemaaktOp, nu)} via ${g.instellingen.titel} in de ${g.appNaam}. De inwoner wil dat ${a.makelaar} contact opneemt.</p>
<form method="post" action="/a/${token}/bekijk"><div class="knoppen"><button class="knop" type="submit">Toon naam en contactgegevens</button></div></form>
</div>`;
  } else {
    inhoud = html`<div class="blok">
<h2>${wat} ${a.woning ? `voor ${waar}` : `in ${waar}`}</h2>
${a.gereageerdOp ? html`<p class="goed">U heeft gemeld dat u contact heeft opgenomen (${wanneer(a.gereageerdOp, nu)}). Dank u.</p>` : ''}
<dl>
<dt>Naam</dt><dd>${a.naam ?? ''}</dd>
${a.telefoon ? html`<dt>Telefoon</dt><dd><a href="tel:${a.telefoon}">${a.telefoon}</a></dd>` : ''}
${a.email ? html`<dt>E-mail</dt><dd><a href="mailto:${a.email}">${a.email}</a></dd>` : ''}
${a.postcode ? html`<dt>Adres van de woning</dt><dd>${a.postcode} ${a.huisnummer ?? ''}</dd>` : ''}
${a.bericht ? html`<dt>Bericht</dt><dd>${a.bericht}</dd>` : ''}
<dt>Aangevraagd</dt><dd>${wanneer(a.aangemaaktOp, nu)}</dd>
</dl>
${a.gereageerdOp ? '' : html`<form method="post" action="/a/${token}/gereageerd"><div class="knoppen"><button class="knop" type="submit">Ik heb contact opgenomen</button></div></form>`}
<p class="klein">Gebruik deze gegevens alleen voor deze aanvraag. Ze zijn hier ${g.instellingen.bewaarDagen} dagen in te zien.</p>
</div>`;
  }
  return pagina(g, { titel: `${wat} via ${g.appNaam}`, inhoud, vindbaar: false });
}

export function contactGehadPagina(g: Gemeente, token: string, makelaar: string, antwoord: string | null, k: Kader): string {
  const inhoud = antwoord
    ? html`<div class="blok"><h2>Dank je wel</h2><p>${antwoord === 'ja' ? `Fijn dat ${makelaar} contact heeft opgenomen.` : `Vervelend. We geven aan ${g.appNaam} door dat ${makelaar} nog niet heeft gereageerd.`}</p>
<div class="knoppen"><a class="knop" href="/">Naar het overzicht</a></div></div>`
    : html`<div class="blok"><h2>Heeft ${makelaar} contact met je opgenomen?</h2>
<form method="post" action="/contact-gehad/${token}"><div class="knoppen">
<button class="knop" type="submit" name="antwoord" value="ja">Ja</button>
<button class="knop licht" type="submit" name="antwoord" value="nee">Nee, nog niet</button>
</div></form></div>`;
  return pagina(g, { titel: 'Contact gehad?', inhoud, vindbaar: false });
}

export function mijnAanvraagPagina(g: Gemeente, token: string, a: any, k: Kader): string {
  const wat = a.soort === 'waardebepaling' ? 'waardebepaling' : 'bezichtiging';
  const inhoud = a.gewist_op
    ? html`<div class="blok"><h2>Je gegevens zijn gewist</h2><p>Je aanvraag is ingetrokken of verlopen. Wij hebben je gegevens gewist.</p><div class="knoppen"><a class="knop" href="/">Naar het overzicht</a></div></div>`
    : html`<div class="blok"><h2>Je aanvraag</h2>
<p>Je vroeg een ${wat} aan bij ${a.makelaar_naam}. Je gegevens zijn alleen naar deze makelaar gestuurd en worden na ${g.instellingen.bewaarDagen} dagen gewist.</p>
<dl><dt>Naam</dt><dd>${a.naam ?? ''}</dd>${a.telefoon ? html`<dt>Telefoon</dt><dd>${a.telefoon}</dd>` : ''}${a.email ? html`<dt>E-mail</dt><dd>${a.email}</dd>` : ''}</dl>
<form method="post" action="/mijn-aanvraag/${token}/intrekken"><div class="knoppen"><button class="knop licht" type="submit">Aanvraag intrekken en gegevens wissen</button></div></form>
<p class="klein">Heeft de makelaar je gegevens al bekeken, vraag hem dan ook zelf om ze te verwijderen.</p></div>`;
  return pagina(g, { titel: 'Je aanvraag', inhoud, vindbaar: false });
}

export function aansluitenPagina(g: Gemeente, token: string, kantoor: { naam: string; website: string | null; partner: boolean }, w: FormulierWaarden, f: string[], al: boolean): string {
  const t = toestemmingKantoor(g, kantoor.naam);
  const inhoud = html`
<div class="blok">
<h2>${kantoor.naam}: meedoen met ${g.instellingen.titel}</h2>
${al ? html`<p class="goed">Er is al toestemming gegeven voor dit kantoor. U kunt hieronder een nieuwe versie invullen; die vervangt de vorige.</p>` : ''}
<p>${g.instellingen.titel} laat inwoners van ${g.naam} zien welke woningen deze week nieuw te koop kwamen en welke verkocht zijn. Elke vermelding linkt naar de woning op uw eigen site. Meedoen kost niets.</p>
<ul>${t.punten.map((p) => html`<li>${p}</li>`)}</ul>
${fouten(f)}
<form method="post" action="/aansluiten/${token}" novalidate>
${valkuil}
<label for="naam">Uw naam</label>
<input type="text" id="naam" name="naam" value="${w.naam ?? ''}" autocomplete="name" maxlength="80" required>
<label for="functie">Functie <small>mag leeg blijven</small></label>
<input type="text" id="functie" name="functie" value="${w.functie ?? ''}" maxlength="80">
<label for="email">E-mail</label>
<input type="email" id="email" name="email" value="${w.email ?? ''}" autocomplete="email" maxlength="120" required>
<label for="aanbod_url">Pagina met uw woningaanbod op uw eigen site</label>
<input type="url" id="aanbod_url" name="aanbod_url" value="${w.aanbod_url ?? kantoor.website ?? ''}" maxlength="300" placeholder="https://" required>
<label class="vink"><input type="checkbox" name="aanbod" value="ja" required ${w.aanbod === 'ja' ? 'checked' : ''}><span>${t.vakAanbod}</span></label>
${kantoor.partner ? html`<label class="vink"><input type="checkbox" name="foto_tekst" value="ja" ${w.foto_tekst === 'ja' ? 'checked' : ''}><span>${t.vakFotoTekst}</span></label>` : ''}
<label class="vink"><input type="checkbox" name="verkoopprijs" value="ja" ${w.verkoopprijs === 'ja' ? 'checked' : ''}><span>${t.vakVerkoopprijs} <small>(mag leeg blijven)</small></span></label>
<div class="knoppen"><button class="knop" type="submit">Geef toestemming</button></div>
</form>
<p class="klein">Vragen? Mail naar <a href="mailto:${g.instellingen.privacyContact}">${g.instellingen.privacyContact}</a>.</p>
</div>`;
  return pagina(g, { titel: `Meedoen: ${kantoor.naam}`, inhoud, vindbaar: false });
}

export function uitlegPagina(g: Gemeente, kantoren: string[], k: Kader): string {
  const i = g.instellingen;
  const inhoud = html`
<div class="blok">
<h2>Hoe werkt dit overzicht?</h2>
<p>${i.titel} laat zien welke woningen in ${g.naam} de laatste ${i.nieuwDagen} dagen nieuw te koop kwamen en welke verkocht zijn. Het is geen zoekmachine voor kopers, maar een overzicht van wat er in je buurt gebeurt.</p>
<h2>Waar komt het aanbod vandaan?</h2>
<p>Alleen van makelaars die zelf meedoen en daar toestemming voor gaven. Wij lezen hun eigen site één keer per dag uit. Het overzicht is dus niet compleet: woningen van andere kantoren staan er niet in.</p>
<h2 id="kantoren">Welke kantoren doen mee?</h2>
${kantoren.length ? html`<p>${opsomming(kantoren)}.</p>` : html`<p>Nog geen. De eerste makelaars volgen binnenkort.</p>`}
<h2>Wat betekent "Partner"?</h2>
<p>Partners betalen de ${g.appNaam} voor een uitgebreide vermelding met foto en beschrijving, en ontvangen de aanvragen voor een waardebepaling of bezichtiging. De volgorde in de lijst is altijd: nieuwste eerst. Betalen verandert die volgorde niet.</p>
<h2>Klopt er iets niet?</h2>
<p>Mail naar <a href="mailto:${i.privacyContact}">${i.privacyContact}</a>. Wij passen het binnen twee werkdagen aan.</p>
<div class="knoppen"><a class="knop" href="/">Terug naar het overzicht</a></div>
</div>`;
  return pagina(g, { titel: 'Hoe werkt dit overzicht?', inhoud, vindbaar: k.vindbaar });
}

export function privacyPagina(g: Gemeente, k: Kader): string {
  const i = g.instellingen;
  const inhoud = html`
<div class="blok">
<h2>Privacy</h2>
<p>${i.verantwoordelijke} is verantwoordelijk voor ${i.titel}. Vragen of een verzoek? Mail naar <a href="mailto:${i.privacyContact}">${i.privacyContact}</a>.</p>
<h2>Het overzicht</h2>
<p>Wij tonen het adres, de vraagprijs en de status van woningen die makelaars zelf te koop aanbieden, met toestemming van die makelaar. Namen van eigenaren tonen wij niet en slaan wij niet op. Een verkochte woning staat er ${i.verkochtDagen} dagen als "verkocht". Wil je dat een vermelding van jouw woning verdwijnt? Mail ons; wij halen haar binnen twee werkdagen weg.</p>
<h2>Een aanvraag doen</h2>
<p>Vraag je een waardebepaling of bezichtiging aan, dan vragen wij je naam, je telefoonnummer of e-mailadres en, bij een waardebepaling, het adres van je woning. Die gegevens sturen wij alleen door naar de makelaar die in het formulier staat, en alleen nadat je daar zelf toestemming voor gaf. Na ${i.bewaarDagen} dagen wissen wij ze. Je kunt je aanvraag eerder intrekken via de link in de bevestigingsmail.</p>
<h2>Meten zonder je te volgen</h2>
<p>Wij tellen per dag hoe vaak een woning is getoond en aangeklikt. Daarvoor gebruiken wij geen cookies en slaan wij geen IP-adressen op.</p>
<h2>Je rechten</h2>
<p>Je mag je gegevens inzien, laten verbeteren of laten verwijderen. Ben je het niet eens met hoe wij met je gegevens omgaan, dan kun je een klacht indienen bij de Autoriteit Persoonsgegevens.</p>
<div class="knoppen"><a class="knop" href="/">Terug naar het overzicht</a></div>
</div>`;
  return pagina(g, { titel: 'Privacy', inhoud, vindbaar: k.vindbaar });
}
