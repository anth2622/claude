// Original artwork: the breakfast-diner studio, Skip the toaster, Mort the moose, and the scoreboard.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export { esc };

export function ink(hex) { // readable text on a team color
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1d1433' : '#fff';
}

const skip = `
<g id="skip" class="anchor">
  <ellipse cx="205" cy="575" rx="120" ry="16" fill="#1d1433" opacity=".25"/>
  <g class="bob">
    <g class="toast">
      <path d="M150 372v-52q-14-30 16-34h26q28 4 16 34v52z" fill="#d98b3f"/><path d="M158 372v-50q-10-22 10-26h22q20 4 10 26v50z" fill="#f7d79a"/>
      <path d="M206 372v-46q-14-28 14-32h24q28 4 14 32v46z" fill="#c67830"/><path d="M214 372v-44q-9-20 9-25h20q19 5 9 25v44z" fill="#f2cb85"/>
    </g>
    <path d="M112 392q0-32 34-32h118q34 0 34 32v128q0 34-34 34H146q-34 0-34-34z" fill="#19b5a5"/>
    <path d="M264 360q34 0 34 32v128q0 34-34 34h-22q32-6 32-40V392q0-26-10-32z" fill="#0f8c86"/>
    <path d="M124 396q0-24 24-24h50" fill="none" stroke="#9df0e2" stroke-width="7" stroke-linecap="round"/>
    <rect x="140" y="360" width="128" height="9" rx="4.5" fill="#0a5558"/>
    <g class="lever"><rect x="298" y="404" width="26" height="14" rx="7" fill="#1d1433"/><rect x="314" y="398" width="16" height="26" rx="8" fill="#ff5a4e"/></g>
    <g class="eyes"><ellipse cx="172" cy="418" rx="24" ry="28" fill="#fff"/><ellipse cx="232" cy="418" rx="24" ry="28" fill="#fff"/>
      <circle cx="178" cy="421" r="11" fill="#1d1433"/><circle cx="226" cy="421" r="11" fill="#1d1433"/><circle cx="182" cy="416" r="4" fill="#fff"/><circle cx="230" cy="416" r="4" fill="#fff"/></g>
    <path d="M146 384q20-14 44-5M216 379q24-9 42 5" fill="none" stroke="#0a5558" stroke-width="8" stroke-linecap="round"/>
    <path class="shut" d="M170 468q32 20 64 0" fill="none" stroke="#0a3b40" stroke-width="7" stroke-linecap="round"/>
    <g class="mouth"><path d="M162 460h80q0 42-40 42t-40-42z" fill="#0a3b40"/><path d="M178 494q24-18 48 0-10 8-24 8t-24-8z" fill="#ff7b6b"/></g>
    <path d="M202 524l-34-14v32zM202 524l34-14v32z" fill="#ff5a4e"/><circle cx="202" cy="526" r="8" fill="#b9322f"/>
  </g>
</g>`;

const mort = `
<g id="mort" class="anchor">
  <ellipse cx="590" cy="575" rx="135" ry="16" fill="#1d1433" opacity=".25"/>
  <path d="M470 600q4-104 72-116h96q70 12 74 116z" fill="#6d5bd0"/><path d="M638 484q70 12 74 116h-46q2-76-28-116z" fill="#5142ab"/>
  <path d="M556 486l34 40 34-40z" fill="#fff"/><path d="M580 520h22l14 80h-50z" fill="#ffc93c"/><path d="M572 556l42-14 3 14-47 16z" fill="#ff5a4e"/>
  <g class="bob slow">
    <g fill="#e2b47c"><path d="M548 366q-34 8-58-14-30-4-34-40 12 18 24 14-10-24 0-44 8 26 24 32-2-26 12-40 4 34 18 48 14 18 26 26z"/>
      <path d="M632 366q34 8 58-14 30-4 34-40-12 18-24 14 10-24 0-44-8 26-24 32 2-26-12-40-4 34-18 48-14 18-26 26z"/></g>
    <g class="mug"><path d="M688 330v14" stroke="#1d1433" stroke-width="3"/><rect x="674" y="344" width="28" height="30" rx="5" fill="#ff5a4e"/><path d="M702 350q14 0 12 10t-12 8" fill="none" stroke="#ff5a4e" stroke-width="5"/></g>
    <path d="M540 384q-44-20-54 4 12 24 52 20zM640 384q44-20 54 4-12 24-52 20z" fill="#7a4a2b"/>
    <path d="M534 400q0-52 56-52t56 52l6 64H528z" fill="#8f5a35"/><path d="M612 352q34 8 34 48l6 64h-28q6-70-12-112z" fill="#7a4a2b"/>
    <path d="M572 350q6-22 20-24-4 10 4 12 8-10 14-6-8 6-4 20z" fill="#5b341c"/>
    <g class="eyes"><circle cx="566" cy="396" r="19" fill="#fff"/><circle cx="614" cy="396" r="19" fill="#fff"/><circle cx="572" cy="402" r="7" fill="#1d1433"/><circle cx="604" cy="404" r="7" fill="#1d1433"/>
      <path d="M545 396a21 21 0 0 1 42 0zM593 396a21 21 0 0 1 42 0z" fill="#7a4a2b"/></g>
    <path d="M514 462q0-44 76-44t76 44q0 48-76 48t-76-48z" fill="#c99566"/><path d="M640 432q26 10 26 30 0 48-76 48-16 0-30-3 80-4 80-75z" fill="#b27f52"/>
    <ellipse cx="560" cy="442" rx="10" ry="7" fill="#5b341c"/><ellipse cx="620" cy="442" rx="10" ry="7" fill="#5b341c"/>
    <path class="shut" d="M552 480q36 12 76-2" fill="none" stroke="#5b341c" stroke-width="6" stroke-linecap="round"/>
    <g class="mouth"><ellipse cx="590" cy="482" rx="32" ry="17" fill="#4a2413"/><path d="M570 492q20-12 40 0-20 12-40 0z" fill="#ff7b6b"/></g>
  </g>
</g>`;

export const studio = `
<svg id="set" viewBox="0 0 800 640" role="img" aria-label="Skip Crumbly, a teal toaster, and Mort Antlerson, a moose in a purple jacket, at a diner news desk">
  <defs><linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffb03a"/><stop offset="1" stop-color="#ff7d4d"/></linearGradient>
  <clipPath id="screen"><rect x="164" y="34" width="472" height="250" rx="16"/></clipPath></defs>
  <rect x="-1200" width="3200" height="640" fill="url(#dawn)"/>
  <g fill="#ffd36b" opacity=".55"><path d="M400 640L-1200-60h700zM400 640L20-60h180zM400 640L600-60h180zM400 640L1300-60h700z"/></g>
  <g fill="#e0563c"><path d="M-1200 470h230v-80h110v50h140v-110h90v140h160v-70h120v40h130V300h70v170h110v-60h60v60h180v230h-1400z"/><path d="M2000 470h-230v-80h-110v50h-140v-110h-90v140h-160v-70h-120v40h-130V320h-60v150h-140v-50h-80v50h-160v230h1420z"/></g>
  <path d="M250 0v30M550 0v30" stroke="#1d1433" stroke-width="8"/>
  <rect x="146" y="16" width="508" height="286" rx="30" fill="#1d1433"/><rect x="164" y="34" width="472" height="250" rx="16" fill="#3a2a66"/>
  <g id="monitor" clip-path="url(#screen)"></g>
  ${skip}${mort}
  <rect x="-1200" y="552" width="3200" height="22" fill="#fff4dc"/><rect x="-1200" y="574" width="3200" height="70" fill="#d6373a"/>
  <path d="M-1200 590H2000M-1200 604H2000" stroke="#fff4dc" stroke-width="4"/>
  <g><path d="M364 552v-24q0-7 7-7h42q7 0 7 7v24z" fill="#fff"/><path d="M420 530q16 0 14 10t-14 8" fill="none" stroke="#fff" stroke-width="6"/><path class="steam" d="M382 510q-8-10 0-20t0-20M402 510q-8-10 0-20t0-20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></g>
</svg>`;

const label = (x, y, size, text, fill = '#fff', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" ${extra}>${esc(text)}</text>`;

export function monitor(beat, seg) {
  if (!beat?.game) {
    return `<rect x="164" y="34" width="472" height="250" fill="#5142ab"/><circle cx="400" cy="300" r="170" fill="#6d5bd0"/><circle cx="400" cy="310" r="110" fill="#ffc93c"/>
      ${label(400, 118, 38, seg?.id === 'rapid' ? 'Rapid reheat' : seg?.id === 'close' ? 'See you tomorrow' : "Last Night's")}${seg?.id === 'open' || !seg ? label(400, 182, 58, 'Leftovers', '#ffc93c', 'stroke="#1d1433" stroke-width="10" paint-order="stroke"') : ''}`;
  }
  const g = beat.game;
  const n = g.home.lines.length, thru = beat.thru ?? n, final = thru >= n;
  const total = t => (final ? t.score : t.lines.slice(0, thru).reduce((a, b) => a + b, 0));
  const status = final ? g.detail : thru === 0 ? 'Last night' : `After ${thru > g.reg ? 'OT' : { football: 'Q', basketball: g.league === 'ncaam' ? 'H' : 'Q', hockey: 'P', baseball: 'inning ' }[g.sport] + thru}`;
  const lead = total(g.home) === total(g.away) ? null : total(g.home) > total(g.away) ? g.home : g.away;
  if (beat.star) {
    const t = beat.star, c = ink(t.color);
    return `<rect x="164" y="34" width="472" height="250" fill="${t.color}"/><rect x="164" y="34" width="472" height="58" fill="#1d1433"/>${label(400, 73, 26, 'Star of the game')}
      ${label(400, 168, Math.min(46, 760 / t.star.name.length), t.star.name, c)}${label(400, 224, 32, t.star.text, c)}`;
  }
  const half = (t, x) => `<rect x="${x}" y="34" width="236" height="190" fill="${t.color}"/>${label(x + 118, 74, Math.min(28, 360 / t.short.length), t.short, ink(t.color))}
    ${label(x + 118, 178, 92, total(t), ink(t.color))}${lead === t ? `<path d="M${x + 98} 200h40l-20 16z" fill="${ink(t.color)}"/>` : ''}`;
  return `${half(g.away, 164)}${half(g.home, 400)}<rect x="164" y="224" width="472" height="60" fill="#1d1433"/>${label(400, 263, 26, status, '#ffc93c')}`;
}
