// The 3D side of Coin Cove: islands, characters, movement and camera. Everything is drawn from simple shapes in code.
import * as T from './vendor/three.module.min.js';

const lam = (color, o = {}) => new T.MeshLambertMaterial({ color, ...o });
const CUBE = new T.BoxGeometry(1, 1, 1);
export const FONT = '"Lilita One", "Arial Black", sans-serif';
const WATER = -1.5;

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function fitText(g, text, w, size) { do { g.font = `${size}px ${FONT}`; size -= 4; } while (g.measureText(text).width > w && size > 12); }
export function label(text, { bg = '#fff', ink = '#12324a', size = 1 } = {}) {
  const map = canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 36); g.fill();
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, text, w - 60, 64); g.fillText(text, w / 2, h / 2 + 4);
  });
  const s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, fog: false })); s.scale.set(6 * size, 1.5 * size, 1); return s;
}

// ---- Blocky people
function face(kind) {
  return canvasTexture(128, 128, (g) => {
    g.fillStyle = kind.skin; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#1d2530'; for (const x of [40, 88]) { g.beginPath(); g.ellipse(x, 54, 8, 13, 0, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; for (const x of [43, 91]) { g.beginPath(); g.arc(x, 49, 3.5, 0, 7); g.fill(); }
    g.strokeStyle = '#1d2530'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(64, 72, 20, .35, Math.PI - .35); g.stroke();
    g.fillStyle = 'rgba(255,90,90,.28)'; for (const x of [22, 106]) { g.beginPath(); g.arc(x, 78, 10, 0, 7); g.fill(); }
  });
}
export function person({ skin = '#f2c18d', shirt = 0xff5a4f, pants = 0x2b59c3, hair = 0x5a3420 } = {}) {
  const root = new T.Group(), M = { skin: lam(skin), shirt: lam(shirt), pants: lam(pants), hair: lam(hair) };
  const part = (m, w, h, d, x, y, z, up = root) => { const b = new T.Mesh(CUBE, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = true; up.add(b); return b; };
  const limb = (m, tip, x, y, w, h) => { const g = new T.Group(); g.position.set(x, y, 0); part(m, w, h, w, 0, -h / 2, 0, g); part(tip, w + .04, .24, w + .04, 0, -h + .12, 0, g); root.add(g); return g; };
  const shoe = lam(0xffffff);
  const legs = [limb(M.pants, shoe, -.24, .9, .42, .9), limb(M.pants, shoe, .24, .9, .42, .9)];
  part(M.shirt, 1, .95, .55, 0, 1.37, 0);
  const arms = [limb(M.shirt, M.skin, -.68, 1.8, .34, .95), limb(M.shirt, M.skin, .68, 1.8, .34, .95)];
  const f = lam(0xffffff, { map: face({ skin }) });
  const head = new T.Mesh(CUBE, [M.skin, M.skin, M.hair, M.skin, f, M.hair]); head.scale.set(.86, .82, .82); head.position.set(0, 2.26, 0); head.castShadow = true; root.add(head);
  part(M.hair, .92, .22, .88, 0, 2.66, 0);
  const hat = new T.Group(); hat.position.y = 2.74; root.add(hat);
  return { root, legs, arms, hat, M, part, phase: Math.random() * 6 };
}
export function wearHat(p, kind) {
  p.hat.clear(); const m = c => lam(c), box = (c, w, h, d, x, y, z) => p.part(m(c), w, h, d, x, y, z, p.hat);
  if (kind === 'cap') { box(0x1fb6d9, .96, .34, .92, 0, .14, 0); box(0x1487a3, .8, .08, .5, 0, .02, .65); }
  if (kind === 'wizard') { box(0x6b3fd4, 1.4, .1, 1.4, 0, .02, 0); box(0x6b3fd4, .9, .4, .9, 0, .25, 0); box(0x7e55e0, .6, .4, .6, 0, .62, 0); box(0x9370f0, .3, .4, .3, 0, 1, 0); box(0xffd60a, .92, .12, .92, 0, .14, 0); }
  if (kind === 'crown') { box(0xffc300, .98, .26, .94, 0, .1, 0); for (const x of [-.4, 0, .4]) for (const z of [-.38, .38]) box(0xffc300, .18, .3, .18, x, .34, z); box(0xe5383b, .16, .16, .06, 0, .12, .48); }
}
export function animate(p, dt, speed, air) {
  p.phase += dt * Math.min(speed, 12) * 1.25; const s = air ? .7 : Math.sin(p.phase) * Math.min(1, speed / 6) * .95;
  p.legs[0].rotation.x = s; p.legs[1].rotation.x = -s;
  p.arms[0].rotation.x = air ? -2.6 : -s; p.arms[1].rotation.x = air ? -2.6 : s;
}

export function createWorld(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.fog = new T.Fog(0xbdeaff, 60, 210);
  const camera = new T.PerspectiveCamera(60, 1, .1, 500);
  scene.add(new T.HemisphereLight(0xe3f6ff, 0xc9b48a, 2));
  const sun = new T.DirectionalLight(0xfff0d0, 2.4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 130 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
  scene.add(sun, sun.target);
  const sky = new T.Mesh(new T.SphereGeometry(300, 24, 12), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, map: canvasTexture(4, 256, (g) => {
    const f = g.createLinearGradient(0, 0, 0, 256); f.addColorStop(0, '#1b8fe6'); f.addColorStop(.32, '#5cc0f7'); f.addColorStop(.5, '#d6f4ff'); f.addColorStop(1, '#bdeaff'); g.fillStyle = f; g.fillRect(0, 0, 4, 256);
  }) })); scene.add(sky);

  // Still boxes are drawn together in one go, which keeps phones fast.
  const still = [], solids = [];
  const box = (x, y, z, w, h, d, color, ry = 0) => { still.push([x, y, z, w, h, d, color, ry]); };
  const solid = (x, top, z, w, h, d, extra = {}) => { const s = { x, y: top - h / 2, z, w, h, d, ...extra }; solids.push(s); return s; };
  const block = (x, top, z, w, h, d, color) => { box(x, top - h / 2, z, w, h, d, color); return solid(x, top, z, w, h, d); };
  const mesh = (x, y, z, w, h, d, m, up = scene) => { const b = new T.Mesh(CUBE, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; up.add(b); return b; };

  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function island(cx, cz, w, d, c1, c2) {
    box(cx, WATER + .03, cz, w + 7, .1, d + 7, 0xd8fbff);             // foam
    block(cx, -.45, cz, w + 4, 3, d + 4, 0xf6dfa0); block(cx, 0, cz, w, 3, d, 0xb98a55);
    for (let x = 0; x < w; x += 4) for (let z = 0; z < d; z += 4) box(cx - w / 2 + x + 2, -.17, cz - d / 2 + z + 2, 4, .36, 4, (x + z) / 4 % 2 ? c1 : c2);
    for (let i = 0; i < w * d / 26; i++) { // tufts and flowers
      const x = cx + (rnd() - .5) * (w - 2), z = cz + (rnd() - .5) * (d - 2), fl = rnd() < .35;
      box(x, .14, z, .1, .28, .1, 0x3f9b3a); box(x, .32, z, fl ? .3 : .16, fl ? .16 : .3, fl ? .3 : .16, fl ? [0xff6fae, 0xffffff, 0xffe14d][i % 3] : 0x55b848, .6);
    }
  }
  const G1 = 0x6fd04f, G2 = 0x62c244;
  island(-12, 2, 64, 32, G1, G2); island(56, -4, 40, 32, 0x8ed64c, 0x7fc93f); island(56, -46, 40, 20, 0xffe39a, 0xfad983); island(-32, 50, 20, 16, 0xffe39a, 0xfad983); island(12, -46, 16, 20, 0xc9b6f2, 0xb9a3ec);

  // Bridge ends and invisible walls that stop anyone skipping a bridge.
  const bridges = [
    { x: 28, z: 0, axis: 'x', from: 23, to: 33, cost: 1500, stand: [20.5, 0], wall: [28, 16, 1, 88] },
    { x: 48, z: -28, axis: 'z', from: -23, to: -33, cost: 4000, stand: [48, -20.5], wall: [78, -28, 100, 1] },
    { x: 28, z: -46, axis: 'x', from: 33, to: 23, cost: 8000, stand: [35.5, -46], wall: [28, -59, 1, 62] },
  ];
  for (const b of bridges) {
    const s = Math.sign(b.to - b.from);
    for (const at of [b.from - s * 1.5, b.to + s * 1.5]) {
      const [x, z] = b.axis === 'x' ? [at, b.z] : [b.x, at], [w, d] = b.axis === 'x' ? [3, 5] : [5, 3];
      block(x, 0, z, w, 5, d, 0x9aa7b4);
      for (const k of [-1, 1]) { const px = x + (b.axis === 'z' ? k * 2.2 : 0), pz = z + (b.axis === 'x' ? k * 2.2 : 0); block(px, 1.8, pz, .6, 1.8, .6, 0x7b8794); box(px, 2, pz, .8, .4, .8, 0xffc93c); }
    }
    b.block = solid(b.wall[0], 40, b.wall[1], b.wall[2], 60, b.wall[3]);
    b.group = new T.Group(); scene.add(b.group);
  }
  // Lays planks across a gap. lengths are in the puzzle's units, gap is the full distance.
  function layPlanks(i, lengths, gap, done) {
    const b = bridges[i], dir = Math.sign(b.to - b.from), k = 10 / gap; b.group.clear(); let at = 0;
    lengths.forEach((n, j) => {
      const l = n * k, mid = b.from + dir * (at + l / 2); at += l;
      const m = mesh(b.axis === 'x' ? mid : b.x, -.18, b.axis === 'x' ? b.z : mid, b.axis === 'x' ? l - .08 : 3.6, .36, b.axis === 'x' ? 3.6 : l - .08, lam([0xe08e45, 0xc97532, 0xf0a860][j % 3]), b.group);
      m.userData.drop = 1;
    });
    if (done) {
      for (const k2 of [-1, 1]) b.axis === 'x' ? mesh(28, 1, b.z + k2 * 1.75, 10, .16, .16, lam(0xffffff), b.group) : mesh(b.x + k2 * 1.75, 1, b.z, .16, .16, 10, lam(0xffffff), b.group);
      if (b.block) { solids.splice(solids.indexOf(b.block), 1); b.block = null; b.axis === 'x' ? solid(28, 0, b.z, 10.2, .5, 3.6) : solid(b.x, 0, b.z, 3.6, .5, 10.2); }
    }
  }

  // Trees that grow fruit
  const trees = [];
  function tree(x, z, kind, color) {
    const palm = kind === 'coconut' || kind === 'banana', h = palm ? 4.4 : 2.6;
    if (palm) { for (let i = 0; i < 5; i++) box(x + i * .1, .45 + i * .9, z, .62 - i * .04, .94, .62 - i * .04, i % 2 ? 0xa9713f : 0x94602f); solid(x + .2, h, z, .8, h, .8); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; box(x + .45 + Math.cos(a) * 1.25, h + (i % 2 ? .15 : .35), z - Math.sin(a) * 1.25, 2.3, .16, .75, i % 2 ? 0x2f9e44 : 0x40b556, a); } }
    else { block(x, h, z, .9, h, .9, 0x8a5a33); box(x, 3.6, z, 3.6, 1.9, 3.6, 0x2f9e44); box(x, 4.9, z, 2.5, 1.2, 2.5, 0x43b85a); box(x, 3.2, z, 4, .7, 2.6, 0x38ab4e); box(x, 3.2, z, 2.6, .7, 4, 0x38ab4e); }
    const m = lam(color), spots = [[.7, 1.95, 3.9], [1.95, -.5, 4.1], [-1.95, .4, 3.8], [-.5, -1.95, 4], [-.9, 1.95, 4.2]], fruit = (palm ? [0, 1, 2] : [0, 1, 2, 3, 4]).map(i => { const a = i * 2.1 + .5, r = .75; const f = new T.Mesh(kind === 'banana' ? CUBE : new T.SphereGeometry(.34, 10, 8), m); if (kind === 'banana') f.scale.set(.26, .75, .26); if (palm) f.position.set(x + .4 + Math.cos(a) * r, h - .35, z + Math.sin(a) * r); else f.position.set(x + spots[i][0], spots[i][2], z + spots[i][1]); f.castShadow = true; scene.add(f); return f; });
    trees.push({ x, z, kind, fruit, wait: 0 });
  }
  [[-15, -8], [-9, -9], [-16, -1], [-23, -9], [-41, -10], [-41, 12]].forEach(p => tree(...p, 'apple', 0xe5383b)); [[-15, 9], [-9, 13], [-16.5, 14], [-24, 14]].forEach(p => tree(...p, 'banana', 0xffd60a));
  [[40, -9], [40, 3], [55, 6], [44, 8], [63, -14], [65, 7], [73, -4]].forEach(p => tree(...p, 'mango', 0xff8c1a)); [[56, -5], [56, -14], [41, -16], [73, -16], [73, 8], [-38, 52], [-26, 53]].forEach(p => tree(...p, 'coconut', 0x7f4f24));

  // Fruit stall
  const crateBox = (x, y, z, c) => { box(x, y, z, 1.3, .8, 1, 0xb9763a); box(x, y + .36, z, 1.1, .2, .8, c); };
  box(0, .6, -8, 7, 1.2, 1.4, 0xe9a15b); box(0, 1.24, -8, 7.4, .16, 1.7, 0xffffff); solid(0, 1.3, -8, 7.4, 1.3, 1.6);
  for (const x of [-3.4, 3.4]) for (const z of [-7.4, -11]) block(x, 3.9, z, .3, 3.9, .3, 0xffffff);
  for (let i = 0; i < 8; i++) { box(-3.5 + i, 4.15, -9.2, 1, .2, 4.8, i % 2 ? 0xffffff : 0xff4d4d); box(-3.5 + i, 3.8, -6.85, 1, .6, .16, i % 2 ? 0xffffff : 0xff4d4d); }
  [0xe5383b, 0xffd60a, 0xff8c1a, 0x7f4f24].forEach((c, i) => crateBox(-2.4 + i * 1.6, 1.7, -8, c));
  block(0, 3, -11.4, 7, 3, .3, 0xffd9a0);
  // Crate dock, sticking out over the water
  for (let i = 0; i < 9; i++) box(12, -.12, 18 + i * 1.2 + .6, 6, .24, 1.12, i % 2 ? 0xc98b52 : 0xb97b43); solid(12, 0, 23.4, 6, .4, 11);
  for (const x of [9.2, 14.8]) for (const z of [20, 24, 28]) box(x, -.6, z, .5, 3.4, .5, 0x8a5a33);
  [[10.3, .8, 26.5, 1.6], [12.4, .8, 27, 1.6], [11.2, 2.3, 26.8, 1.4], [14, .7, 25.2, 1.4]].forEach(([x, y, z, s], i) => { block(x, y + s / 2, z, s, s, s, [0xd9964f, 0xc57f3a][i % 2]); box(x, y, z, s + .06, .22, s + .06, 0x8a5a33); });
  // Workshop
  block(13, 4, -9, 8, 4, 6, 0x35b8e0); box(13, 4.3, -9, 9.4, .5, 7.4, 0xffffff); box(13, 5, -9, 7, 1, 5, 0xff5a4f); box(13, 1.4, -5.95, 1.9, 2.8, .2, 0x12627c); for (const x of [10.3, 15.7]) { box(x, 2.2, -5.95, 1.7, 1.5, .2, 0xffffff); box(x, 2.2, -5.85, 1.4, 1.2, .2, 0xa8ecff); }
  // Lemonade lab
  box(48, .6, -48, 5, 1.2, 1.4, 0xffd23f); box(48, 1.24, -48, 5.4, .16, 1.7, 0xffffff); solid(48, 1.3, -48, 5.4, 1.3, 1.7);
  for (const x of [45.6, 50.4]) block(x, 3.7, -49.6, .3, 3.7, .3, 0xffffff); for (let i = 0; i < 6; i++) box(45.5 + i, 3.9, -48.7, 1, .2, 3.4, i % 2 ? 0xffffff : 0xffc300);
  box(47, 1.8, -48, .8, 1, .8, 0xfff27a); box(49, 1.55, -48, .4, .5, .4, 0xfff27a); box(49.7, 1.55, -48, .4, .5, .4, 0xfff27a);
  [[39, -41, 0xff5a4f], [57, -52, 0x35b8e0], [40, -53, 0x8f6bea]].forEach(([x, z, c]) => { block(x, 3, z, .2, 3, .2, 0xffffff); box(x, 3.1, z, 3.4, .2, 3.4, c); box(x, 3.35, z, 2, .3, 2, 0xffffff); box(x + 2.6, .2, z, 1.2, .3, 2.6, c); });
  // Lighthouse on the tower island, and rocks in the sea
  for (let i = 0; i < 6; i++) block(16, 1.8 * (i + 1), -52, 4.2 - i * .4, 1.8, 4.2 - i * .4, i % 2 ? 0xffffff : 0xff4d4d); box(16, 11.6, -52, 1.6, 1.6, 1.6, 0xfff3a0); box(16, 12.6, -52, 2.6, .5, 2.6, 0x3b4a5a);
  for (let i = 0; i < 26; i++) { const x = (rnd() - .5) * 260, z = 78 + rnd() * 60; box(x, WATER + .4, z, 3 + rnd() * 4, 2 + rnd() * 2, 3 + rnd() * 4, 0x8c99a6, rnd() * 3); }

  // Lookout hill, stepping stones to Palm Islet, a windmill and a sandcastle
  [[16, 14], [11, 10], [6.5, 6]].forEach(([w, d], i) => { const top = 1.3 * (i + 1); box(-34, top - .18, 1, w + .1, .4, d + .1, i % 2 ? G2 : 0x7fdc5e); block(-34, top, 1, w, 1.3, d, 0xa9794a); });
  box(-34, 6.2, 1, .2, 4.6, .2, 0xffffff); box(-33, 7.8, 1, 2, 1.2, .12, 0xff4d4d);
  [24.5, 30.5, 36.5].forEach((z, i) => block(-32 + [0, 1.5, 0][i], .2, z, 3.4, 3, 3.2, 0x9aa7b4));
  for (let i = 0; i < 4; i++) block(69, 1.8 * (i + 1), -9, 4.4 - i * .5, 1.8, 4.4 - i * .5, i % 2 ? 0xffffff : 0xffe2b0); box(69, 7.6, -9, 3.4, .8, 3.4, 0xff5a4f); box(69, 1.1, -6.7, 1.2, 2.2, .2, 0x8a5a33);
  const mill = new T.Group(); mill.position.set(69, 6.2, -7); scene.add(mill); for (let i = 0; i < 4; i++) { const a = new T.Group(); a.rotation.z = i * Math.PI / 2; mesh(0, 2.1, 0, .9, 3.6, .12, lam(0xffffff), a); mesh(0, 2, .1, .16, 4, .12, lam(0x8a5a33), a); mill.add(a); } mesh(0, 0, .1, .7, .7, .5, lam(0xffc93c), mill);
  block(69, 1.2, -47, 9, 1.2, 8, 0xf0cd7e); block(69, 2.4, -47.5, 5, 1.2, 4.5, 0xe8c06a); for (const x of [65.4, 72.6]) for (const z of [-50.2, -43.8]) { block(x, 2.7, z, 1.6, 1.5, 1.6, 0xe8c06a); box(x, 3, z, 1.1, .6, 1.1, 0xff8c1a); } box(69, 3.6, -47.5, .14, 2.4, .14, 0xffffff); box(69.6, 4.4, -47.5, 1.2, .7, .1, 0x35b8e0);

  // Coins to grab
  const coins = [], coinGeo = new T.CylinderGeometry(.42, .42, .14, 18).rotateX(Math.PI / 2), coinMat = new T.MeshLambertMaterial({ color: 0xffc300, emissive: 0x7a4f00 });
  const coin = (x, y, z) => { const m = new T.Mesh(coinGeo, coinMat); m.position.set(x, y, z); m.castShadow = true; scene.add(m); coins.push({ m, x, y, z, wait: 0 }); };
  [[4, 5], [6, 7], [8, 9], [-4, 8], [-5, 11], [-6, 2], [16, 5], [17, 9], [17, -2], [-12, 4], [2, 14], [12, 21], [12, 23], [46, -2], [48, 0], [50, 2], [52, -10], [46, -13], [44, -44], [52, -43], [55, -46], [9, -41], [12, -40], [9, -52], [-24, 3], [-27, 12], [-38, -11], [-32, 46], [-29, 49], [-35, 49], [-32, 55], [62, 0], [66, 3], [71, 0], [62, -40], [66, -40], [73, -53]].forEach(([x, z]) => coin(x, 1.1, z));
  [[-36.5, 5, 1], [-34, 5, 3.2], [-31.5, 5, 1], [-34, 5, -1.2], [-40.5, 2.4, 1], [-28, 2.4, 6], [-32, 1.3, 24.5], [-30.5, 1.3, 30.5], [67.5, 3.5, -46], [70.5, 3.5, -46], [66, 2.3, -46]].forEach(c => coin(...c));

  // ---- The crown tower course: heads out over the sea and climbs
  const course = { gates: [], checks: [], movers: [], lava: [] };
  {
    let x = 2, y = 0; const z = -46, C = [0xff7ab6, 0x5cc8ff, 0xffd23f, 0x7ee081];
    const plat = (len, w, gap, dy, color, dz = 0) => { x -= gap; y += dy; const s = block(x - len / 2, y, z + dz, len, 1, w, color); x -= len; return s; };
    const hops = (n, dy) => { for (let i = 0; i < n; i++) { const dz = [0, 2.2, -1.4, 1][i % 4]; plat(3.2, 3.2, 3, dy, C[i % 4], dz); if (i % 2) coin(x + 1.6, y + 1.1, z + dz); } };
    const rest = (gap = 3) => { plat(6, 13, gap, .6, 0xf4f7fb); course.checks.push({ x: x + 3.6, y, z, w: 6, d: 13 }); for (const k of [-6.2, 6.2]) { box(x + 3, y + 1, z + k, .2, 2, .2, 0xffffff); box(x + 2.5, y + 1.7, z + k, 1, .6, .1, 0x2ec27e); } };
    const gate = () => {
      const g = { y, x0: x, pads: [], solved: false }; x -= 3;
      for (const k of [-1, 0, 1]) { const px = x - 1.8, pz = z - k * 4.3; const m = mesh(px, y - .5, pz, 3.6, 1, 3.6, lam(0xffffff)); g.pads.push({ m, x: px, z: pz, s: solid(px, y, pz, 3.6, 1, 3.6), fall: 0 }); }
      x -= 6.6; g.wall = mesh(x + .1, y + 3.5, z, .3, 7, 13, new T.MeshBasicMaterial({ color: 0xffffff })); g.wall.castShadow = false; g.ws = solid(x + .1, y + 12, z, .3, 16, 13); course.gates.push(g); rest(0); y = g.y + .6;
    };
    hops(4, .7); rest(); gate();
    for (let i = 0; i < 2; i++) { x -= 3; y += .5; const m = mesh(x - 2, y - .5, z, 4, 1, 4, lam(0x35b8e0)); course.movers.push({ m, s: solid(x - 2, y, z, 4, 1, 4, { mover: true, dx: 0, dz: 0 }), z, t: i * 2 }); x -= 4; }
    rest(); gate();
    { plat(16, 5, 3, 0, 0xcfd8e3); for (const [dx, dz] of [[10.4, -1.3], [7.6, 1.3], [4.8, -1.3], [2, 1.3]]) { box(x + dx, y + .12, z + dz, 1.5, .3, 2.5, 0xff3b1f); course.lava.push({ x: x + dx, y, z: z + dz, w: 1.5, d: 2.5 }); } }
    rest(); gate(); hops(4, 1.1); rest(); gate();
    plat(10, 13, 0, 0, 0xfff1b8); const cx = x + 4; block(cx, y + 1, z, 3, 1, 3, 0xffffff);
    const cr = person().hat; cr.removeFromParent(); wearHat({ hat: cr, part: (m, w, h, d, a, b, c, up) => mesh(a, b, c, w, h, d, m, up) }, 'crown'); cr.position.set(cx, y + 2.2, z); cr.scale.setScalar(2.2); scene.add(cr);
    course.crown = { m: cr, x: cx, y: y + 1, z };
    for (const k of [-5.5, 5.5]) for (const q of [1, 9]) { box(x + q, y + 2.5, z + k, .5, 5, .5, 0xffc300); box(x + q, y + 5.3, z + k, 1, .7, 1, 0xff4d4d); }
  }

  // Clouds and water
  const clouds = new T.Group(); for (let i = 0; i < 16; i++) { const g = new T.Group(); for (let j = 0; j < 4; j++) { const m = mesh((j - 1.5) * 5, rnd() * 2, rnd() * 4, 8 + rnd() * 4, 3 + rnd() * 3, 6, new T.MeshBasicMaterial({ color: 0xffffff, fog: false }), g); m.castShadow = m.receiveShadow = false; } g.position.set((rnd() - .5) * 380, 42 + rnd() * 22, (rnd() - .5) * 380); clouds.add(g); } scene.add(clouds);
  const wg = new T.PlaneGeometry(640, 640, 56, 56).rotateX(-Math.PI / 2), wp = wg.attributes.position, base = wp.array.slice();
  const water = new T.Mesh(wg, new T.MeshPhongMaterial({ color: 0x18b9d8, flatShading: true, shininess: 60, specular: 0x5599aa })); water.position.set(-20, WATER, -20); scene.add(water);

  const im = new T.InstancedMesh(CUBE, lam(0xffffff), still.length); { const o = new T.Object3D(), c = new T.Color(); still.forEach(([x, y, z, w, h, d, col, ry], i) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.set(w, h, d); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(col)); }); } im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);

  // ---- Player
  const pl = { ...person(), x: 0, y: 0, z: 6, vy: 0, ground: {}, jumps: 0, safe: [0, 0, 6], speed: 0, turn: Math.PI, late: 0 }; scene.add(pl.root);
  const R = .42, H = 2.6, hit = (s, x, y, z) => Math.abs(x - s.x) < s.w / 2 + R && Math.abs(z - s.z) < s.d / 2 + R && y < s.y + s.h / 2 - .001 && y + H > s.y - s.h / 2;
  const view = { yaw: 0, pitch: .42, dist: 11, fixed: null }, eye = new T.Vector3(0, 8, 18), look = new T.Vector3(0, 2, 6);
  function slide(axis, d) {
    if (!d) return; pl[axis] += d;
    for (const s of solids) if (hit(s, pl.x, pl.y, pl.z)) {
      const top = s.y + s.h / 2;
      if (pl.ground && top - pl.y <= .6 && !solids.some(o => o !== s && hit(o, pl.x, top, pl.z))) { pl.y = top; continue; } // walk up small steps
      const half = (axis === 'x' ? s.w : s.d) / 2 + R + .001; pl[axis] = s[axis] + (d > 0 ? -half : half);
    }
  }
  function movePlayer(dt, input, perks) { // returns 'splash', 'jump' or nothing
    let ev; const fx = -Math.sin(view.yaw), fz = -Math.cos(view.yaw); let mx = fx * input.f - fz * input.r, mz = fz * input.f + fx * input.r; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    const v = perks.shoes ? 11.5 : 8.6; pl.speed = Math.min(1, l) * v;
    if (l > .1) { const want = Math.atan2(mx, mz); pl.turn += Math.atan2(Math.sin(want - pl.turn), Math.cos(want - pl.turn)) * Math.min(1, dt * 14); }
    if (pl.ground?.mover) { pl.x += pl.ground.dx; pl.z += pl.ground.dz; }
    slide('x', mx * v * dt); slide('z', mz * v * dt);
    pl.late = pl.ground ? .1 : pl.late - dt;
    if (input.jump) { input.jump = false; if (pl.late > 0) { pl.vy = 15; pl.jumps = 1; pl.late = 0; ev = 'jump'; } else if (perks.boots && pl.jumps < 2) { pl.vy = 13.5; pl.jumps = 2; ev = 'jump'; } }
    pl.vy = Math.max(-34, pl.vy - 40 * dt); const was = pl.y; pl.y += pl.vy * dt; pl.ground = null;
    for (const s of solids) if (hit(s, pl.x, pl.y, pl.z)) { const top = s.y + s.h / 2; if (pl.vy <= 0 && was >= top - .5) { pl.y = top; pl.vy = 0; pl.ground = s; pl.jumps = 0; } else if (pl.vy > 0) { pl.y = s.y - s.h / 2 - H; pl.vy = 0; } }
    if (pl.y < WATER - 1.2) ev = 'splash';
    return ev;
  }
  const respawn = () => { [pl.x, pl.y, pl.z] = pl.safe; pl.vy = 0; pl.y += .1; pl.ground = null; };

  let time = 0;
  function tick(dt) {
    time += dt;
    for (const m of course.movers) { const nz = m.z + Math.sin(time * .9 + m.t) * 4; m.s.dz = nz - m.s.z; m.s.z = nz; m.m.position.z = nz; }
    for (const c of coins) { c.m.visible = c.wait <= 0; c.wait -= dt; c.m.rotation.y = time * 2.5; c.m.position.y = c.y + Math.sin(time * 2 + c.x) * .12; }
    for (const t of trees) { if (t.wait > 0) t.wait -= dt; const k = t.wait > 0 ? 0 : 1; t.fruit.forEach(f => { f.visible = !!k; }); }
    course.crown.m.rotation.y = time; mill.rotation.z = time * .7; clouds.position.x = Math.sin(time * .01) * 40;
    for (let i = 0; i < wp.count; i++) wp.array[i * 3 + 1] = Math.sin(base[i * 3] * .11 + time) * .16 + Math.cos(base[i * 3 + 2] * .13 + time * .8) * .16; wp.needsUpdate = true;
    pl.root.position.set(pl.x, pl.y, pl.z); pl.root.rotation.y = pl.turn; animate(pl, dt, pl.speed, !pl.ground && pl.late <= 0);
    sky.position.set(pl.x, 0, pl.z); sun.position.set(pl.x + 26, pl.y + 46, pl.z + 22); sun.target.position.set(pl.x, pl.y, pl.z);
    let to, at; if (view.fixed) { [to, at] = view.fixed; } else { const cp = Math.cos(view.pitch); at = [pl.x, pl.y + 2.4, pl.z]; to = [at[0] + Math.sin(view.yaw) * cp * view.dist, Math.max(WATER + 1, at[1] + Math.sin(view.pitch) * view.dist), at[2] + Math.cos(view.yaw) * cp * view.dist]; }
    const k = view.fixed ? 1 - Math.exp(-dt * 4) : 1 - Math.exp(-dt * 14); eye.lerp(new T.Vector3(...to), k); look.lerp(new T.Vector3(...at), k); camera.position.copy(eye); camera.lookAt(look);
    renderer.render(scene, camera);
  }
  function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 72 : 60; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize); resize();

  function dressGate(g, puzzle) { // writes the question on the gate and an answer on each pad
    const paint = (m, w, h, draw) => { m.map?.dispose(); m.map = canvasTexture(w, h, draw); m.needsUpdate = true; };
    const blank = new T.MeshBasicMaterial({ color: 0x5b2bd0 }), front = new T.MeshBasicMaterial();
    paint(front, 1024, 552, (c, w, h) => { c.fillStyle = '#5b2bd0'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(40, 60, w - 80, 270, 50); c.fill(); c.fillStyle = '#2b1170'; c.textAlign = 'center'; c.textBaseline = 'middle'; fitText(c, puzzle.q, w - 170, 180); c.fillText(puzzle.q, w / 2, 200); c.fillStyle = '#fff'; c.font = `64px ${FONT}`; c.fillText('Jump on the answer', w / 2, 430); });
    g.wall.material = [front, blank, blank, blank, blank, blank]; g.wall.visible = true;
    if (!solids.includes(g.ws)) solids.push(g.ws); g.solved = false; g.puzzle = puzzle;
    g.pads.forEach((p, i) => { const side = lam(0x8f6bea), top = lam(0xffffff); paint(top, 256, 256, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); c.strokeStyle = '#8f6bea'; c.lineWidth = 20; c.strokeRect(10, 10, 236, 236); c.fillStyle = '#2b1170'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.translate(128, 128); c.rotate(-Math.PI / 2); c.scale(1, 1.25); fitText(c, puzzle.options[i], 200, 120); c.fillText(puzzle.options[i], 0, 6); }); // turned to face a player heading west
      p.m.material = [side, side, top, side, side, side]; p.m.position.y = g.y - .5; p.m.visible = true; p.fall = 0; if (!solids.includes(p.s)) solids.push(p.s); });
  }
  const drop = s => { const i = solids.indexOf(s); if (i >= 0) solids.splice(i, 1); };
  return { T, scene, renderer, camera, view, pl, trees, coins, bridges, course, solids, layPlanks, movePlayer, respawn, tick, dressGate, drop, mesh, lam };
}
