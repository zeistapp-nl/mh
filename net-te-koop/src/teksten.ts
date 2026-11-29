import type { Gemeente } from './gemeente.js';

/** Versies van de toestemmingsteksten. Wijzigt een tekst, dan krijgt hij een nieuwe versie. */
export const VERSIE_INWONER = 'inwoner-2026-11';
export const VERSIE_KANTOOR = 'kantoor-2026-11';

export function toestemmingInwoner(g: Gemeente, soort: 'waardebepaling' | 'bezichtiging', makelaar: string, adres?: string): string {
  const waarover = soort === 'waardebepaling' ? 'een waardebepaling van mijn woning' : `een bezichtiging van ${adres ?? 'deze woning'}`;
  return `Ik wil dat ${makelaar} contact met mij opneemt over ${waarover}. De ${g.appNaam} stuurt mijn gegevens daarvoor door naar ${makelaar} en wist ze na ${g.instellingen.bewaarDagen} dagen.`;
}

export interface KantoorTekst {
  punten: string[];
  vakAanbod: string;
  vakFotoTekst: string;
  vakVerkoopprijs: string;
}

export function toestemmingKantoor(g: Gemeente, kantoor: string): KantoorTekst {
  const i = g.instellingen;
  return {
    punten: [
      `De ${g.appNaam} leest het woningaanbod van ${kantoor} in de gemeente ${g.naam} één keer per dag uit van uw eigen website.`,
      `Per woning tonen wij een titelregel (adres en gebied), een korte tekst met de vraagprijs en een link naar de woning op uw site. Een verkochte woning staat er ${i.verkochtDagen} dagen als "verkocht", zonder prijs.`,
      'Namen van eigenaren tonen wij niet en slaan wij niet op.',
      `Bezoekers kunnen een waardebepaling of bezichtiging aanvragen bij partners van de ${g.appNaam}. Kantoren die geen partner zijn, krijgen die aanvragen niet.`,
      `U kunt deze toestemming op elk moment intrekken met een mail naar ${i.privacyContact}. Uw aanbod verdwijnt dan dezelfde dag uit het overzicht.`,
    ],
    vakAanbod: `Ik geef namens ${kantoor} toestemming om ons woningaanbod dagelijks uit te lezen en te tonen zoals hierboven staat.`,
    vakFotoTekst: `Ik geef ook toestemming om per woning één foto en een korte beschrijving te tonen, en verklaar dat ${kantoor} het recht heeft die te laten tonen.`,
    vakVerkoopprijs: 'Bij een verkochte woning mag de verkoopprijs worden getoond, als die op onze site staat.',
  };
}
