// Mail via Brevo. In deze versie gaat alle mail naar één testadres: er wordt nooit naar een echt bedrijf of een echte inwoner gemaild.

const sleutel = process.env.BREVO_API_KEY || '';
const afzender = process.env.MAIL_AFZENDER || '';
const afzenderNaam = process.env.MAIL_AFZENDER_NAAM || 'Vraag het';
const testadres = process.env.TEST_MAILADRES || '';

export function mailStand(): { klaar: boolean; ontbreekt: string[] } {
  const ontbreekt: string[] = [];
  if (!sleutel) ontbreekt.push('BREVO_API_KEY');
  if (!afzender) ontbreekt.push('MAIL_AFZENDER');
  if (!testadres) ontbreekt.push('TEST_MAILADRES');
  return { klaar: ontbreekt.length === 0, ontbreekt };
}

export interface Mail {
  // Voor wie de mail in het echt bedoeld is. Wordt alleen in de tekst genoemd.
  bedoeldVoor: string;
  onderwerp: string;
  html: string;
}

export interface MailUitkomst {
  verstuurd: boolean;
  aan: string;
  fout: string;
}

export async function stuurTestmail(mail: Mail): Promise<MailUitkomst> {
  const stand = mailStand();
  if (!stand.klaar) return { verstuurd: false, aan: '', fout: `mail staat uit: ${stand.ontbreekt.join(', ')} ontbreekt` };
  const kop = `<p style="background:#fff7e8;border:1px solid #F5A623;padding:10px;font-family:Arial,sans-serif;font-size:13px">Testmail. In het echt gaat dit bericht naar: <strong>${mail.bedoeldVoor.replace(/[<>&]/g, '')}</strong>.</p>`;
  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': sleutel, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: afzender, name: afzenderNaam },
        to: [{ email: testadres }],
        subject: `[TEST] ${mail.onderwerp}`.slice(0, 200),
        htmlContent: `<html><body>${kop}${mail.html}</body></html>`,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) return { verstuurd: false, aan: testadres, fout: `Brevo gaf ${r.status}: ${(await r.text()).slice(0, 200)}` };
    return { verstuurd: true, aan: testadres, fout: '' };
  } catch (fout) {
    return { verstuurd: false, aan: testadres, fout: fout instanceof Error ? fout.message.slice(0, 200) : 'onbekende fout' };
  }
}
