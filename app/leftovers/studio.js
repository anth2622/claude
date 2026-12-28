// Original artwork: the breakfast-diner studio, the two dog hosts and the scoreboard.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export { esc };

export function ink(hex) { // readable text on a team color
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? '#1d1433' : '#fff';
}

// The hosts are cartoon versions of two real cocker spaniels.
const FUR = '#26222e', FUR2 = '#3d3849', WHITE = '#fffaf0', SHADE = '#e4dccb';
const curls = pts => `<g fill="${FUR}">${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
  <g fill="none" stroke="${FUR2}" stroke-width="4" stroke-linecap="round">${pts.map(([x, y, r]) => `<path d="M${x - r * 0.5} ${y + r * 0.1}q${r * 0.2} ${r * 0.55} ${r * 0.8} ${r * 0.2}"/>`).join('')}</g>`;
const EAR = [[0, 0, 22], [-14, 26, 24], [4, 38, 22], [-24, 56, 24], [0, 68, 26], [-30, 86, 23], [-6, 100, 25], [-22, 114, 20]];
const ear = (x, y, side, cls) => `<g class="ear ${cls}">${curls(EAR.map(([dx, dy, r]) => [x + dx * side, y + dy, r]))}</g>`;
const eye = (x, y, dx, dy) => `<circle cx="${x}" cy="${y}" r="17" fill="#fff"/><circle cx="${x + dx}" cy="${y + dy}" r="12" fill="#7a4a24"/><circle cx="${x + dx}" cy="${y + dy}" r="7" fill="#15101c"/><circle cx="${x + dx + 4}" cy="${y + dy - 5}" r="3.6" fill="#fff"/>`;
const mouth = x => `<path class="shut" d="M${x - 24} 474q12 13 24 0q12 13 24 0" fill="none" stroke="${FUR}" stroke-width="5" stroke-linecap="round"/>
  <g class="mouth"><path d="M${x - 25} 470q25 10 50 0q2 34-25 34t-25-34z" fill="#5a1f2a"/><path d="M${x - 14} 488q14-9 28 0q0 24-14 24t-14-24z" fill="#ff8a94"/></g>`;
const nose = x => `<path d="M${x - 19} 434q0-13 19-13t19 13q0 14-19 19q-19-5-19-19z" fill="#15101c"/><path d="M${x - 9} 428q8-4 15-1" fill="none" stroke="#6b6478" stroke-width="4" stroke-linecap="round"/>`;

// Big white blaze, white muzzle, yellow collar with a tracker and blue tags.
const lead = `
<g id="lead" class="anchor">
  <path d="M96 600q0-92 60-112h98q60 20 60 112z" fill="${FUR}"/><path d="M140 600q-6-76 34-106h62q40 30 34 106z" fill="${WHITE}"/><path d="M236 494q40 30 34 106h-24q6-70-10-106z" fill="${SHADE}"/>
  <path d="M150 508q55 26 110 0v17q-55 26-110 0z" fill="#ffd21f"/><rect x="180" y="515" width="44" height="21" rx="5" fill="#e8b800"/><circle cx="158" cy="522" r="14" fill="#15101c"/><circle cx="158" cy="522" r="8.5" fill="#cfd3da"/>
  <circle cx="240" cy="541" r="11" fill="#38a9e0"/><circle cx="252" cy="540" r="11" fill="#2447a8"/>
  <g class="bob">
    ${ear(136, 384, 1, 'l')}${ear(274, 384, -1, 'r')}
    <path d="M129 408q-4-86 76-86t76 86q0 82-76 82t-76-82z" fill="${FUR}"/>
    <path d="M205 420q-7-34-20-48-12-14-34-14 8-32 40-36 8-8 14-6 6-2 14 6 32 4 40 36-22 0-34 14-13 14-20 48z" fill="${WHITE}"/>
    <g fill="none" stroke="${SHADE}" stroke-width="3.5" stroke-linecap="round"><path d="M205 330v36M191 332q2 18 8 32M219 332q-2 18-8 32M175 340q10 8 18 24M235 340q-10 8-18 24"/></g>
    <path d="M205 416q18 0 26 14 28 6 26 32-2 26-30 26h-44q-28 0-30-26-2-26 26-32 8-14 26-14z" fill="${WHITE}"/><path d="M184 484q21 14 42 0l-6 16q-15 8-30 0z" fill="#77717f"/>
    <g class="eyes">${eye(168, 402, 3, 2)}${eye(242, 402, -3, 2)}</g>
    <path d="M150 380q14-12 30-6M230 374q16-6 30 6" fill="none" stroke="#6b6478" stroke-width="5" stroke-linecap="round"/>
    <g fill="#b9b1a2"><circle cx="172" cy="456" r="2.6"/><circle cx="181" cy="464" r="2.6"/><circle cx="238" cy="456" r="2.6"/><circle cx="229" cy="464" r="2.6"/></g>
    ${nose(205)}${mouth(205)}
  </g>
</g>`;

// Mostly black face, small white forehead spot, half-white muzzle, a famous side-eye, red collar with a pink charm.
const pal = `
<g id="pal" class="anchor">
  <path d="M480 600q0-92 60-112h100q60 20 60 112z" fill="${FUR}"/><path d="M518 600q-4-78 40-106h64q44 28 40 106z" fill="${WHITE}"/><path d="M622 494q44 28 40 106h-24q6-70-16-106z" fill="${SHADE}"/>
  <path d="M536 508q54 26 108 0v14q-54 26-108 0z" fill="#b5372f"/><path d="M590 532v9" stroke="#8d8794" stroke-width="3"/><path d="M590 538q9 10 0 18-9-8 0-18z" fill="#ff9fb5"/>
  <g class="bob slow">
    ${ear(522, 388, 1, 'l')}${ear(658, 388, -1, 'r')}
    <path d="M516 410q-4-84 74-84t74 84q0 80-74 80t-74-80z" fill="${FUR}"/><path d="M572 328q8-14 18-10-2-8 10-8 2 8 10 18z" fill="${FUR}"/>
    <path d="M568 358q8-14 24-14t22 14q-10-5-22-5t-24 5z" fill="${WHITE}"/><path d="M590 344q-2-10 4-18" fill="none" stroke="${WHITE}" stroke-width="5" stroke-linecap="round"/>
    <path d="M590 418q18 0 26 13 27 6 25 31-2 26-29 26h-44q-27 0-29-26-2-25 25-31 8-13 26-13z" fill="${FUR2}"/>
    <path d="M590 410q16 2 26 21 27 6 25 31-2 26-29 26h-40q-14 0-20-8 40 0 38-32z" fill="${WHITE}"/><path d="M566 482q24 14 48 2l-8 16q-16 8-32 0z" fill="${WHITE}"/>
    <g class="eyes">${eye(556, 404, 6, -4)}${eye(624, 404, 6, -4)}<path d="M537 396q3-14 19-14t19 14q-19-7-38 0zM605 396q3-14 19-14t19 14q-19-7-38 0z" fill="${FUR}"/></g>
    ${nose(590)}${mouth(590)}
  </g>
</g>`;

const paw = (x, spots) => `<path d="M${x - 27} 572v-22q0-20 27-20t27 20v22q-27 10-54 0z" fill="${WHITE}"/><path d="M${x - 9} 574v-14M${x + 9} 574v-14" stroke="#b9b1a2" stroke-width="4" stroke-linecap="round"/>${spots.map(([dx, dy, r]) => `<ellipse cx="${x + dx}" cy="${dy}" rx="${r}" ry="${r * 0.7}" fill="${FUR}"/>`).join('')}`;
const paws = paw(140, []) + paw(292, []) + paw(506, [[-10, 544, 6], [8, 538, 4], [14, 552, 5]]) + paw(674, [[-12, 540, 4], [2, 546, 7], [15, 555, 4]]);
export const icon = lead;

export const studio = `
<svg id="set" viewBox="0 0 800 640" role="img" aria-label="Two black and white cocker spaniels at a diner news desk">
  <defs><linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffb03a"/><stop offset="1" stop-color="#ff7d4d"/></linearGradient>
  <clipPath id="screen"><rect x="164" y="34" width="472" height="250" rx="16"/></clipPath></defs>
  <rect x="-1200" width="3200" height="640" fill="url(#dawn)"/>
  <g fill="#ffd36b" opacity=".55"><path d="M400 640L-1200-60h700zM400 640L20-60h180zM400 640L600-60h180zM400 640L1300-60h700z"/></g>
  <g fill="#e0563c"><path d="M-1200 470h230v-80h110v50h140v-110h90v140h160v-70h120v40h130V300h70v170h110v-60h60v60h180v230h-1400z"/><path d="M2000 470h-230v-80h-110v50h-140v-110h-90v140h-160v-70h-120v40h-130V320h-60v150h-140v-50h-80v50h-160v230h1420z"/></g>
  <path d="M250 0v30M550 0v30" stroke="#1d1433" stroke-width="8"/>
  <rect x="146" y="16" width="508" height="286" rx="30" fill="#1d1433"/><rect x="164" y="34" width="472" height="250" rx="16" fill="#3a2a66"/>
  <g id="monitor" clip-path="url(#screen)"></g>
  ${lead}${pal}
  <rect x="-1200" y="552" width="3200" height="22" fill="#fff4dc"/><rect x="-1200" y="574" width="3200" height="70" fill="#d6373a"/>
  <path d="M-1200 590H2000M-1200 604H2000" stroke="#fff4dc" stroke-width="4"/>
  ${paws}
  <g><path d="M364 552v-24q0-7 7-7h42q7 0 7 7v24z" fill="#fff"/><path d="M420 530q16 0 14 10t-14 8" fill="none" stroke="#fff" stroke-width="6"/><path class="steam" d="M382 510q-8-10 0-20t0-20M402 510q-8-10 0-20t0-20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></g>
</svg>`;

const label = (x, y, size, text, fill = '#fff', extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="middle" ${extra}>${esc(text)}</text>`;

export function monitor(beat, seg) {
  if (beat?.classic) {
    const c = beat.classic;
    return `<rect x="164" y="34" width="472" height="250" fill="${c.color}"/><rect x="164" y="214" width="472" height="70" fill="${c.alt}"/>${label(400, 84, 28, `${c.team} classics`)}
      ${label(400, 168, 76, c.year)}${label(400, 259, Math.min(32, 760 / c.title.length), c.title, ink(c.alt))}`;
  }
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
