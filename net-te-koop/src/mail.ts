import type { Db } from './db.js';
import type { Gemeente } from './gemeente.js';
import type { Instellingen } from './instellingen.js';

export interface Mail {
  gemeenteId: string;
  aan: string;
  onderwerp: string;
  /** Alinea's platte tekst; de opmaak komt er hier omheen. */
  alineas: string[];
  knop?: { tekst: string; url: string };
  nawoord?: string;
  soort: string;
  aanvraagId?: number;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function opmaak(g: Gemeente, m: Mail): { html: string; tekst: string } {
  const kleur = g.instellingen.kleurDonker;
  const knop = m.knop
    ? `<p style="margin:24px 0"><a href="${esc(m.knop.url)}" style="background:${kleur};color:#fff;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:10px;display:inline-block">${esc(m.knop.tekst)}</a></p>`
    : '';
  const html = `<!doctype html><html lang="nl"><body style="margin:0;background:#F7F6F3;font-family:Poppins,Arial,sans-serif;color:#1A1A1A">
<div style="max-width:560px;margin:0 auto;padding:24px">
<div style="background:#fff;border-radius:14px;padding:28px;border-top:6px solid ${g.instellingen.kleurLicht}">
<p style="font-weight:700;color:${kleur};margin:0 0 16px">${esc(g.instellingen.titel)} · ${esc(g.appNaam)}</p>
${m.alineas.map((a) => `<p style="line-height:1.6;margin:0 0 14px">${esc(a)}</p>`).join('\n')}
${knop}
${m.nawoord ? `<p style="font-size:13px;color:#666;line-height:1.5;margin:20px 0 0">${esc(m.nawoord)}</p>` : ''}
</div></div></body></html>`;
  const tekst = [...m.alineas, m.knop ? `${m.knop.tekst}: ${m.knop.url}` : '', m.nawoord ?? ''].filter(Boolean).join('\n\n');
  return { html, tekst };
}

export async function zetInWachtrij(db: Db, g: Gemeente, m: Mail): Promise<void> {
  const { html, tekst } = opmaak(g, m);
  await db.query(
    'insert into mail_uit (gemeente_id, aan, onderwerp, html, tekst, soort, aanvraag_id) values ($1,$2,$3,$4,$5,$6,$7)',
    [m.gemeenteId, m.aan, m.onderwerp, html, tekst, m.soort, m.aanvraagId ?? null],
  );
}

export interface VerstuurUitkomst {
  verstuurd: number;
  mislukt: number;
  wacht: number;
  reden?: string;
}

/** Verstuurt wat in de wachtrij staat via Brevo. Zonder sleutel blijft alles wachten. */
export async function verstuurWachtrij(db: Db, inst: Instellingen, gemeenten: Gemeente[], haal: typeof fetch = fetch): Promise<VerstuurUitkomst> {
  const open = await db.query<any>('select * from mail_uit where verstuurd_op is null and pogingen < 5 order by id limit 50');
  if (!inst.brevoSleutel) return { verstuurd: 0, mislukt: 0, wacht: open.rows.length, reden: 'geen Brevo-sleutel ingesteld' };
  let verstuurd = 0;
  let mislukt = 0;
  for (const m of open.rows) {
    const g = gemeenten.find((x) => x.id === m.gemeente_id) ?? gemeenten[0];
    const naarTest = inst.mailTestadres && inst.mailTestadres !== m.aan;
    try {
      const r = await haal('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': inst.brevoSleutel, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: g.instellingen.afzenderNaam, email: inst.afzenderEmail ?? g.instellingen.afzenderEmail },
          to: [{ email: inst.mailTestadres ?? m.aan }],
          subject: naarTest ? `[test, bedoeld voor ${m.aan}] ${m.onderwerp}` : m.onderwerp,
          htmlContent: m.html,
          textContent: m.tekst,
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (r.ok) {
        await db.query('update mail_uit set verstuurd_op = now(), fout = null, pogingen = pogingen + 1 where id = $1', [m.id]);
        verstuurd++;
      } else {
        const fout = `Brevo gaf status ${r.status}: ${(await r.text()).slice(0, 300)}`;
        await db.query('update mail_uit set fout = $2, pogingen = pogingen + 1 where id = $1', [m.id, fout]);
        mislukt++;
      }
    } catch (e: any) {
      await db.query('update mail_uit set fout = $2, pogingen = pogingen + 1 where id = $1', [m.id, String(e?.message ?? e).slice(0, 300)]);
      mislukt++;
    }
  }
  return { verstuurd, mislukt, wacht: 0 };
}
