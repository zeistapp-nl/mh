import type { Gemeente } from '../gemeente.js';
import { html, ruw, type Veilig } from './html.js';

const kleurVeilig = (k: string, terugval: string) => (/^#[0-9a-fA-F]{6}$/.test(k) ? k : terugval);

function stijl(g: Gemeente): string {
  const licht = kleurVeilig(g.instellingen.kleurLicht, '#F5A623');
  const donker = kleurVeilig(g.instellingen.kleurDonker, '#D4471A');
  return `
@font-face{font-family:Poppins;font-weight:400;font-display:swap;src:url(/fonts/poppins-latin-400-normal.woff2) format('woff2')}
@font-face{font-family:Poppins;font-weight:600;font-display:swap;src:url(/fonts/poppins-latin-600-normal.woff2) format('woff2')}
@font-face{font-family:Poppins;font-weight:700;font-display:swap;src:url(/fonts/poppins-latin-700-normal.woff2) format('woff2')}
:root{--licht:${licht};--donker:${donker};--zacht:#FFF3DC;--inkt:#1A1A1A;--grijs:#5F5F5F;--vlak:#F7F6F3;--lijn:#E6E4DF}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:Poppins,system-ui,-apple-system,'Segoe UI',Arial,sans-serif;color:var(--inkt);background:var(--vlak);line-height:1.55;font-size:16px}
a{color:var(--donker)}
a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid var(--licht);outline-offset:2px}
.kop{background:#fff;border-bottom:4px solid var(--licht);padding:18px 16px 14px}
.kop .binnen,.vak{max-width:640px;margin:0 auto}
.kop h1{margin:0;font-size:1.55rem;font-weight:700;letter-spacing:-.3px;line-height:1.2}
.kop h1 a{color:inherit;text-decoration:none}
.kop h1 span{color:var(--donker)}
.kop p{margin:6px 0 0;font-size:.84rem;color:var(--grijs)}
.vak{padding:16px 16px 28px}
.metknop{padding-bottom:104px}
h2{font-size:1.1rem;font-weight:700;margin:22px 0 10px}
h2 small{font-weight:400;color:var(--grijs);font-size:.84rem}
.chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 8px;margin:0 -16px;padding-left:16px;padding-right:16px;scrollbar-width:none}
.chips::-webkit-scrollbar{display:none}
.chip{flex:none;border:1.5px solid var(--lijn);background:#fff;color:var(--inkt);border-radius:30px;padding:8px 14px;font-size:.86rem;font-weight:600;text-decoration:none;white-space:nowrap;min-height:40px;display:inline-flex;align-items:center}
.chip.aan{background:var(--donker);border-color:var(--donker);color:#fff}
.chip i{font-style:normal;font-weight:400;opacity:.75;margin-left:6px}
.lijst{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.regel{background:#fff;border-radius:12px;padding:14px 16px;border:1px solid var(--lijn)}
.regel .titel{font-weight:700;font-size:1rem;text-decoration:none;display:block}
.regel .titel:hover{text-decoration:underline}
.regel p{margin:4px 0 0;font-size:.88rem;color:var(--grijs)}
.regel.verkocht .titel{color:var(--inkt)}
.kaart{background:#fff;border-radius:14px;overflow:hidden;border:1px solid var(--lijn);box-shadow:0 4px 18px rgba(0,0,0,.06)}
.kaart img.foto{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:var(--lijn)}
.kaart .in{padding:14px 16px 16px}
.kaart h3{margin:0;font-size:1.08rem;font-weight:700;line-height:1.3}
.kaart .prijs{font-weight:700;margin:4px 0 0}
.kaart .tekst{margin:8px 0 0;font-size:.92rem}
.kaart .wie{margin:10px 0 0;font-size:.86rem;color:var(--grijs);display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.kaart .wie img{height:22px;width:auto}
.label{display:inline-block;background:var(--zacht);color:var(--donker);font-weight:700;font-size:.7rem;letter-spacing:.06em;text-transform:uppercase;padding:3px 10px;border-radius:30px}
.knoppen{display:grid;gap:8px;margin-top:14px}
.knop{display:block;width:100%;text-align:center;background:var(--donker);color:#fff;font-family:inherit;font-weight:700;font-size:1rem;padding:14px 18px;border-radius:10px;border:0;text-decoration:none;cursor:pointer;min-height:48px}
.knop.licht{background:#fff;color:var(--donker);border:2px solid var(--donker)}
.knop.rustig{background:#fff;color:var(--inkt);border:2px solid var(--lijn)}
.leeg{background:#fff;border:1px dashed var(--lijn);border-radius:12px;padding:16px;color:var(--grijs);font-size:.92rem}
.vast{position:fixed;left:0;right:0;bottom:0;background:rgba(255,255,255,.96);border-top:1px solid var(--lijn);padding:10px 16px calc(10px + env(safe-area-inset-bottom))}
.vast .knop{max-width:608px;margin:0 auto}
.voet{font-size:.82rem;color:var(--grijs);margin-top:26px;display:flex;gap:6px 16px;flex-wrap:wrap}
.blok{background:#fff;border-radius:14px;padding:18px 16px;border:1px solid var(--lijn)}
.blok h2:first-child{margin-top:0}
label{display:block;font-weight:600;font-size:.92rem;margin:14px 0 4px}
label small{font-weight:400;color:var(--grijs)}
input[type=text],input[type=email],input[type=tel],input[type=date],input[type=url],input[type=password],textarea,select{width:100%;font:inherit;font-size:16px;padding:12px;border:1.5px solid #C9C6BF;border-radius:10px;background:#fff;color:var(--inkt)}
textarea{min-height:92px;resize:vertical}
.rij{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.vink{display:flex;gap:10px;align-items:flex-start;font-weight:400;font-size:.92rem;margin:16px 0 0;background:var(--zacht);border-radius:10px;padding:12px}
.vink input{width:22px;height:22px;margin:2px 0 0;flex:none;accent-color:var(--donker)}
.keuze{display:flex;gap:10px;align-items:center;font-weight:600;margin:8px 0 0;background:#fff;border:1.5px solid var(--lijn);border-radius:10px;padding:12px}
.keuze input{width:20px;height:20px;accent-color:var(--donker)}
.fout{background:#FDECEA;color:#8C1D18;border-radius:10px;padding:12px;font-size:.92rem;margin:0 0 12px}
.fout ul{margin:6px 0 0;padding-left:18px}
.goed{background:#E9F6EC;color:#1B5E20;border-radius:10px;padding:12px;font-size:.92rem;margin:0 0 12px}
.klein{font-size:.84rem;color:var(--grijs)}
.band{background:var(--inkt);color:#fff;text-align:center;font-size:.82rem;padding:8px 16px}
.valkuil{position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden}
dl{margin:0}
dt{font-size:.8rem;color:var(--grijs);margin-top:10px}
dd{margin:0;font-weight:600}
table{border-collapse:collapse;width:100%;font-size:.86rem;background:#fff}
th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--lijn);vertical-align:top}
th{font-weight:600;color:var(--grijs);font-size:.78rem}
td.getal,th.getal{text-align:right;font-variant-numeric:tabular-nums}
.breed{max-width:1080px}
.schuif{overflow-x:auto;border:1px solid var(--lijn);border-radius:12px}
`;
}

export interface PaginaOpties {
  titel: string;
  inhoud: Veilig;
  /** Tekst onder de kop, bijvoorbeeld van wie het aanbod is. */
  onderKop?: Veilig | string;
  vasteKnop?: { tekst: string; href: string };
  /** Waar de titel naartoe linkt; standaard de startpagina. */
  thuis?: string;
  band?: string;
  breed?: boolean;
  vindbaar?: boolean;
}

export function pagina(g: Gemeente, o: PaginaOpties): string {
  const i = g.instellingen;
  return html`<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${o.titel} | ${g.appNaam}</title>
${o.vindbaar ? '' : ruw('<meta name="robots" content="noindex, nofollow">')}
<meta name="theme-color" content="${i.kleurLicht}">
<link rel="preload" href="/fonts/poppins-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>${ruw(stijl(g))}</style>
</head>
<body>
${o.band ? html`<div class="band">${o.band}</div>` : ''}
<header class="kop"><div class="binnen${o.breed ? ' breed' : ''}">
<h1><a href="${o.thuis ?? '/'}">${i.titel} <span>${i.ondertitel}</span></a></h1>
${o.onderKop ? html`<p>${o.onderKop}</p>` : ''}
</div></header>
<main class="vak${o.breed ? ' breed' : ''}${o.vasteKnop ? ' metknop' : ''}">
${o.inhoud}
</main>
${o.vasteKnop ? html`<div class="vast"><a class="knop" href="${o.vasteKnop.href}">${o.vasteKnop.tekst}</a></div>` : ''}
</body>
</html>`.waarde;
}
