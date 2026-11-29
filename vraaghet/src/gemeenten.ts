// Alles wat per gemeente verschilt staat hier. Een tweede gemeente is een extra blok.

export interface Gemeente {
  sleutel: string;
  naam: string;
  titel: string;
  appNaam: string;
  kernen: string[];
  kleur: string;
  kleurDonker: string;
  lidLabel: string;
  voorbeelden: string[];
  privacyAdres: string;
  bewaarDagen: number;
}

export const gemeenten: Record<string, Gemeente> = {
  zeist: {
    sleutel: 'zeist',
    naam: 'Zeist',
    titel: 'Vraag het Zeist',
    appNaam: 'ZeistApp',
    kernen: ['Zeist', 'Den Dolder', 'Bosch en Duin', 'Huis ter Heide', 'Austerlitz'],
    kleur: '#F5A623',
    kleurDonker: '#D4471A',
    lidLabel: 'ZeistApp-partner',
    voorbeelden: [
      'Wie kan mijn cv-ketel nakijken?',
      'Ik zoek een fysiotherapeut',
      'Wie helpt bij een verhuizing?',
      'Waar kan ik mijn fiets laten maken?',
    ],
    privacyAdres: 'info@zeistapp.nl',
    bewaarDagen: 90,
  },
};

export function vindGemeente(sleutel: string | undefined): Gemeente | undefined {
  return sleutel ? gemeenten[sleutel.toLowerCase()] : undefined;
}
