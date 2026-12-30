// Shared drawing: the players, the crowd and the stage that runs a scene.
export const TAU = Math.PI * 2;
export const SKINS = ['#f6d3b3', '#e0ac7e', '#bd8052', '#8a5533', '#5b3620'];
export const HAIRS = ['#1d1512', '#5a3418', '#a8642a', '#e2b04a', '#b3271e'];
export const STYLES = ['Short', 'Afro', 'Curly top', 'Long', 'Bald'];

const mix = (hex, to, a) => {
  const n = parseInt(hex.slice(1), 16), m = parseInt(to.slice(1), 16);
  return '#' + [16, 8, 0].map(s => Math.round(((n >> s) & 255) * (1 - a) + ((m >> s) & 255) * a).toString(16).padStart(2, '0')).join('');
};
export const dark = (c, a = 0.25) => mix(c, '#140a14', a);
export const light = (c, a = 0.25) => mix(c, '#ffffff', a);

function limb(c, x, y, a1, l1, a2, l2, w, colorA, colorB) {
  const kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1, ex = kx + Math.sin(a2) * l2, ey = ky + Math.cos(a2) * l2;
  c.lineCap = c.lineJoin = 'round'; c.lineWidth = w;
  c.strokeStyle = colorB; c.beginPath(); c.moveTo(kx, ky); c.lineTo(ex, ey); c.stroke();
  c.strokeStyle = colorA; c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.stroke();
  return [ex, ey];
}

// Angles: 0 hangs straight down, positive swings forward. [thigh, shin, thigh, shin], [upper, fore, upper, fore]
export function pose(name, ph = 0) {
  const s = Math.sin(ph), k = Math.cos(ph);
  switch (name) {
    case 'run': return { legs: [s * 0.8, s * 0.8 - 0.35 - Math.max(0, k) * 0.9, -s * 0.8, -s * 0.8 - 0.35 - Math.max(0, -k) * 0.9], arms: [-s * 0.9, -s * 0.9 + 1.2, s * 0.9, s * 0.9 + 1.2], lean: 0.12, bob: Math.abs(k) * 0.05 };
    case 'carry': return { ...pose('run', ph), arms: [0.5, 2.1, s * 0.9, s * 0.9 + 1.2] };
    case 'dribble': return { legs: [s * 0.55 + 0.15, s * 0.55 - 0.5, -s * 0.55 + 0.05, -s * 0.55 - 0.45], arms: [0.55, 1.15 + s * 0.15, -0.5, 0.5], lean: 0.14, bob: -0.04 };
    case 'guard': return { legs: [0.55, -0.35, -0.45, -0.75], arms: [1.5, 2.2 + s * 0.12, 1.0, 1.9], lean: 0.05, bob: -0.08 };
    case 'jump': return { legs: [0.25, -0.5, -0.1, -0.7], arms: [2.75, 3.05, 2.5, 2.9], lean: 0, bob: 0 };
    case 'shoot': return { legs: [0.15, -0.3, -0.05, -0.45], arms: [2.35, 3.0, 2.0, 3.2], lean: -0.03, bob: 0 };
    case 'follow': return { legs: [0.1, -0.15, -0.05, -0.25], arms: [2.6, 2.0, 0.4, 0.9], lean: 0, bob: 0 };
    case 'dunk': return { legs: [0.9, -0.7, -0.2, -1.2], arms: [2.6, 2.75, 0.6, 1.4], lean: 0.12, bob: 0 };
    case 'cheer': return { legs: [0.12, -0.02, -0.12, -0.02], arms: [2.8 + s * 0.15, 2.9, 2.6 - s * 0.15, 3.0], lean: 0, bob: Math.abs(s) * 0.08 };
    case 'open': return { legs: [0.25, -0.1, -0.2, -0.3], arms: [2.9, 3.0 + s * 0.2, 0.4, 0.9], lean: 0, bob: 0 };
    case 'block': return { legs: [0.6, -0.2, -0.55, -0.6], arms: [1.1, 1.8, 1.3, 2.0], lean: 0.22, bob: -0.1 };
    case 'throw': return { legs: [0.4, 0.05, -0.4, -0.5], arms: [2.6 + s * 0.4, 1.9, 1.2, 0.6], lean: 0.05, bob: 0 };
    case 'stance': return { legs: [1.25, -0.75, 0.15, -1.15], arms: [0.55, 0.35, -0.5, 0.6], lean: 0.95, bob: 0 };
    case 'ready': return { legs: [0.6, -0.35, 0.05, -0.75], arms: [0.5, 1.2, 0.2, 1.1], lean: 0.35, bob: 0 };
    case 'set': return { legs: [0.3, -0.15, -0.3, -0.5], arms: [1.0, 2.2, 0.8, 2.1], lean: 0.03, bob: Math.abs(s) * 0.03 };
    case 'hold': return { legs: [0.14, -0.04, -0.14, -0.06], arms: [0.5, 1.9, -0.35, 0.5], lean: 0, bob: s * 0.012 };
    default: return { legs: [0.14, -0.04, -0.14, -0.06], arms: [0.15, 0.4, -0.15, 0.2], lean: 0, bob: s * 0.012 };
  }
}

// Draws one player with their feet at x, y. `s` is the size of one unit; a player is about 2.1 units tall.
// Returns where the front hand is, so a ball can sit in it.
export function figure(c, x, y, s, look, p, face = 1, down = 0) {
  const { skin = SKINS[2], hair = HAIRS[0], style = 0, kit = '#1257a8', trim = '#fff', number = '', helmet = false } = look;
  const skin2 = dark(skin, 0.18), kit2 = dark(kit, 0.28), sleeve = helmet ? kit : skin, sleeve2 = helmet ? kit2 : skin2;
  c.save(); c.translate(x, y); c.scale(s * face, s);
  if (down) { c.translate(0, -0.18 * down); c.rotate(1.45 * down); }
  const hy = -0.92 - p.bob, sy = -1.52 - p.bob, lx = p.lean * 0.65, w = helmet ? 0.27 : 0.21;
  const leg = (i, col, ker, shoe) => {
    const [ex, ey] = limb(c, i ? -0.07 : 0.07, hy, p.legs[i * 2], 0.45, p.legs[i * 2 + 1], 0.42, 0.19, helmet ? light(trim, 0.1) : ker, helmet ? light(trim, 0.1) : col);
    c.fillStyle = shoe; c.beginPath(); c.ellipse(ex + 0.07, ey + 0.02, 0.17, 0.085, 0, 0, TAU); c.fill();
    if (!helmet) limb(c, i ? -0.07 : 0.07, hy, p.legs[i * 2], 0.26, p.legs[i * 2], 0.02, 0.27, ker, ker); // shorts
  };
  leg(1, skin2, kit2, '#2a2430');
  limb(c, lx - 0.06, sy + 0.08, p.arms[2], 0.34, p.arms[3], 0.32, helmet ? 0.17 : 0.14, sleeve2, skin2);
  leg(0, skin, kit, '#fdfbf5');
  // Body: jersey, shadow side, trim
  c.beginPath(); c.moveTo(-0.17, hy + 0.06); c.lineTo(lx - w, sy + 0.04); c.quadraticCurveTo(lx, sy - 0.09, lx + w, sy + 0.04); c.lineTo(0.18, hy + 0.06); c.closePath();
  c.fillStyle = kit; c.fill(); c.save(); c.clip();
  c.fillStyle = kit2; c.fillRect(-0.5, sy - 0.2, 0.36 + lx, 1);
  c.fillStyle = trim; c.fillRect(-0.4, hy - 0.02, 0.8, 0.05); c.restore();
  c.save(); c.translate(lx * 0.6 + 0.03, (hy + sy) / 2 + 0.06); c.scale(face, 1); c.fillStyle = trim; c.font = '700 0.3px Graduate, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(String(number), 0, 0); c.restore();
  // Head
  const hx = lx * 1.25 + 0.02, yy = sy - 0.27;
  c.fillStyle = skin2; c.fillRect(hx - 0.07, yy + 0.1, 0.13, 0.17);
  if (!helmet && style === 3) { c.fillStyle = hair; c.beginPath(); c.ellipse(hx - 0.09, yy + 0.08, 0.2, 0.3, 0.15, 0, TAU); c.fill(); }
  if (!helmet && style === 1) { c.fillStyle = hair; c.beginPath(); c.arc(hx - 0.03, yy - 0.08, 0.31, 0, TAU); c.fill(); }
  c.fillStyle = skin; c.beginPath(); c.ellipse(hx, yy, 0.19, 0.21, 0, 0, TAU); c.fill();
  if (helmet) {
    c.fillStyle = kit; c.beginPath(); c.arc(hx - 0.02, yy - 0.02, 0.26, 0.55, -0.35, false); c.lineTo(hx + 0.05, yy - 0.02); c.closePath(); c.fill();
    c.strokeStyle = trim; c.lineWidth = 0.055; c.beginPath(); c.arc(hx - 0.02, yy - 0.02, 0.25, -2.3, -0.75); c.stroke();
    c.strokeStyle = '#e9e6ee'; c.lineWidth = 0.032; c.beginPath(); c.moveTo(hx + 0.06, yy + 0.06); c.lineTo(hx + 0.27, yy + 0.08); c.lineTo(hx + 0.24, yy + 0.2); c.lineTo(hx + 0.02, yy + 0.19); c.moveTo(hx + 0.26, yy + 0.08); c.lineTo(hx + 0.22, yy - 0.08); c.stroke();
  } else {
    c.fillStyle = hair;
    if (style === 0 || style === 1 || style === 3) { c.beginPath(); c.arc(hx - 0.015, yy - 0.02, 0.215, Math.PI * 0.86, -0.42); c.quadraticCurveTo(hx, yy - 0.1, hx - 0.2, yy + 0.06); c.fill(); }
    if (style === 2) for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(hx - 0.17 + i * 0.065, yy - 0.15 - Math.sin(i / 5 * 3.1) * 0.08, 0.075, 0, TAU); c.fill(); }
    c.fillStyle = skin2; c.beginPath(); c.arc(hx - 0.05, yy + 0.03, 0.045, 0, TAU); c.fill();
    c.fillStyle = '#1b1216'; c.beginPath(); c.ellipse(hx + 0.11, yy - 0.01, 0.022, 0.034, 0, 0, TAU); c.fill();
    c.strokeStyle = '#1b1216'; c.lineWidth = 0.022; c.beginPath(); c.arc(hx + 0.1, yy + 0.07, 0.055, 0.2, 1.7); c.stroke();
  }
  const hand = limb(c, lx + 0.04, sy + 0.08, p.arms[0], 0.34, p.arms[1], 0.32, helmet ? 0.17 : 0.14, sleeve, skin);
  c.restore();
  return { x: x + hand[0] * s * face, y: y + hand[1] * s };
}
export function shadow(c, x, y, s) { c.fillStyle = 'rgba(40,15,20,.26)'; c.beginPath(); c.ellipse(x, y, s * 0.46, s * 0.12, 0, 0, TAU); c.fill(); }
export function basketball(c, x, y, r, spin = 0) {
  c.save(); c.translate(x, y); c.rotate(spin);
  c.fillStyle = '#e2701f'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.strokeStyle = '#4b1d0c'; c.lineWidth = Math.max(1, r * 0.11); c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.moveTo(0, -r); c.lineTo(0, r);
  c.moveTo(-r * 0.72, -r * 0.7); c.quadraticCurveTo(-r * 0.15, 0, -r * 0.72, r * 0.7); c.moveTo(r * 0.72, -r * 0.7); c.quadraticCurveTo(r * 0.15, 0, r * 0.72, r * 0.7); c.stroke(); c.restore();
}
export function football(c, x, y, r, tilt = -0.5) {
  c.save(); c.translate(x, y); c.rotate(tilt);
  c.fillStyle = '#7c3a1c'; c.beginPath(); c.moveTo(-r * 1.6, 0); c.quadraticCurveTo(0, -r * 1.75, r * 1.6, 0); c.quadraticCurveTo(0, r * 1.75, -r * 1.6, 0); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = Math.max(1, r * 0.17); c.beginPath(); c.moveTo(-r * 0.5, -r * 0.2); c.lineTo(r * 0.5, -r * 0.2); for (const i of [-0.35, 0, 0.35]) { c.moveTo(i * r, -r * 0.45); c.lineTo(i * r, 0); } c.stroke(); c.restore();
}

// A crowd in the home colors, drawn once and kept.
const kept = new Map();
export function crowd(c, w, h, color, trim, scroll = 0, size = 13) {
  const key = [Math.ceil(w / 80), Math.ceil(h), color, trim, size].join();
  if (!kept.has(key)) {
    if (kept.size > 6) kept.clear();
    const k = document.createElement('canvas'), W = Math.ceil(w / 80) * 80 + 80; k.width = W; k.height = Math.max(1, Math.ceil(h));
    const g = k.getContext('2d'); let n = 7; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
    g.fillStyle = dark(color, 0.72); g.fillRect(0, 0, W, h);
    const step = size * 1.25;
    for (let y = size * 0.6, row = 0; y < h + size; y += step, row++) {
      const deep = 0.62 - 0.45 * (y / h);
      g.fillStyle = dark(color, 0.62); g.fillRect(0, y + size * 0.55, W, step * 0.3);
      for (let i = 0; i < W / size; i++) {
        if (r() < 0.07) continue;
        const x = i * size + (row % 2) * size / 2, j = (r() - 0.5) * 3, col = [color, color, trim, light(color, 0.3), '#d8d2dd', '#3a3140'][Math.floor(r() * 6)];
        g.fillStyle = dark(col, deep); g.beginPath(); g.arc(x, y + j + size * 0.62, size * 0.46, Math.PI, 0); g.fill();
        g.fillStyle = dark(SKINS[Math.floor(r() * 5)], deep * 0.9); g.beginPath(); g.arc(x, y + j, size * 0.29, 0, TAU); g.fill();
      }
    }
    kept.set(key, k);
  }
  const k = kept.get(key), off = ((scroll % 80) + 80) % 80;
  c.drawImage(k, -off, 0);
}
export function banner(c, text, x, y, size, color = '#fff', back = 'rgba(28,12,22,.82)') {
  c.font = `${size}px Graduate, Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + size * 1.4;
  c.fillStyle = back; c.beginPath(); c.roundRect(x - w / 2, y - size * 0.85, w, size * 1.7, size * 0.3); c.fill();
  c.fillStyle = color; c.fillText(text, x, y + size * 0.05);
}

// Runs whatever scene is set: scene.step(dt, input) then scene.draw(ctx, w, h).
export class Stage {
  constructor(canvas, input) {
    this.canvas = canvas; this.input = input; this.scene = null; this.last = 0;
    this.c = canvas.getContext('2d');
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(canvas); this.size();
    this.raf = requestAnimationFrame(this.tick);
  }
  size() {
    const d = Math.min(2, devicePixelRatio || 1); this.w = this.canvas.clientWidth; this.h = this.canvas.clientHeight; this.d = d;
    this.canvas.width = Math.round(this.w * d); this.canvas.height = Math.round(this.h * d);
    this.paint();
  }
  paint() { if (this.scene && this.w && this.h) { this.c.setTransform(this.d, 0, 0, this.d, 0, 0); this.scene.draw(this.c, this.w, this.h); } }
  tick = now => {
    const dt = Math.min(0.045, (now - this.last) / 1000 || 0); this.last = now;
    if (this.scene) { this.scene.step(dt, this.input); this.input?.clear(); this.paint(); }
    this.raf = requestAnimationFrame(this.tick);
  };
  set(scene) { this.scene = scene; }
  stop() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.scene = null; }
}
