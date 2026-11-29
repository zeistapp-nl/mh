import { randomBytes } from 'node:crypto';

/** Instellingen uit de omgeving. Geheimen staan alleen in Railway, nooit in de code. */
export interface Instellingen {
  poort: number;
  databaseUrl?: string;
  lokaleMap?: string;
  basisUrl: string;
  standaardGemeente: string;
  beheerToken: string;
  takenToken: string;
  geheim: string;
  brevoSleutel?: string;
  /** Staat dit aan, dan gaat elke mail naar dit adres in plaats van naar de echte ontvanger. */
  mailTestadres?: string;
  beheerMail?: string;
  afzenderEmail?: string;
  vindbaar: boolean;
  planner: boolean;
  contactVoorLezers: string;
}

export function leesInstellingen(env: NodeJS.ProcessEnv = process.env): Instellingen {
  const willekeurig = () => randomBytes(24).toString('base64url');
  return {
    poort: Number(env.PORT ?? 3000),
    databaseUrl: env.DATABASE_URL || undefined,
    lokaleMap: env.LOKALE_DATABASE_MAP || undefined,
    basisUrl: (env.BASIS_URL ?? `http://localhost:${env.PORT ?? 3000}`).replace(/\/$/, ''),
    standaardGemeente: env.STANDAARD_GEMEENTE ?? 'zeist',
    beheerToken: env.BEHEER_TOKEN || willekeurig(),
    takenToken: env.TAKEN_TOKEN || willekeurig(),
    geheim: env.GEHEIM || env.BEHEER_TOKEN || willekeurig(),
    brevoSleutel: env.BREVO_API_KEY || undefined,
    mailTestadres: env.MAIL_TESTADRES || undefined,
    beheerMail: env.BEHEER_MAIL || undefined,
    afzenderEmail: env.MAIL_AFZENDER || undefined,
    vindbaar: env.VINDBAAR === 'ja',
    planner: env.PLANNER !== 'uit',
    contactVoorLezers: env.LEZER_CONTACT ?? 'info@zeistapp.nl',
  };
}
