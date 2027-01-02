// The 3D pictures: arenas, stadiums and jointed players, drawn with three.js and copied under each screen's labels.
// Scenes call it fresh every frame: begin(...), put(...) each player, ball(...), camera(...), show(...).
import * as T from './vendor/three.module.min.js';
import { pose, dark, light, SKINS, HAIRS } from './art.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (n, a, b) => Math.max(a, Math.min(b, n));
let R = null, failed = false, scale = 1, slow = 0, seen = 0, env = null, mats = null;
const phone = matchMedia('(pointer: coarse)').matches;
// Gray detail from real photos of wood and grass, blended into the painted floors. Without them the paint still works.
const photo = async src => { try { const i = new Image(); i.src = src; await i.decode(); return i; } catch { return null; } };
const [woodPhoto, grassPhoto] = await Promise.all([photo('photos/wood.jpg'), photo('photos/grass.jpg')]);
export function ready() {
  if (R || failed) return !!R;
  if (!BODY) { failed = true; return false; }
  try {
    R = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.86;
    R.domElement.addEventListener('webglcontextlost', () => { failed = true; R = null; });
    const s = new T.Scene(), box = (x, y, z, w, h, d, c, p) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(p) })); m.position.set(x, y, z); s.add(m); };
    s.background = new T.Color('#2b2733'); for (let i = -2; i < 3; i++) box(i * 4, 7, 0, 1.6, 0.2, 9, '#fff4dc', 9); box(0, -3, 0, 30, 0.2, 30, '#8a5a34', 0.8); box(0, 2, 10, 20, 3, 0.2, '#bcd0ff', 1.2);
    env = new T.PMREMGenerator(R).fromScene(s, 0.03).texture;
    mats = { body: new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.52, envMapIntensity: 0.5 }), shell: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.15 }) };
  } catch { failed = true; R = null; }
  return !!R;
}

// ---------- Geometry helpers
const M = (x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(sx, sy, sz));
// Joins shapes into one mesh, each with its own color
function join(parts) {
  const pos = [], nor = [], col = [], idx = [];
  for (const [g, c, m] of parts) {
    const q = g.clone(); if (m) q.applyMatrix4(m); const k = new T.Color(c), base = pos.length / 3, P = q.attributes.position, N = q.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(k.r, k.g, k.b); }
    if (q.index) for (const i of q.index.array) idx.push(base + i); else for (let i = 0; i < P.count; i++) idx.push(base + i);
    q.dispose();
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
// A limb hanging down from the origin; `r` lists its thickness from top to bottom
function limb(len, r, seg = 14) {
  const p = [], n = r.length - 1, a = r[0], b = r[n];
  for (let i = 4; i > 0; i--) p.push(new T.Vector2(b * Math.cos(i * Math.PI / 8), -len - b * Math.sin(i * Math.PI / 8)));
  const c = new T.CatmullRomCurve3(r.map((v, i) => V(v, -len * i / n, 0))); for (let i = 10; i >= 0; i--) { const q = c.getPoint(i / 10); p.push(new T.Vector2(q.x, q.y)); }
  for (let i = 1; i <= 4; i++) p.push(new T.Vector2(a * Math.cos(i * Math.PI / 8), a * Math.sin(i * Math.PI / 8)));
  p[0].x = p[p.length - 1].x = 0.0001; return new T.LatheGeometry(p, seg);
}
// Pushes cloth in and out so it hangs in folds, more toward the hem
function folds(g, amount, waves) {
  const P = g.attributes.position; g.computeBoundingBox(); const top = g.boundingBox.max.y, tall = top - g.boundingBox.min.y;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), d = (top - y) / tall, k = 1 + amount * d * (Math.sin(a * waves + y * 5) * 0.65 + Math.sin(a * (waves - 3) - y * 11) * 0.35); P.setXYZ(i, x * k, y, z * k); }
  g.computeVertexNormals(); return g;
}
const ball = new T.SphereGeometry(1, 20, 14), small = new T.SphereGeometry(1, 10, 8);
const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); return t; };
// Height map for the jersey: soft creases plus a fine weave
let weave; const creases = () => { if (weave) return weave; weave = canvas(512, 512, (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); let n = 3; const r = () => (n = (n * 16807) % 2147483647) / 2147483647; c.lineCap = 'round'; for (let i = 0; i < 60; i++) { const x = r() * w, y = h * 0.3 + r() * h * 0.7, l = 40 + r() * 110, s = (r() - 0.5) * 70, up = i % 2; for (let j = 7; j > 0; j--) { c.strokeStyle = up ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.05)'; c.lineWidth = j * 5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + s, y - l / 2, x + s * 0.3, y - l); c.stroke(); } } c.fillStyle = 'rgba(0,0,0,.09)'; for (let y = 0; y < h; y += 4) for (let x = (y / 4 % 2) * 2; x < w; x += 4) c.fillRect(x, y, 2, 2); }); weave.colorSpace = T.NoColorSpace; return weave; };
const FONT = 'Graduate, Georgia, serif';

function jersey(look) {
  return canvas(1024, 512, (c, w, h) => {
    const { kit, trim, number, helmet, shirt } = look;
    c.fillStyle = kit; c.fillRect(0, 0, w, h);
    if (shirt === 'ref') { c.fillStyle = '#f3f1ec'; c.fillRect(0, 0, w, h); c.fillStyle = '#17141c'; for (let i = 0; i < w; i += 64) c.fillRect(i, 0, 32, h); return; }
    if (shirt === 'suit') { c.fillStyle = '#f5f2ea'; c.beginPath(); c.moveTo(w / 4 - 46, 60); c.lineTo(w / 4 + 46, 60); c.lineTo(w / 4, 330); c.fill(); c.fillStyle = trim; c.fillRect(w / 4 - 9, 70, 18, 200); return; }
    for (const u of [0, 0.5, 1]) { c.fillStyle = dark(kit, 0.3); c.fillRect(u * w - 74, 0, 148, h); c.fillStyle = trim; c.fillRect(u * w - 76, 0, 9, h); c.fillRect(u * w + 67, 0, 9, h); } // side panels
    c.fillStyle = 'rgba(0,0,0,.05)'; for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 4; x < w; x += 8) c.fillRect(x, y, 3, 3); // mesh
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const u of [0.25, 0.75]) { c.font = `${helmet ? 225 : 205}px ${FONT}`; c.lineWidth = 16; c.strokeStyle = dark(kit, 0.45); c.strokeText(number, u * w, h * 0.55); c.fillStyle = trim; c.fillText(number, u * w, h * 0.55); }
    c.fillStyle = trim; c.fillRect(0, h - 22, w, 10);
  });
}

// ---------- Players: one real body with 22 joints, dressed for each sport. Local +x is forward, +z is their right.
// models/body.js holds the body and a recorded dribble; rest positions are in meters, arms straight out to the sides.
const TALL = 1.1, FLOOR = 0.087; // game units per meter, height of the ankle
const BODY = await (async () => {
  try {
    const b = Uint8Array.from(atob((await import('./models/body.js')).default), c => c.charCodeAt(0)).buffer, n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let at = 4 + n;
    const take = (A, k) => { const a = new A(b, at, k); at += Math.ceil(a.byteLength / 4) * 4; return a; };
    const P = take(Int16Array, h.n * 3), N = take(Int8Array, h.n * 3), I = take(Uint8Array, h.n * 4), S = take(Uint8Array, h.n * 4), X = take(Uint16Array, h.tris * 3), Q = take(Int16Array, h.frames * h.bones.length * 4);
    const swap = (a, k) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { o[i] = a[i + 2] * k; o[i + 1] = a[i + 1] * k; o[i + 2] = -a[i] * k; } return o; }; // turn to face +x
    const clip = Array.from({ length: h.frames }, (_, f) => h.bones.map((_, i) => { const o = (f * h.bones.length + i) * 4; return new T.Quaternion(Q[o + 2], Q[o + 1], -Q[o], Q[o + 3]).normalize(); }));
    return { ...h, pos: swap(P, 1 / 16000), nor: swap(N, 1 / 127), si: I, sw: S, idx: X, clip, at: h.rest.map(r => V(r[2], r[1], -r[0])), id: Object.fromEntries(h.bones.map((k, i) => [k, i])) };
  } catch { return null; }
})();
const Rx = a => new T.Quaternion().setFromAxisAngle(V(1, 0, 0), a), Rz = a => new T.Quaternion().setFromAxisAngle(V(0, 0, 1), a), Ry = a => new T.Quaternion().setFromAxisAngle(V(0, 1, 0), a);
const SIDES = ['Right', 'Left'];
// Joins colored shapes, each following one joint (or a mix of joints chosen by `w`)
function wear(parts, skinFn, hidden) {
  const g = join(parts.map(p => p.slice(0, 3))), n = g.attributes.position.count, extra = skinFn ? BODY.n : 0, P = g.attributes.position, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); let v = 0;
  for (const [q, , , bone, w] of parts) for (let e = v + q.attributes.position.count; v < e; v++) { const m = w ? w(P.getX(v), P.getY(v), P.getZ(v)) : [[bone, 1]]; m.forEach(([b, k], c) => { si[v * 4 + c] = BODY.id[b]; sw[v * 4 + c] = k; }); }
  if (!skinFn) { g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); return g; }
  // the body itself, painted and padded by skinFn
  const cat = (a, b) => { const o = new a.constructor(a.length + b.length); o.set(a); o.set(b, a.length); return o; }, pos = BODY.pos.slice(), col = new Float32Array(extra * 3), k = new T.Color();
  for (let i = 0; i < extra; i++) { const [c, fat = 0] = skinFn(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], BODY.si[i * 4]); k.set(c); col.set([k.r, k.g, k.b], i * 3); if (fat) for (let j = 0; j < 3; j++) pos[i * 3 + j] += BODY.nor[i * 3 + j] * fat; }
  const o = new T.BufferGeometry(), set = (name, a, s) => o.setAttribute(name, new T.BufferAttribute(a, s));
  set('position', cat(P.array, pos), 3); set('normal', cat(g.attributes.normal.array, BODY.nor), 3); set('color', cat(g.attributes.color.array, col), 3); set('skinIndex', cat(si, new Uint16Array(BODY.si)), 4); set('skinWeight', cat(sw, Float32Array.from(BODY.sw, x => x / 255)), 4);
  const X = [...g.index.array], B = BODY.pos; for (let i = 0; i < BODY.idx.length; i += 3) { const [a, b, c] = BODY.idx.subarray(i, i + 3); if (!hidden((B[a * 3 + 1] + B[b * 3 + 1] + B[c * 3 + 1]) / 3, Math.abs(B[a * 3 + 2] + B[b * 3 + 2] + B[c * 3 + 2]) / 3)) X.push(a + n, b + n, c + n); } // skin under clothes is left out
  o.setIndex(X); g.dispose(); return o;
}
// Cloth on the trunk bends with the spine
const trunk = (x, y) => { const s = [['Hips', 1.02], ['Spine', 1.13], ['Spine1', 1.24], ['Spine2', 1.35]]; for (let i = 0; i < 3; i++) if (y < s[i + 1][1]) { const k = clamp((y - s[i][1]) / (s[i + 1][1] - s[i][1]), 0, 1); return [[s[i][0], 1 - k], [s[i + 1][0], k]]; } return [['Spine2', 1]]; };
class Player {
  constructor(look) {
    this.g = new T.Group(); this.body = new T.Group(); this.g.add(this.body); this.own = []; this.q = null; this.clock = Math.random() * BODY.time;
    this.bones = BODY.bones.map((name, i) => { const b = new T.Bone(), p = BODY.parents[i]; b.position.copy(BODY.at[i]); if (p >= 0) b.position.sub(BODY.at[p]); return b; });
    this.bones.forEach((b, i) => { const p = BODY.parents[i]; if (p >= 0) this.bones[p].add(b); }); this.rig = new T.Group(); this.rig.scale.setScalar(TALL); this.rig.add(this.bones[0]); this.body.add(this.rig);
    this.skel = new T.Skeleton(this.bones, BODY.at.map(p => new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
    const add = (g, m) => { const k = new T.SkinnedMesh(g, m); k.bind(this.skel, new T.Matrix4()); k.castShadow = k.receiveShadow = true; k.frustumCulled = false; this.rig.add(k); this.own.push(g); };
    const { skin = SKINS[2], hair = HAIRS[0], style = 0, kit = '#1257a8', trim = '#fff', helmet: hm = false, shirt } = look, suit = !!shirt, hoop = !hm && !suit;
    const shoe = hm ? '#1b1920' : suit ? '#16131a' : '#f7f5f0', legs = suit ? '#1d1a24' : hm ? light(trim, 0.15) : skin, skinD = dark(skin, 0.12), sock = hm ? kit : '#fbfaf5';
    // Shirt: a cloth tube with the number wrapped round it
    const prof = hm ? [[0.155, 0.95], [0.16, 1.05], [0.185, 1.2], [0.215, 1.34], [0.205, 1.44], [0.12, 1.52], [0.05, 1.535]] : [[0.165, 0.93], [0.158, 1.03], [0.158, 1.12], [0.172, 1.25], [0.176, 1.36], [0.15, 1.44], [0.085, 1.495], [0.055, 1.5]];
    const curve = new T.CatmullRomCurve3(prof.map(p => V(p[0], p[1], 0)), false, 'catmullrom', 0.4), tg = new T.LatheGeometry(curve.getPoints(30).map(p => new T.Vector2(p.x, p.y)), 40); tg.scale(0.7, 1, hm ? 1.08 : 1);
    { const P = tg.attributes.position, U = tg.attributes.uv, si = new Uint16Array(P.count * 4), sw = new Float32Array(P.count * 4);
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), a = Math.atan2(P.getZ(i), P.getX(i)), f = hm ? 0 : 0.028 * clamp((1.3 - y) / 0.35, 0, 1) * Math.sin(a * 7 + y * 9); P.setX(i, P.getX(i) * (1 + f) - 0.012); P.setZ(i, P.getZ(i) * (1 + f)); U.setY(i, clamp((y - 0.93) / 0.57, 0, 1)); trunk(0, y).forEach(([b, k], c) => { si[i * 4 + c] = BODY.id[b]; sw[i * 4 + c] = k; }); }
      tg.computeVertexNormals(); { const N = tg.attributes.normal, rows = 31; for (let j = 0; j < rows; j++) for (const a of ['X', 'Y', 'Z']) { const v = (N['get' + a](j) + N['get' + a](40 * rows + j)) / 2; N['set' + a](j, v); N['set' + a](40 * rows + j, v); } } // hide the seam
      tg.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); tg.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); }
    this.tex = jersey(look); this.mat = new T.MeshStandardMaterial({ map: this.tex, bumpMap: creases(), bumpScale: 2.2, roughness: 0.78, envMapIntensity: 0.4, side: T.DoubleSide }); add(tg, this.mat);
    // Head, built round y 0.775 and then moved onto the neck
    const p = [], y = 0.775, at = m => M(0.004, 1.695, 0, hm ? 0.8 : 0.755).multiply(M(0, -y, 0)).multiply(m);
    for (const z of [-1, 1]) { const E = (r, c, x, q, s) => p.push([small, c, M(x, q, z * r, ...s), 'Head']); // the skull and face are part of the body model; these are the eyes and brows
      E(0.031, '#efe9e2', 0.0745, 1.708, [0.0125, 0.0105, 0.0135]); E(0.0305, '#3b2416', 0.0835, 1.708, [0.0045, 0.0058, 0.0058]); E(0.0305, '#0c0808', 0.0868, 1.708, [0.002, 0.003, 0.003]); E(0.031, skinD, 0.0775, 1.7155, [0.0125, 0.006, 0.0165]); p.push([small, hair, M(0.0895, 1.7345, z * 0.03, 0.006, 0.0042, 0.018, z * 0.14, z * 0.25, 0), 'Head']); }
    if (!hm) {
      const hairy = (g, c, m) => p.push([g, c, m, 'Head']), cap = (sx, sy, sz, dy = 0, dx = 0) => hairy(new T.SphereGeometry(1, 24, 14, 0, 6.2832, 0, 1.5), hair, M(-0.014 + dx, 1.725 + dy, 0, sx, sy, sz, 0, 0, 0.4));
      if (style === 0) cap(0.104, 0.106, 0.083);
      if (style === 1) hairy(ball, hair, M(-0.042, 1.768, 0, 0.13, 0.128, 0.136));
      if (style === 2) { cap(0.103, 0.104, 0.082); for (let i = 0; i < 34; i++) { const a = i * 2.4, q = 0.0145 * Math.sqrt(i); hairy(small, i % 3 ? hair : light(hair, 0.1), M(-0.016 + Math.cos(a) * q * 1.1, 1.827 - q * q * 4, Math.sin(a) * q * 0.9, 0.022)); } }
      if (style === 3) { cap(0.108, 0.112, 0.09); hairy(ball, hair, M(-0.068, 1.66, 0, 0.05, 0.13, 0.085)); }
      if (hoop && look.band) hairy(new T.TorusGeometry(0.093, 0.0095, 8, 30), trim, M(-0.008, 1.757, 0, 1.06, 0.86, 1.7, Math.PI / 2, 0.1));
      if (hoop) p.push([new T.TorusGeometry(0.072, 0.009, 8, 24), trim, M(-0.02, 1.498, 0, 0.85, 1, 1, Math.PI / 2), 'Spine2']);
    } else {
      const S = [], bar = pts => S.push([new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), 12, 0.0095, 6), '#e6e3ea', at(M()), 'Head']);
      S.push([new T.SphereGeometry(0.193, 28, 18, Math.PI * 0.27 + Math.PI, Math.PI * 1.46, 0, 2.25), kit, at(M(-0.012, y + 0.025, 0, 1.05, 1.02, 0.95)), 'Head'], [new T.SphereGeometry(0.193, 28, 10, 0, Math.PI * 2, 0, 1.12), kit, at(M(-0.012, y + 0.025, 0, 1.05, 1.02, 0.95)), 'Head'], [new T.TorusGeometry(0.197, 0.024, 6, 22, 2.5), trim, at(M(-0.012, y + 0.023, 0, 1.05, 1.02, 0.5, 0, 0, 0.45)), 'Head']);
      for (const dy of [-0.045, -0.105]) bar([[0.03, y + dy, -0.175], [0.17, y + dy, -0.115], [0.225, y + dy, 0], [0.17, y + dy, 0.115], [0.03, y + dy, 0.175]]);
      for (const z of [-0.06, 0.06]) bar([[0.185, y + 0.06, z * 1.5], [0.215, y - 0.03, z], [0.205, y - 0.12, z]]);
      add(wear(S), mats.shell);
    }
    // Shorts, pads, socks and shoes
    p.push([ball, hoop ? kit : legs, M(-0.01, 0.945, 0, 0.106, 0.095, 0.152), 'Hips']); p.push([new T.CylinderGeometry(0.172, 0.176, hoop ? 0.032 : 0.05, 36, 1, true), hoop ? trim : suit ? '#17141c' : kit, M(-0.012, hoop ? 0.99 : 0.965, 0, 0.76, 1, 1.02), 'Hips']);
    SIDES.forEach((S, i) => {
      const z = i ? -1 : 1, hip = (x, y) => { const k = clamp((1.0 - y) / 0.14, 0.25, 1); return [['Hips', 1 - k], [S + 'UpLeg', k]]; };
      if (hoop) p.push([folds(new T.CylinderGeometry(0.098, 0.128, 0.4, 36, 10, true), 0.075, 9), kit, M(0, 0.79, z * 0.082, 1.02, 1, 0.94), '', hip], [folds(new T.CylinderGeometry(0.127, 0.1285, 0.02, 36, 1, true), 0.1, 9), trim, M(0, 0.592, z * 0.082, 1.03, 1, 0.95), S + 'UpLeg']);
      if (hm) p.push([ball, kit, M(-0.03, 1.455, z * 0.185, 0.115, 0.075, 0.1), '', () => [['Spine2', 0.5], [S + 'Arm', 0.5]]], [ball, trim, M(-0.03, 1.47, z * 0.21, 0.08, 0.063, 0.062), '', () => [['Spine2', 0.45], [S + 'Arm', 0.55]]], [new T.CylinderGeometry(0.062, 0.062, 0.02, 20, 1, true), trim, M(-0.055, 1.44, z * 0.345, 1, 1, 1, Math.PI / 2), S + 'Arm'], [new T.CylinderGeometry(0.063, 0.06, 0.03, 20), trim, M(0.002, 0.475, z * 0.082), S + 'Leg'], [new T.CylinderGeometry(0.033, 0.034, 0.03, 16), kit, M(-0.055, 1.441, z * 0.692, 1, 1, 1, Math.PI / 2), S + 'ForeArm'], [ball, dark(legs, 0.07), M(0.035, 0.545, z * 0.082, 0.05, 0.07, 0.056), S + 'Leg']);
      if (hoop) p.push([new T.CylinderGeometry(0.049, 0.045, 0.02, 18), trim, M(-0.02, 0.235, z * 0.082), S + 'Leg']);
      if (!suit) p.push([limb(0.15, hm ? [0.052, 0.046] : [0.048, 0.043]), sock, M(-0.022, 0.225, z * 0.082), S + 'Leg']);
      if (hoop && look.band && !i) p.push([new T.CylinderGeometry(0.036, 0.034, 0.045, 16), trim, M(-0.055, 1.441, z * 0.665, 1, 1, 1, Math.PI / 2), S + 'ForeArm']);
      const f = (x, y, w, m, c, b = 'Foot') => p.push([b === 'box' ? new T.BoxGeometry(1, 1, 1) : ball, c, M(x, y, z * 0.082, ...m, 0, 0, w), S + 'Foot']);
      f(-0.02, 0.085, 0, [0.058, 0.066, 0.045], shoe); f(0.045, 0.05, -0.18, [0.105, 0.042, 0.046], shoe); f(0.11, 0.036, 0, [0.062, 0.031, 0.044], shoe); p.push([new T.CapsuleGeometry(0.044, 0.165, 4, 14), hm ? '#dcd8e0' : suit ? shoe : '#ffffff', M(0.045, 0.014, z * 0.082, 1, 1, 0.34, Math.PI / 2, 0, Math.PI / 2), S + 'Foot']); if (!suit) f(0.035, 0.066, -0.5, [0.075, 0.02, 0.094], kit, 'box');
    });
    const sleeve = suit ? 0.69 : 0.34, paint = (x, y, z) => { const a = Math.abs(z);
      if (y > 1.478 && a < 0.12) return Math.abs(y - 1.656) < 0.0115 && a < 0.023 && x > 0.082 ? [dark(skin, 0.22)] : [skin];
      if (hoop && y > 1.1 && a < (y < 1.32 ? 0.165 : 0.165 - (y - 1.32) * 0.36)) return [kit, 0.009]; // the straps of the jersey
      if (y > 1.3 && a > 0.12) return hoop ? [skin] : a < sleeve ? [shirt === 'ref' ? (Math.floor(a * 26) % 2 ? '#17141c' : '#f3f1ec') : kit, hm ? 0.014 : 0.008] : hm && a > 0.7 ? [trim, 0.002] : [skin];
      if (y > 1.05) return [skin]; if (hoop) return [y < 0.23 ? sock : skin]; return suit ? [legs, 0.014] : y < 0.47 ? [kit, 0.003] : [legs, 0.006]; };
    add(wear(p, paint, (y, a) => a < 0.6 && ((y > 1 && y < 1.33 && a < 0.16) || (y >= 1.33 && y < 1.478 && a < (hoop ? 0.09 : 0.15)) || (hoop && y > 0.68 && y < 1.2))), mats.body);
  }
  // Where every joint should point, from one of the drawn poses
  aim(name, ph, spread) {
    const p = pose(name, ph), run = name === 'run' || name === 'carry', W = [], id = BODY.id, set = (k, q) => { W[id[k]] = q; }, twist = run ? Math.sin(ph) * 0.16 : 0, air = run || name === 'jump' || name === 'dunk' || name === 'shoot' || name === 'follow';
    set('Hips', Ry(-twist * 0.6).multiply(Rz(-p.lean * 0.25))); [['Spine', 0.5], ['Spine1', 0.75], ['Spine2', 1]].forEach(([k, f]) => set(k, Ry(twist * f).multiply(Rz(-p.lean * f)))); set('Neck', Rz(-p.lean * 0.7)); set('Head', Rz(-p.lean * 0.35));
    SIDES.forEach((S, i) => {
      const o = i ? 1 : -1, th = p.legs[i * 2], sh = p.legs[i * 2 + 1], hip = Rx(-o * spread * 0.22).multiply(Rz(th)), rest = Rx(-o * Math.PI / 2); set(S + 'UpLeg', hip); set(S + 'Leg', hip.clone().multiply(Rz(sh - th))); set(S + 'Foot', Rz(air ? sh * 0.75 : Math.min(0, sh + 0.45) * 0.6)); set(S + 'ToeBase', W[id[S + 'Foot']]);
      const up = p.arms[i * 2], lift = clamp((up - 1.6) / 1.2, 0, 1), arm = Ry(twist).multiply(Rx(o * (0.1 + spread))).multiply(Rz(up)); set(S + 'Shoulder', W[id.Spine2].clone().multiply(Rx(o * lift * 0.35))); set(S + 'Arm', arm.clone().multiply(rest)); const fore = arm.multiply(Rz(p.arms[i * 2 + 1] - up)); set(S + 'ForeArm', fore.clone().multiply(rest)); set(S + 'Hand', fore.multiply(Rz(name === 'follow' && !i ? 1 : name === 'shoot' ? -0.5 : 0.12)).multiply(rest));
    });
    return W;
  }
  set(name, ph, dt, spread, moving = false) {
    let W, quick = name === 'run' || name === 'carry'; this.off = null;
    if (name === 'dribble') { // the recorded one; on the move the legs run underneath it
      this.clock = (this.clock + dt * (moving ? 1.3 : 1)) % BODY.time; const f = this.clock / BODY.time * BODY.frames, a = Math.floor(f) % BODY.frames, A = BODY.clip[a], B = BODY.clip[(a + 1) % BODY.frames]; W = A.map((q, i) => q.clone().slerp(B[i], f - Math.floor(f))); quick = true;
      if (moving) { const L = this.aim('run', ph, 0.08), low = [BODY.id.Hips, ...BODY.bones.map((k, i) => /Leg|Foot|Toe/.test(k) ? i : -1).filter(i => i >= 0)]; low.forEach(i => { W[i] = L[i]; }); W[BODY.id.Spine].slerp(L[BODY.id.Spine], 0.5); }
      for (const [s, e] of BODY.bounce) for (const c of [this.clock, this.clock + BODY.time]) if (c >= s && c <= e) this.off = Math.abs(1 - 2 * (c - s) / (e - s));
    } else W = this.aim(name, ph, spread);
    const k = this.q ? 1 - Math.exp(-dt * (quick ? 28 : 14)) : 1; this.q ??= this.bones.map(() => new T.Quaternion());
    this.bones.forEach((b, i) => { const p = BODY.parents[i], q = p < 0 ? W[i].clone() : W[p].clone().invert().multiply(W[i]); this.q[i].slerp(q, k); b.quaternion.copy(this.q[i]); });
    // Stand on whichever foot is lowest
    this.rig.position.y = 0; this.rig.updateMatrixWorld(true); const h = this.bones.map(b => b), id = BODY.id, inv = this.rig.matrixWorld.clone().invert(); let low = 9;
    for (const S of SIDES) { const a = h[id[S + 'Foot']].getWorldPosition(V()).applyMatrix4(inv), t = h[id[S + 'ToeBase']].getWorldPosition(V()).applyMatrix4(inv); low = Math.min(low, a.y - FLOOR, t.y); }
    this.rig.position.y = -low * TALL;
  }
  hand(i) { return this.bones[BODY.id[SIDES[i] + 'Hand']].localToWorld(V(0.01, -0.02, i ? -0.1 : 0.1)); }
  free() { this.g.removeFromParent(); this.own.forEach(g => g.dispose()); this.skel.dispose(); this.tex.dispose(); this.mat.dispose(); }
}
const SPREAD = { guard: 0.55, block: 0.3, cheer: 0.3, jump: 0.12, shoot: -0.05, run: 0.08, carry: 0.08, idle: 0.06 };

// A seated fan: shoulders, chest and arms, about half of them raised
const fanBody = () => { const g = join([[new T.SphereGeometry(1, phone ? 6 : 8, phone ? 4 : 6), '#fff', M(0, 0.12, 0, 0.23, 0.27, 0.15)], [new T.CylinderGeometry(0.17, 0.2, 0.42, 6, 1, true), '#ddd', M(0, -0.12, 0.02, 1, 1, 0.8)], [new T.CylinderGeometry(0.05, 0.06, 0.4, 4, 1, true), '#eee', M(0.25, 0.02, 0.07, 1, 1, 1, -0.5, 0, 0.25)], [new T.CylinderGeometry(0.05, 0.06, 0.4, 4, 1, true), '#eee', M(-0.25, 0.02, 0.07, 1, 1, 1, -0.5, 0, -0.25)]]); g.deleteAttribute('color'); return g; };
// ---------- Crowd: thousands of small people, drawn in two swaying halves
function crowd(world, seats, color, trim) {
  const body = fanBody(), head = new T.SphereGeometry(0.15, phone ? 6 : 8, phone ? 4 : 6), mat = new T.MeshLambertMaterial(), o = new T.Object3D(), k = new T.Color(); let n = 11; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const tones = [color, color, color, trim, light(color, 0.35), '#e9e4ee', '#4a4152', '#8b8494'], halves = [[], []]; seats.forEach(s => { if (r() < 0.93) halves[r() < 0.5 ? 0 : 1].push(s); });
  world.fans = halves.map(list => {
    const g = new T.Group(), b = new T.InstancedMesh(body, mat, list.length), h = new T.InstancedMesh(head, mat, list.length);
    list.forEach(([x, y, z, dim = 1], i) => {
      o.position.set(x + (r() - 0.5) * 0.15, y + 0.3, z); o.scale.setScalar(0.92 + r() * 0.2); o.updateMatrix(); b.setMatrixAt(i, o.matrix); b.setColorAt(i, k.set(tones[Math.floor(r() * tones.length)]).multiplyScalar(dim * (0.34 + r() * 0.24)));
      o.position.y += 0.49; o.updateMatrix(); h.setMatrixAt(i, o.matrix); h.setColorAt(i, k.set(SKINS[Math.floor(r() * 5)]).multiplyScalar(dim * 0.5));
    });
    b.frustumCulled = h.frustumCulled = false; g.add(b, h); world.scene.add(g); return g;
  });
  // Camera flashes
  const spots = Array.from({ length: 46 }, () => seats[Math.floor(r() * seats.length)]), g = new T.BufferGeometry().setFromPoints(spots.map(s => V(s[0], s[1] + 0.9, s[2] + 0.2)));
  world.flash = new T.Points(g, new T.PointsMaterial({ map: glow(), size: 1.7, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); world.scene.add(world.flash);
}
let glowTex; const glow = () => glowTex ??= canvas(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,250,230,.75)'); g.addColorStop(1, 'rgba(255,245,220,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
const plain = (c, rough = 0.8, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: rough, ...o });
const mesh = (s, g, m, x = 0, y = 0, z = 0, shadow = false) => { const k = new T.Mesh(g, m); k.position.set(x, y, z); k.castShadow = shadow; k.receiveShadow = true; s.add(k); return k; };
const ribbon = (text, color, trim, times = 4) => canvas(2048, 64, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, light(color, 0.15)); g.addColorStop(1, dark(color, 0.35)); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = trim; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `42px ${FONT}`; for (let i = 0; i < times; i++) { c.fillText(text.toUpperCase(), (i + 0.5) * w / times, h / 2 + 3); c.beginPath(); c.arc((i + 1) * w / times, h / 2, 9, 0, 7); c.fill(); } });
const screen = (home, away) => canvas(1024, 512, (c, w, h) => { c.fillStyle = '#0c0a12'; c.fillRect(0, 0, w, h); [home, away].forEach((t, i) => { c.fillStyle = t.color; c.fillRect(i * w / 2 + 14, 90, w / 2 - 28, h - 110); c.fillStyle = t.trim; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `190px ${FONT}`; c.fillText(t.nick[0], (i + 0.5) * w / 2, 240); c.font = `46px ${FONT}`; c.fillText(t.nick.toUpperCase(), (i + 0.5) * w / 2, 420); }); c.fillStyle = '#fff'; c.font = `46px ${FONT}`; c.fillText('GAME DAY', w / 2, 48); });

function base(bg) {
  const scene = new T.Scene(); scene.background = canvas(4, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); bg.forEach((k, i) => g.addColorStop(i / (bg.length - 1), k)); c.fillStyle = g; c.fillRect(0, 0, w, h); }); scene.environment = env;
  const sun = new T.DirectionalLight('#fff1d8', 2.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(phone ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4; scene.add(sun, sun.target);
  const rim = new T.DirectionalLight('#a9c4ff', 1.3); rim.position.set(6, 9, -12); scene.add(rim, new T.HemisphereLight('#fff6e6', '#6b4630', 0.55));
  return { scene, sun, cam: new T.PerspectiveCamera(30, 1, 0.3, 220), men: new Map(), t: 0 };
}
function finish(w) {
  const n = 170, g = new T.PlaneGeometry(0.11, 0.16), m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }), n), k = new T.Color();
  w.bits = Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random(), Math.random()]); w.bits.forEach((b, i) => m.setColorAt(i, k.set(i % 3 ? w.home.color : w.home.trim).lerp(new T.Color('#fff'), i % 5 ? 0.1 : 0.7))); m.visible = false; m.frustumCulled = false; w.scene.add(m); w.confetti = m;
  const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(new Float32Array(48), 3)); w.trail = new T.Points(tg, new T.PointsMaterial({ map: glow(), color: '#ffd98a', size: 0.36, transparent: true, opacity: 0.75, depthWrite: false, blending: T.AdditiveBlending })); w.trail.frustumCulled = false; w.scene.add(w.trail); w.pts = [];
  return w;
}

// ---------- The basketball arena. The hoop is at x 12.1 and play runs along z 0.
function arena(home, away) {
  const w = base(['#07060c', '#17131f', '#241c2c']), s = w.scene; w.home = home; w.sport = 'basketball'; s.fog = new T.Fog('#17121e', 30, 80);
  
  const fine = phone ? 2048 : 4096, wood = canvas(fine, Math.round(fine * 0.535), (c, W, H) => {
    const k = W / 32, X = x => (x + 16.3) * k, Z = z => H / 2 + z * k; let n = 5; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
    c.fillStyle = '#d9a062'; c.fillRect(0, 0, W, H);
    const u = W / 2048, tall = 9 * u;
    for (let y = 0; y < H; y += tall) for (let x = -r() * 160 * u; x < W;) {
      const l = (90 + r() * 130) * u; c.fillStyle = `hsl(${28 + r() * 5} ${50 + r() * 9}% ${52 + r() * 9}%)`; c.fillRect(x, y, l - 1, tall - 0.7 * u);
      if (woodPhoto) { c.globalCompositeOperation = 'overlay'; c.drawImage(woodPhoto, r() * 560, Math.floor(r() * 7) * 128 + 72, 460, 112, x, y, l - 1, tall - 0.7 * u); c.globalCompositeOperation = 'source-over'; } // each plank is a different piece of the photo
      x += l;
    }
    const line = '#fdf8ee'; c.lineWidth = 0.07 * k;
    c.fillStyle = home.color; c.fillRect(0, 0, W, Z(-7.6)); c.fillRect(0, Z(7.6), W, H); c.fillRect(X(13.7), 0, W, H); c.fillRect(0, 0, X(-14.5), H); // painted border
    c.save(); c.translate(X(13.7) + 0.95 * k, H / 2); c.rotate(Math.PI / 2); c.fillStyle = home.trim; c.font = `${1.05 * k}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(home.name.toUpperCase(), 0, 0); c.restore();
    c.fillStyle = home.trim; c.font = `${1.05 * k}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${home.name} ${home.nick}`.toUpperCase(), X(3.5), Z(8.32));
    for (const m of [1, -1]) {
      const Q = x => X(m > 0 ? x : -0.8 - x); c.strokeStyle = line; c.fillStyle = home.color; c.fillRect(Math.min(Q(13.7), Q(7.9)), Z(-2.45), 5.8 * k, 4.9 * k); c.strokeRect(Math.min(Q(13.7), Q(7.9)), Z(-2.45), 5.8 * k, 4.9 * k);
      c.beginPath(); c.arc(Q(7.9), Z(0), 1.8 * k, 0, 7); c.stroke(); c.beginPath(); c.moveTo(Q(13.7), Z(-6.5)); c.lineTo(Q(12.3), Z(-6.5)); c.arc(Q(12.1), Z(0), 6.5 * k, m > 0 ? -Math.PI / 2 : -Math.PI / 2, Math.PI / 2, m > 0); c.lineTo(Q(13.7), Z(6.5)); c.stroke(); c.beginPath(); c.arc(Q(12.1), Z(0), 1.25 * k, Math.PI / 2, -Math.PI / 2, m < 0); c.stroke();
    }
    c.strokeRect(X(-14.5), Z(-7.6), 28.2 * k, 15.2 * k); c.beginPath(); c.moveTo(X(-0.4), Z(-7.6)); c.lineTo(X(-0.4), Z(7.6)); c.stroke();
    c.fillStyle = home.color; c.beginPath(); c.arc(X(-0.4), Z(0), 1.8 * k, 0, 7); c.fill(); c.stroke(); c.fillStyle = home.trim; c.font = `${2.2 * k}px ${FONT}`; c.fillText(home.nick[0], X(-0.4), Z(0.1));
    for (let i = 0; i < 5; i++) { const x = X(-12 + i * 6), g = c.createRadialGradient(x, H / 2, 0, x, H / 2, 6 * k); g.addColorStop(0, 'rgba(255,246,222,.13)'); g.addColorStop(1, 'rgba(255,246,222,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); } // light on the varnish
  });
  // The varnish: the arena is drawn again from under the floor and laid over the wood, stronger at a low angle
  w.mirror = { rt: new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType }), cam: new T.PerspectiveCamera(), tex: { value: null }, mat: { value: new T.Matrix4() }, on: { value: 0 } }; w.mirror.tex.value = w.mirror.rt.texture;
  const varnish = new T.MeshStandardMaterial({ map: wood, roughness: 0.34, metalness: 0.02, envMapIntensity: 0.25 });
  varnish.onBeforeCompile = q => {
    Object.assign(q.uniforms, { mTex: w.mirror.tex, mMat: w.mirror.mat, mOn: w.mirror.on });
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mMat; varying vec4 vMir; varying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vMir = mMat * vec4(vAt, 1.0);');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D mTex; uniform float mOn; varying vec4 vMir; varying vec3 vAt;').replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (mOn > 0.0) { vec2 at = vMir.xy / vMir.w * 0.5 + 0.5; vec3 sum = vec3(0.0); for (int i = -2; i <= 2; i++) for (int j = -1; j <= 1; j++) sum += min(texture2D(mTex, at + vec2(float(j) * 0.0022, float(i) * 0.0042)).rgb, vec3(3.0)); float low = 1.0 - clamp(normalize(cameraPosition - vAt).y, 0.0, 1.0); gl_FragColor.rgb = mix(gl_FragColor.rgb, sum / 15.0, (0.1 + 0.42 * low * low * low) * mOn); }`);
  };
  const floor = mesh(s, new T.PlaneGeometry(32, 17.12), varnish, -0.3, 0, 0); w.mirror.floor = floor; floor.rotation.x = -Math.PI / 2;
  w.mirror.under = mesh(s, new T.PlaneGeometry(110, 90), plain('#17131c', 0.9), 0, -0.02, 0); w.mirror.under.rotation.x = -Math.PI / 2;
  // Hoop
  const steel = plain('#33303c', 0.4, { metalness: 0.5 }), red = plain('#f0451f', 0.35, { emissive: '#7a1605' }), pad = plain(home.color, 0.6);
  mesh(s, new T.BoxGeometry(1.5, 0.45, 1.1), pad, 15.4, 0.23, 0, true); const post = mesh(s, new T.BoxGeometry(0.3, 3.5, 0.36), pad, 15, 1.7, 0, true); post.rotation.z = 0.12; const armg = mesh(s, new T.BoxGeometry(2.3, 0.16, 0.2), steel, 13.75, 3.28, 0, true); armg.rotation.z = -0.05;
  const glass = mesh(s, new T.BoxGeometry(0.04, 1.07, 1.83), new T.MeshStandardMaterial({ color: '#dcecff', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2 }), 12.52, 3.5, 0); glass.castShadow = false;
  const edge = (y, z, h, d) => mesh(s, new T.BoxGeometry(0.05, h, d), plain('#fff', 0.5, { emissive: '#777' }), 12.5, y, z); edge(4.02, 0, 0.05, 1.86); edge(2.98, 0, 0.07, 1.86); edge(3.5, 0.92, 1.07, 0.05); edge(3.5, -0.92, 1.07, 0.05); edge(3.62, 0, 0.04, 0.6); edge(3.18, 0, 0.04, 0.6); edge(3.4, 0.29, 0.46, 0.04); edge(3.4, -0.29, 0.46, 0.04);
  const rimg = mesh(s, new T.TorusGeometry(0.235, 0.019, 10, 30), red, 12.1, 3.05, 0, true); rimg.rotation.x = Math.PI / 2; mesh(s, new T.BoxGeometry(0.2, 0.05, 0.16), red, 12.42, 3.04, 0);
  w.net = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 })); w.net.position.set(12.1, 3.03, 0); s.add(w.net);
  w.netShape = k => { const p = [], N = 12, at = (i, j) => { const a = (i + (j % 2) / 2) / N * 6.2832, q = j / 4, rad = 0.23 * (1 - q * (0.48 - k * 0.3 * Math.sin(q * 3))); return [Math.cos(a) * rad + Math.sin(k * 14) * k * 0.05 * q, -q * 0.46 * (1 + k * 0.25), Math.sin(a) * rad]; }; for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) p.push(...at(i, j), ...at(i, j + 1), ...at(i, j), ...at(j % 2 ? i + 1 : i - 1, j + 1)); w.net.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3)); }; w.netShape(0);
  // Seats in three stands: far side, behind the hoop, and the left end
  const seats = [], step = plain('#211b29', 0.95), rows = 13; const led = new T.MeshBasicMaterial({ map: ribbon(home.nick, home.color, home.trim, 6) }); w.led = led.map; led.map.wrapS = T.RepeatWrapping;
  for (let i = 0; i < rows; i++) {
    const y = 0.35 + i * 0.52 + (i > 7 ? 1.1 : 0), z = -10.4 - i * 0.86 - (i > 7 ? 0.8 : 0); mesh(s, new T.BoxGeometry(48, 0.5, 0.9), step, 0, y - 0.25, z);
    for (let x = -21; x < 21; x += 0.62) if (Math.abs((x + 40) % 9) > 0.75) seats.push([x, y, z, i > 7 ? 0.7 : 1]);
    const e = 17.6 + i * 0.86 + (i > 7 ? 0.8 : 0); mesh(s, new T.BoxGeometry(0.9, 0.5, 26), step, e, y - 0.25, 0); mesh(s, new T.BoxGeometry(0.9, 0.5, 26), step, -e - 0.8, y - 0.25, 0); for (let q = -9; q < 7; q += 0.62) { seats.push([e, y, q, i > 7 ? 0.6 : 0.85]); if (q < 4) seats.push([-e - 0.8, y, q, 0.6]); }
  }
  crowd(w, seats, home.color, home.trim);
  mesh(s, new T.BoxGeometry(30, 0.75, 0.12), led, -0.4, 0.42, -9.5); mesh(s, new T.BoxGeometry(48, 0.8, 0.12), led, 0, 5.05, -17.5); const e2 = mesh(s, new T.BoxGeometry(17, 0.7, 0.12), led, 16.9, 0.4, 0); e2.rotation.y = -Math.PI / 2;
  const jt = new T.MeshBasicMaterial({ map: screen(home, away) }), J = mesh(s, new T.BoxGeometry(6, 3, 3), [jt, jt, steel, steel, jt, jt], 1, 9.6, -5); J.receiveShadow = false;
  for (let i = -3; i < 4; i++) for (const z of [-8, -2]) { const l = mesh(s, new T.BoxGeometry(1.5, 0.12, 0.6), new T.MeshBasicMaterial({ color: '#fffbea' }), i * 5, 13, z); const b = new T.Sprite(new T.SpriteMaterial({ map: glow(), transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, fog: false })); b.scale.setScalar(4); b.position.copy(l.position); s.add(b); }
  const bt = canvas(512, 256, (c, W, H) => { c.fillStyle = '#d9641c'; c.fillRect(0, 0, W, H); for (let i = 0; i < 5200; i++) { c.fillStyle = i % 2 ? 'rgba(70,20,0,.2)' : 'rgba(255,180,110,.16)'; c.fillRect(Math.random() * W, Math.random() * H, 2, 2); } c.strokeStyle = '#2a120a'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); for (const x of [0, 0.25, 0.5, 0.75, 1]) { c.moveTo(x * W, 0); c.lineTo(x * W, H); } c.stroke(); for (const x of [0.125, 0.625]) { c.beginPath(); c.ellipse(x * W, H / 2, 40, 78, 0, 0, 7); c.stroke(); } });
  w.ball = mesh(s, new T.SphereGeometry(0.122, 26, 18), new T.MeshStandardMaterial({ map: bt, roughness: 0.72 }), 0, 0.12, 0, true);
  w.sunAt = [-3.5, 13, 6]; w.box = 9; return finish(w);
}

// ---------- The football stadium. The goal line is x 0, the field runs back to negative x, z is across it.
function stadium(home, away) {
  const w = base(['#0a1330', '#1c2a56', '#51568a', '#b98a8c']), s = w.scene; w.home = home; w.sport = 'football'; s.fog = new T.Fog('#2a3058', 70, 170); const big = phone ? 2048 : 4096;
  const turf = canvas(big, big / 2.5, (c, W, H) => {
    const k = W / 90, X = x => (x + 76) * k, Z = z => H / 2 + z * k; let n = 9; const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 18; i++) { c.fillStyle = i % 2 ? '#2c7a33' : '#378a3b'; c.fillRect(X(-75 + i * 5), 0, 5 * k + 1, H); }
    for (let i = 0; i < 42000; i++) { c.fillStyle = r() < 0.5 ? 'rgba(12,60,20,.16)' : 'rgba(170,225,120,.11)'; c.fillRect(r() * W, r() * H, 1.5, 3 + r() * 4); }
    const blades = grassPhoto && c.createPattern(grassPhoto, 'repeat'), grow = a => { if (!blades) return; c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = a; c.scale(0.62, 0.62); c.fillStyle = blades; c.fillRect(0, 0, W / 0.62, H / 0.62); c.restore(); }; grow(0.85);
    c.fillStyle = away.color; c.fillRect(X(0), Z(-12.6), 10 * k, 25.2 * k); c.save(); c.translate(X(5.1), H / 2); c.rotate(-Math.PI / 2); c.fillStyle = away.trim; c.textAlign = 'center'; c.textBaseline = 'middle'; let f = 7; c.font = `${f * k}px ${FONT}`; f = Math.min(7, f * 22 * k / c.measureText(away.nick.toUpperCase()).width); c.font = `${f * k}px ${FONT}`; c.fillText(away.nick.toUpperCase(), 0, 0); c.restore();
    c.fillStyle = '#f8faf2'; c.fillRect(0, Z(-13.4), X(10.6), 0.8 * k); c.fillRect(0, Z(12.6), X(10.6), 0.8 * k); c.fillRect(X(10), Z(-13.4), 0.7 * k, 26.8 * k); c.fillRect(X(-0.14), Z(-12.6), 0.32 * k, 25.2 * k);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${2.5 * k}px ${FONT}`;
    for (let y = 5; y <= 75; y += 5) { c.globalAlpha = 0.92; c.fillRect(X(-y - 0.07), Z(-12.6), 0.15 * k, 25.2 * k); if (y % 10 === 0) { const q = y > 50 ? 100 - y : y; c.fillText(String(q).split('').join(' '), X(-y), Z(9.3)); c.save(); c.translate(X(-y), Z(-9.3)); c.rotate(Math.PI); c.fillText(String(q).split('').join(' '), 0, 0); c.restore(); } }
    for (let y = 1; y < 75; y++) if (y % 5) for (const z of [-12, -3.2, 3.2, 12]) c.fillRect(X(-y - 0.05), Z(z - 0.32), 0.1 * k, 0.64 * k);
    c.globalAlpha = 1; c.fillStyle = home.color; c.beginPath(); c.arc(X(-50), Z(0), 4.6 * k, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 0.25 * k; c.stroke(); c.fillStyle = home.trim; c.font = `${5.6 * k}px ${FONT}`; c.fillText(home.nick[0], X(-50), Z(0.2)); grow(0.4); // blades show through the paint
  });
  mesh(s, new T.PlaneGeometry(90, 36), new T.MeshStandardMaterial({ map: turf, roughness: 0.95, envMapIntensity: 0.25 }), -31, 0, 0).rotation.x = -Math.PI / 2; mesh(s, new T.PlaneGeometry(260, 200), plain('#2c5f38', 1), -30, -0.03, 0).rotation.x = -Math.PI / 2;
  const seats = [], step = plain('#262a40', 0.95), led = new T.MeshBasicMaterial({ map: ribbon(home.nick, home.color, home.trim, 8) }); w.led = led.map; led.map.wrapS = T.RepeatWrapping;
  for (let i = 0; i < 15; i++) {
    const up = i > 8 ? 2.4 : 0, y = 1.7 + i * 0.85 + up, z = -20.5 - i * 1.25 - (up ? 1 : 0); mesh(s, new T.BoxGeometry(112, 0.8, 1.3), step, -32, y - 0.4, z); for (let x = -80; x < 16; x += 0.98) if ((x + 200) % 14 > 1.2) seats.push([x, y, z, up ? 0.65 : 0.95]);
    const e = 19 + i * 1.25 + (up ? 1 : 0); mesh(s, new T.BoxGeometry(1.3, 0.8, 60), step, e, y - 0.4, 0); for (let q = -19; q < 26; q += 0.98) seats.push([e, y, q, up ? 0.6 : 0.85]);
  }
  crowd(w, seats, home.color, home.trim); w.fans.forEach(g => { g.scale.y = 1; });
  mesh(s, new T.BoxGeometry(104, 1.4, 0.2), led, -33, 0.8, -19.6); mesh(s, new T.BoxGeometry(110, 1.5, 0.2), led, -32, 10.2, -32.2); const e = mesh(s, new T.BoxGeometry(44, 1.4, 0.2), led, 18.1, 0.8, 3); e.rotation.y = -Math.PI / 2;
  const jt = new T.MeshBasicMaterial({ map: screen(home, away), fog: false }), J = mesh(s, new T.BoxGeometry(0.5, 10, 20), jt, 40, 25, -8); J.rotation.y = 0.35;
  const yel = plain('#ffd21f', 0.35, { emissive: '#5a4300' }), pole = (r, l, x, y, z, ax) => { const p = mesh(s, new T.CylinderGeometry(r, r, l, 12), yel, x, y, z, true); if (ax) p.rotation.x = Math.PI / 2; }; pole(0.16, 3.4, 10.9, 1.7, 0); pole(0.13, 6.2, 10.5, 3.4, 0, true); pole(0.1, 9, 10.5, 7.9, 3.1); pole(0.1, 9, 10.5, 7.9, -3.1);
  for (const x of [0, 10]) for (const z of [-12.8, 12.8]) mesh(s, new T.BoxGeometry(0.22, 0.7, 0.22), plain('#ff7a1a', 0.6), x, 0.35, z, true);
  for (const x of [-70, -38, -6, 26]) { const b = mesh(s, new T.BoxGeometry(6, 2.6, 0.3), new T.MeshBasicMaterial({ color: '#fffdf0', fog: false }), x, 30, -44); mesh(s, new T.CylinderGeometry(0.3, 0.4, 30, 8), plain('#3a3f58'), x, 15, -44.4); const g = new T.Sprite(new T.SpriteMaterial({ map: glow(), transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, fog: false })); g.scale.setScalar(24); g.position.copy(b.position); s.add(g); }
  const bg = new T.SphereGeometry(0.13, 22, 16); { const P = bg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) / 0.13, y = P.getY(i), z = P.getZ(i); P.setXYZ(i, y / 0.13 * 0.25, x * 0.13 * (1 - 0.18 * (y / 0.13) ** 2), z); } bg.computeVertexNormals(); }
  w.ball = new T.Mesh(join([[bg, '#7d3a1b'], [new T.TorusGeometry(0.098, 0.013, 6, 18), '#fff', M(0.13, 0, 0, 1, 1, 1, 0, Math.PI / 2)], [new T.TorusGeometry(0.098, 0.013, 6, 18), '#fff', M(-0.13, 0, 0, 1, 1, 1, 0, Math.PI / 2)], [new T.BoxGeometry(0.14, 0.016, 0.016), '#fff', M(0, 0.128, 0)], ...[-0.045, 0, 0.045].map(x => [new T.BoxGeometry(0.012, 0.014, 0.05), '#fff', M(x, 0.13, 0)])]), mats.body); w.ball.castShadow = true; w.ball.scale.setScalar(1.35); s.add(w.ball);
  const strip = (c, wd) => { const m = mesh(s, new T.PlaneGeometry(wd, 25), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false }), 0, 0.015, 0); m.rotation.x = -Math.PI / 2; m.visible = false; return m; }; w.los = strip('#ffd83a', 0.28);
  w.sunAt = [-12, 30, 16]; w.box = 22; return finish(w);
}

// ---------- What scenes call
const worlds = new Map(); let W = null, last = 0, step = 0.016;
export function begin(sport, home, away = home) {
  const key = [sport, home.id, home.color, away.id, away.color].join(); W = worlds.get(key);
  if (!W) {
    if (worlds.size >= 3) { const [k, old] = worlds.entries().next().value; old.men.forEach(m => m.free()); old.scene.traverse(o => { if (o.geometry && o.geometry !== ball) o.geometry.dispose(); for (const m of [].concat(o.material || [])) if (m !== mats.body && m !== mats.shell) { if (m.map && m.map !== glowTex) m.map.dispose(); m.dispose(); } }); old.mirror?.rt.dispose(); worlds.delete(k); }
    W = sport === 'basketball' ? arena(home, away) : stadium(home, away); worlds.set(key, W);
  }
  const now = performance.now(); step = clamp((now - last) / 1000, 0.001, 0.06); last = now; W.t += step; W.men.forEach(m => { m.used = false; }); W.ball.visible = false; W.trailOn = false; W.cheer = false; if (W.los) W.los.visible = W.ringOn = false; if (W.rings) W.rings.forEach(r => { r.visible = false; }); W.ringN = 0; W.focus = V();
  return W;
}
export function put(id, look, x, y, z, yaw, name, ph = 0, o = {}) {
  const key = [look.kit, look.trim, look.number, look.skin, look.hair, look.style, look.helmet, look.shirt, look.band].join(); let m = W.men.get(id);
  if (m && m.key !== key) { m.free(); m = null; }
  if (!m) { m = new Player(look); m.key = key; m.yaw = yaw; W.men.set(id, m); W.scene.add(m.g); }
  if (!m.used && !m.g.visible) m.q = null; m.used = true; m.g.visible = true;
  let d = yaw - m.yaw; d -= Math.round(d / 6.2832) * 6.2832; m.yaw += d * (1 - Math.exp(-step * 13));
  m.g.position.set(x, y, z); m.g.rotation.set(0, m.yaw, 0); const k = o.size || 1; m.g.scale.setScalar(k); m.body.rotation.z = 0; m.body.position.y = 0; m.g.updateMatrixWorld(true); m.set(name, ph, step, o.spread ?? SPREAD[name] ?? 0, o.moving);
  const down = o.down || 0; m.body.rotation.z = -1.42 * down; if (down) m.body.position.y = 0.2 * down;
  m.g.updateMatrixWorld(true); const r = m.hand(0); return { r, l: m.hand(1), top: y + 2.02 * k, ball: name !== 'dribble' ? null : m.off === null ? r.y - 0.12 * k : 0.13 + m.off * 0.68 * k };
}
export function putBall(x, y, z, spin = 0, dir = 0, size = W.sport === 'football' ? 1.35 : 1) { W.ball.visible = true; W.ball.scale.setScalar(size); W.ball.position.set(x, y, z); if (W.sport === 'basketball') W.ball.rotation.set(0.3, 0.4, -spin); else W.ball.rotation.set(spin, 0, dir); }
export function trail(on) { W.trailOn = on; }
export function cheer(on) { W.cheer = on; }
export function net(k) { if (k !== W.netK) { W.netK = k; W.netShape(k); } }
export function ring(x, z, r, color, wide = 0.13) { // a painted circle on the ground
  W.rings ??= []; let m = W.rings[W.ringN]; if (!m) { m = new T.Mesh(new T.RingGeometry(0.86, 1, 44), new T.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); m.rotation.x = -Math.PI / 2; W.scene.add(m); W.rings.push(m); }
  W.ringN++; m.visible = true; m.position.set(x, 0.03, z); m.scale.setScalar(r); m.material.color.set(color);
}
export function lineAt(x) { W.los.visible = true; W.los.position.x = x; }
export function camera(from, to, fov = 30, shift = 0) { W.cam.fov = fov; W.cam.position.set(...from); W.look = V(...to); W.shift = shift; W.focus = V(...to); }
export function show(c, w, h) {
  const { cam, scene } = W, d = Math.min(2, devicePixelRatio || 1) * scale;
  W.men.forEach((m, id) => { if (!m.used) { m.g.visible = false; } });
  if (W.men.size > 40) for (const [id, m] of W.men) if (!m.used) { m.free(); W.men.delete(id); }
  const sway = W.cheer ? 0.26 : 0.05, sp = W.cheer ? 11 : 2.4; W.fans.forEach((g, i) => { g.position.y = Math.max(0, Math.sin(W.t * sp + i * 2.4)) * sway; });
  { const P = W.flash.geometry, n = P.attributes.position.count, k = Math.floor(W.t * 9); P.setDrawRange((k * 7) % n, W.cheer ? 5 : k % 3 ? 0 : 1); }
  W.led.offset.x = W.t * 0.018;
  W.confetti.visible = W.cheer === 2; if (W.confetti.visible) { const o = new T.Object3D(), H = W.sport === 'basketball' ? 7 : 13, S = W.sport === 'basketball' ? 9 : 24; W.bits.forEach(([a, b, e, f], i) => { o.position.set(W.focus.x + (a - 0.5) * S + Math.sin(W.t * 2 + f * 9) * 0.4, H * (1 - (b + W.t * (0.16 + e * 0.14)) % 1), W.focus.z + (e - 0.5) * S * 0.7); o.rotation.set(W.t * 4 * a + i, W.t * 3 * b, i); o.scale.setScalar(W.sport === 'basketball' ? 1 : 2); o.updateMatrix(); W.confetti.setMatrixAt(i, o.matrix); }); W.confetti.instanceMatrix.needsUpdate = true; }
  if (W.trailOn) { W.pts.unshift(W.ball.position.clone()); W.pts.length = Math.min(16, W.pts.length); } else W.pts.length = 0; { const P = W.trail.geometry.attributes.position; W.pts.forEach((p, i) => P.setXYZ(i, p.x, p.y, p.z)); P.needsUpdate = true; W.trail.geometry.setDrawRange(0, W.pts.length); }
  cam.aspect = w / h; if (W.shift) cam.setViewOffset(w, h, W.shift * w, 0, w, h); else cam.clearViewOffset(); cam.lookAt(W.look); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  const S = W.sun, b = W.box; S.target.position.set(W.focus.x, 0, W.focus.z); S.position.set(W.focus.x + W.sunAt[0], W.sunAt[1], W.focus.z + W.sunAt[2]); if (S.shadow.camera.right !== b) { Object.assign(S.shadow.camera, { left: -b, right: b, top: b, bottom: -b, near: 1, far: 70 }); S.shadow.camera.updateProjectionMatrix(); }
  const pw = Math.round(w * d), ph = Math.round(h * d), size = R.getSize(new T.Vector2()); if (size.x !== pw || size.y !== ph) R.setSize(pw, ph, false);
  if (W.mirror) {
    const q = W.mirror, k = q.cam; q.on.value = scale > 0.7 ? 1 : 0;
    if (q.on.value) {
      const z = phone ? 0.35 : 0.5; if (q.rt.width !== Math.round(pw * z) || q.rt.height !== Math.round(ph * z)) q.rt.setSize(Math.round(pw * z), Math.round(ph * z));
      k.position.set(cam.position.x, -cam.position.y, cam.position.z); k.up.set(0, -1, 0); k.lookAt(W.look.x, -W.look.y, W.look.z); k.updateMatrixWorld(true); k.projectionMatrix.copy(cam.projectionMatrix); k.projectionMatrix.elements[8] *= -1; k.projectionMatrixInverse.copy(k.projectionMatrix).invert();
      q.mat.value.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse); const hide = [q.floor, q.under, W.confetti, W.flash, ...(W.rings || [])], was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
      R.setRenderTarget(q.rt); R.render(scene, k); R.setRenderTarget(null); hide.forEach((o, i) => { o.visible = was[i]; });
    }
  }
  R.render(scene, cam); c.drawImage(R.domElement, 0, 0, w, h); lens(c, w, h);
  // Slow phones get a softer, lighter picture instead of a slow game
  slow = slow * 0.96 + step * 0.04; if (++seen > 90 && slow > 0.03 && scale > 0.5) { scale *= 0.8; seen = 0; if (scale < 0.7) { R.shadowMap.type = T.PCFShadowMap; } }
}
// What a camera lens adds: a soft glow round bright lights and darker corners
let tiny = null, dim = null, dimKey = '';
function lens(c, w, h) {
  tiny ??= document.createElement('canvas'); const tw = Math.max(8, Math.round(w / 12)), th = Math.max(8, Math.round(h / 12)); if (tiny.width !== tw || tiny.height !== th) { tiny.width = tw; tiny.height = th; }
  const g = tiny.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(c.canvas, 0, 0, tw, th); g.globalCompositeOperation = 'multiply'; g.drawImage(tiny, 0, 0); g.drawImage(tiny, 0, 0);
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.3; c.imageSmoothingQuality = 'high'; c.drawImage(tiny, 0, 0, w, h); c.restore();
  if (dimKey !== w + 'x' + h) { dimKey = w + 'x' + h; dim = c.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.45, w / 2, h * 0.55, Math.hypot(w, h) * 0.6); dim.addColorStop(0, 'rgba(8,4,12,0)'); dim.addColorStop(1, 'rgba(8,4,12,.5)'); }
  c.fillStyle = dim; c.fillRect(0, 0, w, h);
}
export function spot(x, y, z, w, h) { const p = V(x, y, z).project(W.cam); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h }; }
