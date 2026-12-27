// The animated player. Each move is a few poses. Knees and elbows are worked out from where the hips, hands and feet are.
// h hip, n neck, a/b near and far hand, f/g near and far foot, o ball. Floor is y=182. Bends: kf kg ea eb (1 or -1).
const stand = { h: [100, 100.6], n: [100, 54.6], a: [106, 108], b: [96, 108], f: [103, 176], g: [97, 176] };
const low = { h: [100, 124], n: [104, 80], f: [134, 176], g: [66, 176], kf: 1, kg: -1 }; // facing us, wide and low
const P = {
  squat: [stand, { h: [76, 138], n: [104, 100], a: [150, 104], b: [148, 106], f: [103, 176], g: [97, 176] }],
  lunge: [stand, { h: [100, 134], n: [102, 88], a: [112, 128], b: [94, 128], f: [134, 176], g: [50, 170] }],
  bridge: [{ h: [92, 170], n: [48, 172], hd: [30, 170], a: [100, 178], b: [97, 178], f: [128, 177], g: [124, 177], kf: 1, kg: 1 }, { h: [90, 152], n: [50, 170], hd: [31, 171], a: [102, 178], b: [99, 178], f: [128, 177], g: [124, 177], kf: 1, kg: 1 }],
  calf: [stand, { h: [100, 94], n: [100, 48], a: [106, 98], b: [96, 98], f: [103, 166], g: [97, 166] }],
  wallsit: [{ h: [70, 138], n: [66, 92], a: [92, 132], b: [90, 134], f: [106, 176], g: [102, 176], wall: 48 }, { h: [70, 139], n: [66, 93], a: [92, 133], b: [90, 135], f: [106, 176], g: [102, 176], wall: 48 }],
  pushup: [{ h: [92, 146], n: [138, 124.5], a: [142, 177], b: [138, 177], f: [22, 170], g: [20, 170], ea: -1, eb: -1 }, { h: [94, 164], n: [142, 160], a: [150, 177], b: [144, 177], f: [22, 170], g: [20, 170], ea: -1, eb: -1 }],
  plank: [{ h: [92, 152], n: [138, 146], a: [168, 177], b: [164, 177], f: [20, 170], g: [18, 170], ea: 1, eb: 1 }, { h: [92, 150], n: [138, 145], a: [168, 177], b: [164, 177], f: [20, 170], g: [18, 170], ea: 1, eb: 1 }],
  climber: [{ h: [92, 142], n: [138, 128], a: [148, 177], b: [142, 177], f: [112, 172], g: [20, 170] }, { h: [92, 142], n: [138, 128], a: [148, 177], b: [142, 177], f: [22, 170], g: [112, 172] }],
  superman: [{ h: [92, 172], n: [136, 170], a: [189, 176], b: [187, 176], f: [20, 176], g: [18, 176] }, { h: [92, 172], n: [135, 160], a: [187, 145], b: [185, 147], f: [22, 156], g: [20, 158] }],
  sideplank: [{ h: [88, 170], n: [132, 146], a: [96, 164], b: [160, 177], f: [20, 176], g: [18, 176], eb: 1 }, { h: [88, 152], n: [132, 138], a: [142, 88], b: [160, 177], f: [20, 174], g: [18, 176], eb: 1 }],
  jacks: [{ ...stand, a: [122, 106], b: [78, 106], f: [106, 176], g: [94, 176] }, { h: [100, 96], n: [100, 50], a: [124, 4], b: [76, 4], f: [138, 160], g: [62, 160], kf: 1, kg: -1, eb: 1 }],
  highknees: [{ ...stand, a: [80, 92], b: [128, 74], f: [126, 138], g: [98, 176] }, { ...stand, a: [128, 74], b: [80, 92], f: [102, 176], g: [126, 138] }],
  squatjump: [{ h: [78, 136], n: [104, 98], a: [84, 140], b: [80, 140], f: [103, 176], g: [97, 176] }, { h: [100, 88], n: [100, 42], a: [116, -8], b: [110, -8], f: [102, 163.5], g: [97, 163.5], shadow: 0.6 }],
  catcow: [{ h: [66, 134], n: [118, 134], hd: [134, 122], a: [122, 177], b: [118, 177], f: [26, 176], g: [24, 176], back: 12, kf: 1, kg: 1 }, { h: [66, 134], n: [118, 134], hd: [134, 148], a: [122, 177], b: [118, 177], f: [26, 176], g: [24, 176], back: -20, kf: 1, kg: 1 }],
  hipflexor: [{ h: [92, 136], n: [92, 90], a: [116, 134], b: [84, 134], f: [132, 176], g: [44, 176], kg: 1 }, { h: [104, 138], n: [103, 92], a: [126, 134], b: [92, 136], f: [132, 176], g: [44, 176], kg: 1 }],
  hamstring: [stand, { h: [84, 108], n: [116, 140], hd: [120, 158], a: [116, 176], b: [112, 176], f: [103, 176], g: [97, 176] }],

  wraps: [{ ...stand, a: [126, 100], b: [84, 100], o: [134, 96], ea: -1 }, { ...stand, a: [112, 84], b: [80, 98], o: [70, 96], behind: 1, ea: -1 }],
  pound: [{ ...low, a: [146, 120], b: [72, 116], o: [150, 134] }, { ...low, a: [146, 132], b: [72, 116], o: [150, 171] }],
  crossover: [{ ...low, a: [140, 128], b: [66, 118], o: [142, 142] }, { ...low, a: [126, 130], b: [74, 130], o: [100, 171] }, { ...low, a: [134, 118], b: [60, 128], o: [58, 142] }, { ...low, a: [126, 130], b: [74, 130], o: [100, 171] }],
  figure8: [{ ...low, a: [146, 130], b: [78, 130], o: [158, 160] }, { ...low, a: [116, 134], b: [84, 134], o: [100, 171] }, { ...low, a: [122, 130], b: [54, 130], o: [42, 160] }, { ...low, a: [116, 134], b: [84, 134], o: [100, 171] }],
  between: [{ h: [98, 122], n: [104, 78], a: [132, 122], b: [78, 118], f: [138, 176], g: [58, 174], o: [138, 136] }, { h: [98, 122], n: [104, 78], a: [116, 128], b: [78, 130], f: [138, 176], g: [58, 174], o: [100, 171] }, { h: [98, 122], n: [104, 78], a: [128, 116], b: [68, 128], f: [138, 176], g: [58, 174], o: [60, 140] }],
  form: [{ h: [90, 118], n: [96, 73], a: [116, 72], b: [112, 74], f: [101, 176], g: [95, 176], o: [122, 58], ea: 1, eb: 1 }, { ...stand, n: [102, 58], a: [132, 10], b: [120, 34], o: [140, -4] }, { ...stand, n: [102, 58], a: [134, 12], b: [120, 40], o: [176, 40], hoop: 1 }],
  layup: [{ h: [70, 108], n: [78, 63], a: [102, 88], b: [98, 90], f: [92, 174], g: [40, 168], o: [108, 86], hoop: 1 }, { h: [112, 84], n: [118, 38], a: [146, -4], b: [130, 54], f: [138, 118], g: [98, 156], o: [150, -10], hoop: 1, shadow: 0.6 }, { h: [120, 92], n: [126, 46], a: [150, 6], b: [138, 66], f: [142, 130], g: [106, 164], o: [176, 40], hoop: 1, shadow: 0.7 }],
  slides: [{ ...low, h: [90, 126], n: [92, 82], f: [116, 176], g: [62, 176], a: [142, 92], b: [42, 92] }, { ...low, h: [108, 126], n: [110, 82], f: [152, 176], g: [70, 176], a: [160, 92], b: [60, 92] }],
  wallpass: [{ h: [70, 108], n: [74, 63], a: [92, 78], b: [92, 82], f: [80, 176], g: [58, 176], o: [102, 78], wall: 186 }, { h: [76, 110], n: [86, 66], a: [136, 72], b: [134, 76], f: [104, 176], g: [52, 174], o: [150, 72], wall: 186 }, { h: [76, 110], n: [84, 66], a: [132, 74], b: [130, 78], f: [104, 176], g: [52, 174], o: [173, 72], wall: 186 }],
};
P.freethrow = P.form; P.spots = P.form; P.mikan = P.layup.slice(1);
export const POSES = P;
const PACE = { calf: 900, catcow: 1700, hipflexor: 1800, hamstring: 1800, plank: 1600, wallsit: 1600, bridge: 1100, sideplank: 1500, superman: 1200, squat: 1000, lunge: 1000, pushup: 950, pound: 260, crossover: 300, figure8: 320, highknees: 330, climber: 360, jacks: 480, slides: 480, wraps: 380, between: 380, form: 650, freethrow: 700, spots: 650, layup: 560, mikan: 520, wallpass: 420, squatjump: 620 };

function joint([ax, ay], [bx, by], len, dir) {
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy) || 1, len * 2 - 0.1), u = Math.hypot(dx, dy) || 1;
  const up = Math.sqrt(len * len - d * d / 4), mx = ax + dx / u * d / 2, my = ay + dy / u * d / 2;
  return { k: [mx + dy / u * up * dir, my - dx / u * up * dir], end: [ax + dx / u * d, ay + dy / u * d] };
}
export function solve(p) {
  const kf = p.kf ?? 1, kg = p.kg ?? 1, ea = p.ea ?? -1, eb = p.eb ?? -1;
  const a = joint(p.n, p.a, 27, ea), b = joint(p.n, p.b, 27, eb), f = joint(p.h, p.f, 38, kf), g = joint(p.h, p.g, 38, kg);
  const dx = p.n[0] - p.h[0], dy = p.n[1] - p.h[1], d = Math.hypot(dx, dy) || 1;
  return { ...p, a, b, f, g, hd: p.hd || [p.n[0] + dx / d * 20, p.n[1] + dy / d * 20] };
}
const mix = (p, q, t) => {
  const out = {};
  for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) {
    const x = p[k], y = q[k];
    out[k] = Array.isArray(x) && Array.isArray(y) ? x.map((v, i) => v + (y[i] - v) * t) : ['back', 'shadow'].includes(k) ? (x ?? (k === 'shadow' ? 1 : 0)) * (1 - t) + (y ?? (k === 'shadow' ? 1 : 0)) * t : (t < 0.5 ? x ?? y : y ?? x);
  }
  if (p.hd && !q.hd || q.hd && !p.hd) { const s = solve({ ...p, hd: p.hd }).hd, e = solve({ ...q, hd: q.hd }).hd; out.hd = s.map((v, i) => v + (e[i] - v) * t); }
  return out;
};
export const poseAt = (id, x) => { const f = P[id], i = Math.floor(x) % f.length, t = x % 1; return mix(f[i], f[(i + 1) % f.length], t * t * (3 - 2 * t)); };

const pt = v => v.map(n => n.toFixed(1)).join(' ');
export function ballSvg(x, y, r, b) {
  const s = r / 10;
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})"><circle r="10" fill="${b.fill}"/>${b.panel ? `<path d="M-10 0A10 10 0 0 1 0-10V0ZM10 0A10 10 0 0 1 0 10V0Z" fill="${b.panel}"/>` : ''}<path d="M0-10V10M-10 0H10M-7-7Q-1 0-7 7M7-7Q1 0 7 7" fill="none" stroke="${b.line}" stroke-width="1.3"/><circle r="9.5" fill="none" stroke="${b.line}" stroke-width="1"/></g>`;
}
function body(p, ball) {
  const s = solve(p), limb = (from, j, c, w) => `<path d="M${pt(from)}L${pt(j.k)}L${pt(j.end)}" stroke="${c}" stroke-width="${w}"/>`;
  const shoe = (j, c) => { const [x, y] = j.end, dx = j.end[0] - j.k[0], flat = y > 150 && Math.abs(dx) < 34; return flat ? `<path d="M${x - 5} ${y + 2}h15" stroke="${c}" stroke-width="10"/>` : `<circle cx="${x}" cy="${y}" r="7" fill="${c}"/>`; };
  const short = (j, c) => { const [x, y] = p.h, [kx, ky] = j.k; return `<path d="M${pt(p.h)}L${pt([x + (kx - x) * 0.62, y + (ky - y) * 0.62])}" stroke="${c}" stroke-width="19"/>`; };
  const m = [(p.h[0] + p.n[0]) / 2, (p.h[1] + p.n[1]) / 2 + (p.back || 0)];
  const o = p.o ? ballSvg(p.o[0], p.o[1], 13, ball) : '', legsX = (s.f.end[0] + s.g.end[0]) / 2;
  const wide = Math.abs(p.n[1] - p.h[1]) < 34 ? 88 : 40;
  return `<ellipse cx="${p.n && wide > 50 ? (s.f.end[0] + p.n[0]) / 2 : legsX}" cy="184" rx="${(wide * (p.shadow ?? 1)).toFixed(1)}" ry="6" fill="var(--fig-shade)"/>`
    + (p.wall ? `<path d="M${p.wall} 0V184" stroke="var(--fig-line)" stroke-width="6"/>` : '')
    + (p.hoop ? `<path d="M194 4V60" stroke="var(--fig-line)" stroke-width="6"/><path d="M160 46H192" stroke="#e4482e" stroke-width="5"/><path d="M163 48L168 72M176 48V72M189 48L184 72M165 60H187" stroke="var(--fig-line)" stroke-width="2"/>` : '')
    + (p.behind ? o : '')
    + limb(p.n, s.b, '#8a5233', 11) + limb(p.h, s.g, '#8a5233', 13) + shoe(s.g, '#c23c22') + short(s.g, '#182a74')
    + `<path d="M${pt(p.h)}Q${pt(m)} ${pt(p.n)}" stroke="#f07d1a" stroke-width="25"/>`
    + limb(p.h, s.f, '#a9683f', 14) + shoe(s.f, '#e4482e') + short(s.f, '#2340a8')
    + `<circle cx="${s.hd[0]}" cy="${s.hd[1]}" r="13" fill="#a9683f"/><path d="M${s.hd[0] - 12} ${s.hd[1] - 5}h24" stroke="#fff" stroke-width="5" stroke-linecap="butt"/>`
    + limb(p.n, s.a, '#a9683f', 12) + (p.behind ? '' : o);
}
const wrap = (inner, label) => `<svg viewBox="0 -16 200 206" role="img" aria-label="${label}"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
/** A still picture of the working part of a move. */
export const still = (id, name, ball) => wrap(body(P[id][1], ball), name);

/** Plays the move inside `el` until it leaves the page. */
export function animate(el, id, name, ball) {
  el.innerHTML = wrap(body(P[id][1], ball), `${name}, animated`);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.innerHTML = P[id].map((p, i) => wrap(body(p, ball), `${name}, step ${i + 1}`)).join(''); return; }
  const g = el.querySelector('g'), t0 = performance.now(), pace = PACE[id] || 800;
  const frame = t => { if (!g.isConnected) return; g.innerHTML = body(poseAt(id, Math.max(0, t - t0) / pace), ball); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
}
