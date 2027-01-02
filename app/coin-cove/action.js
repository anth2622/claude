// The action side of Coin Cove: bubble blaster, gloops, sky rings, eggs and pets, King Gloop, sparkles, and day and night.
import * as L from './logic.js';
import { label, wearHat } from './world.js';

export const PETS = {
  parrot: { name: 'Parrot', power: 'Finds 1 extra fruit in every tree', c: [0x2ec27e, 0xff5a4f, 0x1f9dd9], wings: 1, beak: 1, fruit: 1 },
  chick: { name: 'Lucky chick', power: 'Coins on the ground are worth double', c: [0xffd60a, 0xffe45c, 0xffb300], wings: 1, beak: 1, coins: 2, egg: [16.5, .5, -13.2] },
  bunny: { name: 'Bunny', power: 'You jump higher', c: [0xffffff, 0xf4e6ea, 0xffb3c8], ears: 1.1, jump: 1, egg: [-62, .5, 5] },
  crab: { name: 'Crab', power: 'Coins fly to you', c: [0xff6b3d, 0xff8a5c, 0xe0482a], claws: 1, magnet: 1, egg: [69, 2.9, -46] },
  owl: { name: 'Owl', power: 'You glide much farther', c: [0x8a6242, 0xb98a5e, 0x6b4a30], wings: 1, beak: 1, ears: .3, glide: 1, egg: [69, 7.7, -8] },
  cat: { name: 'Lighthouse cat', power: 'You run faster', c: [0x3b4a5a, 0x4e6074, 0xff9d5c], ears: .4, tail: 1, speed: 1, egg: [16, 11.3, -51] },
  penguin: { name: 'Penguin', power: 'Stall customers tip twice as much', c: [0x22303f, 0xffffff, 0x22303f], wings: 1, beak: 1, tips: 2, egg: [129.2, 13.1, -15.2] },
  fox: { name: 'Desert fox', power: 'Gloops drop twice as much', c: [0xf08a3c, 0xffb36b, 0xffffff], ears: .7, tail: 1, loot: 2, egg: [146.9, 9.6, 98.2] },
  dragon: { name: 'Little dragon', power: 'Your blaster pops everything nearby', c: [0x8f3fd4, 0xb06bf0, 0xffc300], wings: 1.6, ears: .5, tail: 1, blast: 1, egg: [37.2, 10.3, 61.2] },
  gloop: { name: 'Baby Gloop', power: 'King Gloop gives you 2 more hearts', c: [0x59d957, 0x59d957, 0x59d957], hearts: 2 },
};
const EGGS = Object.keys(PETS).filter(k => PETS[k].egg);

export function createAction(W, api) { // api: S(), pay, tried, toast, sfx, open, done
  const { T, scene, pl, mesh, lam } = W, S = api.S, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), rand = (a, b) => a + Math.random() * (b - a);
  const g = (up = scene) => { const o = new T.Group(); up.add(o); return o; };

  // Sparkles: one shared pool of little cubes
  const N = 220, bits = Array.from({ length: N }, () => ({ life: 0 })), spark = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), N), M = new T.Object3D(), C = new T.Color(); let nextBit = 0;
  for (let i = 0; i < N; i++) { M.scale.setScalar(0); M.updateMatrix(); spark.setMatrixAt(i, M.matrix); spark.setColorAt(i, C.set(0xffffff)); } spark.frustumCulled = false; scene.add(spark);
  function burst(x, y, z, colors, n = 14, power = 6) { for (let k = 0; k < n; k++) { const i = nextBit++ % N, a = rand(0, 7), v = rand(.3, 1) * power; Object.assign(bits[i], { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rand(.4, 1.3) * power, life: rand(.5, .95), size: rand(.14, .34) }); spark.setColorAt(i, C.set(colors[k % colors.length])); } spark.instanceColor.needsUpdate = true; }
  const PARTY = [0xff4d4d, 0xffc93c, 0x2ec27e, 0x35b8e0, 0x8f6bea];

  // ---- Gloops: bouncy blobs that bump you and spill your coins
  function gloopBody(color, k = 1) {
    const o = g(), m = new T.MeshLambertMaterial({ color, transparent: true, opacity: .88 }), b = g(o); mesh(0, .5, 0, 1.3, 1, 1.2, m, b); mesh(0, 1.05, 0, .95, .22, .9, m, b);
    for (const s of [-.28, .28]) { mesh(s, .72, .6, .3, .34, .08, lam(0xffffff), b); mesh(s, .7, .65, .14, .2, .06, lam(0x14222e), b); } mesh(0, .36, .61, .42, .1, .06, lam(0x14222e), b); b.children.slice(1).forEach(c => { c.castShadow = c.receiveShadow = false; }); o.scale.setScalar(k); return { o, b, m };
  }
  const HERDS = [[0, 4, 5, 0x59d957, -24, 18, -5, 16], [-64, 2, 3, 0x59d957, -83, -50, -12, 16], [56, -2, 4, 0xff8fc7, 38, 74, -18, 10], [58, -44, 3, 0xffb347, 40, 74, -54, -38], [122, 14, 5, 0x7fd4ff, 94, 154, -40, 24], [124, 60, 5, 0xe0663a, 94, 154, 44, 108], [50, 70, 5, 0xb06bf0, 14, 74, 44, 108]];
  const blocked = (x, z) => W.solids.some(s => s.h < 20 && s.y + s.h / 2 > .4 && s.y - s.h / 2 < 1 && Math.abs(x - s.x) < s.w / 2 + .6 && Math.abs(z - s.z) < s.d / 2 + .6);
  const gloops = HERDS.flatMap(([hx, hz, n, color, x0, x1, z0, z1]) => Array.from({ length: n }, () => ({ ...gloopBody(color), color, box: [x0, x1, z0, z1], x: hx, z: hz, y: 0, vy: 0, dir: rand(0, 7), rest: rand(0, 2), wait: 0, new: true })));
  function placeGloop(q) { const [a, b, c, d] = q.box; for (let i = 0; i < 40; i++) { const x = rand(a, b), z = rand(c, d); if (!blocked(x, z) && Math.hypot(x - pl.x, z - pl.z) > 9) { q.x = x; q.z = z; break; } } q.y = 0; q.vy = 0; q.gold = Math.random() < .12; q.m.color.set(q.gold ? 0xffc300 : q.color); }
  gloops.forEach(placeGloop);
  function stepGloop(q, dt) {
    if (q.wait > 0) { if ((q.wait -= dt) <= 0) placeGloop(q); q.o.visible = false; return; }
    const d = dist(q, pl); q.o.visible = d < 60; if (d > 55) return;
    if (q.y <= 0) { q.y = 0; q.rest -= dt; if (q.rest < 0) { q.vy = 7; q.rest = rand(.25, .8); q.dir = d < 11 && Math.abs(pl.y) < 3 ? Math.atan2(pl.x - q.x, pl.z - q.z) : q.dir + rand(-1.4, 1.4); } }
    if (q.vy || q.y > 0) { q.vy -= 22 * dt; q.y = Math.max(0, q.y + q.vy * dt); if (!q.y) q.vy = 0; const v = d < 11 ? 5 : 3, x = q.x + Math.sin(q.dir) * v * dt, z = q.z + Math.cos(q.dir) * v * dt; if (x > q.box[0] && x < q.box[1] && z > q.box[2] && z < q.box[3] && !blocked(x, z)) { q.x = x; q.z = z; } else q.dir += 2; }
    q.o.position.set(q.x, q.y, q.z); q.o.rotation.y = q.dir; const s = q.y ? 1.12 : 1 - Math.max(0, .3 - q.rest) * .6; q.b.scale.set(2 - s, s, 2 - s);
    if (d < 1.25 && Math.abs(pl.y - q.y) < 1.4 && safe <= 0) {
      if (pl.vy < -4 && pl.y > q.y + .5) { pop(q); pl.vy = 13; return; } // land on one to squash it
      hurt(q); if (S().money >= 50) { api.pay(-50); api.toast('Bumped! You dropped $0.50. Pop it to win it back.'); burst(pl.x, pl.y + 1.4, pl.z, [0xffc300], 8); }
    }
  }
  let safe = 0, push = null; const hurt = from => { safe = 1.6; const a = Math.atan2(pl.x - from.x, pl.z - from.z); push = { x: Math.sin(a) * 11, z: Math.cos(a) * 11, t: .22 }; pl.vy = 7; pl.ground = null; api.sfx.bad(); };
  let combo = 0, comboT = 0, popped = 0;
  function pop(q) {
    combo = comboT > 0 ? combo + 1 : 1; comboT = 4; popped++; if (popped >= 3) api.done('gloop'); const won = (q.gold ? 300 : 50) * (pet().loot || 1) + (combo > 2 ? 25 * (combo - 2) : 0);
    burst(q.x, q.y + .7, q.z, q.gold ? [0xffc300, 0xfff3a0] : [q.color, 0xffffff], q.gold ? 26 : 16); q.wait = 14; q.o.visible = false; api.pay(won); api.sfx.squish(combo); api.toast(`${q.gold ? 'Golden gloop! ' : ''}+${L.money(won)}${combo > 1 ? `  ${combo} in a row` : ''}`, 1300);
  }

  // ---- Bubble blaster
  const shots = [], shotGeo = new T.SphereGeometry(.28, 10, 8), shotMat = new T.MeshPhongMaterial({ color: 0xbdf3ff, transparent: true, opacity: .75, shininess: 120 }), ray = new T.Raycaster();
  const aim = new T.Mesh(new T.TorusGeometry(1, .07, 6, 28), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9 })); scene.add(aim); let cool = 0, target = null;
  const centre = t => t.num !== undefined ? t.o.position : { x: t.x, y: t.y + .7, z: t.z };
  const targets = () => boss ? boss.nums.filter(n => !n.hit) : gloops.filter(q => q.wait <= 0 && q.o.visible);
  function findTarget() { let best = null, score = 1e9; for (const t of targets()) { const c = centre(t), d = Math.hypot(c.x - pl.x, c.z - pl.z); if (d > (boss ? 40 : 24)) continue; const turn = Math.atan2(c.x - pl.x, c.z - pl.z) - pl.turn, off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))); if (off > 1) continue; const s = off * 14 + d * (boss ? .1 : .6); if (s < score) { score = s; best = t; } } return best; }
  function shoot(point) { // point: where the player clicked or tapped, if they did
    if (cool > 0) return; let t = target;
    if (point) { ray.setFromCamera(new T.Vector2(point[0], point[1]), W.camera); let near = 1.5; for (const q of targets()) { const c = centre(q), d = ray.ray.distanceToPoint(new T.Vector3(c.x, c.y, c.z)); if (d < near && Math.hypot(c.x - pl.x, c.z - pl.z) < 45) { near = d; t = q; } } }
    cool = .24; if (t) { const c = centre(t); pl.turn = Math.atan2(c.x - pl.x, c.z - pl.z); } const m = new T.Mesh(shotGeo, shotMat); m.position.set(pl.x + Math.sin(pl.turn) * .7, pl.y + 1.6, pl.z + Math.cos(pl.turn) * .7); scene.add(m); shots.push({ m, t, life: 1.4, dx: Math.sin(pl.turn), dz: Math.cos(pl.turn) }); pl.blast = .25; api.sfx.shoot();
  }
  function stepShots(dt) {
    for (const s of [...shots]) {
      s.life -= dt; const p = s.m.position; let gone = s.life <= 0; const alive = s.t && targets().includes(s.t);
      if (alive) { const c = centre(s.t), dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z, d = Math.hypot(dx, dy, dz), k = Math.min(1, 34 * dt / d); p.x += dx * k; p.y += dy * k; p.z += dz * k; if (d < 1) { gone = true; if (s.t.num !== undefined) hitNumber(s.t); else { pop(s.t); if (pet().blast) gloops.filter(q => q.wait <= 0 && dist(q, p) < 7).forEach(pop); } } }
      else { p.x += s.dx * 34 * dt; p.z += s.dz * 34 * dt; }
      s.m.scale.setScalar(1 + Math.sin(s.life * 30) * .12); if (gone) { burst(p.x, p.y, p.z, [0xbdf3ff, 0xffffff], 5, 3); scene.remove(s.m); shots.splice(shots.indexOf(s), 1); }
    }
  }

  // ---- Sky rings to glide through
  const ringMat = new T.MeshLambertMaterial({ color: 0xffc300, emissive: 0x8a5a00 }), ringGeo = new T.TorusGeometry(2, .24, 8, 26);
  const COURSES = [[[-28, 10.4, 1.2], [-20, 8.6, 2], [-12, 6.8, 3], [-4, 5, 4]], [[127, 19, -3], [121, 16.8, 5], [113, 14.4, 11], [104, 11.8, 12], [98, 9.4, 4]], [[139, 14.5, 93], [131, 12.6, 87], [122, 10.6, 81], [113, 8.6, 75]], [[43, 15, 61], [51, 13, 62], [59, 11, 61], [67, 9, 58]]];
  const rings = COURSES.flatMap((c, k) => c.map((p, i) => { const n = c[i + 1] || p, b = c[i + 1] ? p : c[i - 1], m = new T.Mesh(ringGeo, ringMat); m.position.set(...p); m.rotation.y = Math.atan2(n[0] - b[0], n[2] - b[2]); scene.add(m); return { m, k, x: p[0], y: p[1], z: p[2], wait: 0 }; })); let run = {};
  function stepRings(dt) { for (const r of rings) { r.wait -= dt; r.m.visible = r.wait <= 0 && dist(r, pl) < 110; if (r.m.visible && Math.hypot(r.x - pl.x, r.y - pl.y - 1.3, r.z - pl.z) < 2.5) { r.wait = 25; run[r.k] = pl.ground ? 0 : (run[r.k] || 0) + 1; api.done('rings'); burst(r.x, r.y, r.z, [0xffc300, 0xffffff], 18, 7); api.sfx.ring(run[r.k]); const all = run[r.k] === COURSES[r.k].length; api.pay(all ? 600 : 100); api.toast(all ? 'Every ring in one flight! +$6.00' : `Ring ${run[r.k]} of ${COURSES[r.k].length}. +$1.00`, 1500); } } if (pl.ground) run = {}; }

  // ---- Eggs and pets
  const eggs = EGGS.map(id => { const [x, y, z] = PETS[id].egg, o = g(), c = PETS[id].c; const s = new T.Mesh(new T.SphereGeometry(.5, 12, 10), lam(c[0] === 0xffffff ? c[2] : c[0])); s.scale.y = 1.3; s.position.y = .2; s.castShadow = true; o.add(s); mesh(0, .2, 0, .94, .14, .94, lam(0xffffff), o); o.position.set(x, y, z); return { id, o, x, y, z }; });
  const pet = () => PETS[S().petOn] || {}; let shown = '', petObj = null;
  function petBody(id) {
    const P = PETS[id], o = g(), m = (c, w, h, d, x, y, z) => mesh(x, y, z, w, h, d, lam(c), o), [a, b, c] = P.c; m(a, .56, .52, .62, 0, 0, 0); m(b, .5, .44, .46, 0, .45, .14); for (const s of [-.13, .13]) m(0x14222e, .09, .12, .05, s, .5, .39); o.wings = [];
    if (P.beak) m(0xffa200, .16, .13, .2, 0, .4, .45); if (P.ears) for (const s of [-.16, .16]) m(c, .13, P.ears * .5, .1, s, .66 + P.ears * .22, .1); if (P.tail) m(c, .16, .16, .55, 0, .06, -.5); if (P.wings) o.wings = [-1, 1].map(s => m(c, .5 * P.wings, .09, .4, s * (.25 + .24 * P.wings), .12, 0)); if (P.claws) for (const s of [-.45, .45]) m(c, .28, .26, .32, s, .1, .36); return o;
  }
  function stepPet(dt) {
    if (shown !== S().petOn) { if (petObj) scene.remove(petObj); shown = S().petOn; petObj = PETS[shown] ? petBody(shown) : null; petObj?.position.set(pl.x, pl.y + 5, pl.z); } if (!petObj) return;
    const t = performance.now(), k = 1 - Math.exp(-dt * 5); petObj.position.lerp(new T.Vector3(pl.x - Math.sin(pl.turn - .9) * 1.6, pl.y + 2.5 + Math.sin(t / 300) * .2, pl.z - Math.cos(pl.turn - .9) * 1.6), k); petObj.rotation.y = pl.turn; petObj.wings.forEach((w, i) => { w.rotation.z = Math.sin(t / 60) * .6 * (i ? 1 : -1); });
  }
  const nextEgg = () => S().eggs.find(id => !S().pets.includes(id)); let was = [pl.x, pl.z];
  function gainPet(id, title = `Your egg hatched!`) { const s = S(); if (!s.pets.includes(id)) s.pets.push(id); s.petOn = id; api.pay(0); burst(pl.x, pl.y + 2, pl.z, PARTY, 40, 8); api.sfx.good(); api.open(title, `<p class="say">Meet your ${PETS[id].name.toLowerCase()}. ${PETS[id].power}.</p><p>Swap pets any time from the menu. ${s.pets.filter(p => EGGS.includes(p)).length} of ${EGGS.length} hidden eggs hatched.</p><div class="row"><button class="go" id="next">Let’s go</button></div>`); }
  function stepEggs() {
    const s = S(), t = performance.now(); for (const e of eggs) { e.o.visible = !s.eggs.includes(e.id) && dist(e, pl) < 90; if (!e.o.visible) continue; e.o.rotation.z = Math.sin(t / 130) * .12; if (dist(e, pl) < 1.5 && Math.abs(pl.y - e.y + .5) < 1.8) { s.eggs.push(e.id); s.walk ||= 150; api.sfx.good(); burst(e.x, e.y, e.z, PARTY, 24); api.toast('You found a hidden egg! Travel 150 meters to hatch it.', 4000); api.pay(0); } }
    const d = Math.hypot(pl.x - was[0], pl.z - was[1]); was = [pl.x, pl.z]; if (nextEgg() && d < 3) { s.walk -= d; if (s.walk <= 0 && pl.ground && !boss) { const id = nextEgg(); s.walk = 150; gainPet(id); } }
  }

  // ---- King Gloop
  const LAIR = { x: -32, z: 57 }, king = gloopBody(0x59d957, 3.4); { const hat = g(king.b); wearHat({ hat, part: (m, w, h, d, x, y, z, up) => mesh(x, y, z, w, h, d, m, up) }, 'crown'); hat.position.y = 1.15; } king.o.position.set(LAIR.x, 0, LAIR.z); king.o.rotation.y = Math.PI;
  const wave = new T.Mesh(new T.RingGeometry(.93, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xff4d4d, transparent: true, opacity: .85, side: T.DoubleSide })); wave.visible = false; scene.add(wave); let boss = null;
  const NUMGEO = new T.SphereGeometry(1, 16, 12);
  function clearNums() { boss?.nums.forEach(n => scene.remove(n.o)); }
  function round() {
    clearNums(); const q = L.makeBoss(S().skills.boss.level); Object.assign(boss, { q, picks: [], clean: true, nums: q.nums.map((num, i) => { const o = g(), ball = new T.Mesh(NUMGEO, new T.MeshPhongMaterial({ color: 0x8fdcff, transparent: true, opacity: .5, shininess: 120 })); o.add(ball); const s = label(num, { size: 1.5, w: 160 }); s.material.depthTest = false; s.renderOrder = 5; o.add(s); return { num, i, o, ball, s, hit: false }; }) });
  }
  function startBoss() { const max = 5 + (pet().hearts || 0); boss = { hp: 4, hearts: max, max, nums: [], t: 0, slam: 4, wave: 0, rest: 0 }; round(); pl.x = LAIR.x; pl.z = 46.5; pl.y = .1; W.view.yaw = Math.PI; W.view.dist = 16; pl.turn = 0; api.sfx.bad(); api.toast(`Pop two bubbles that ${boss.q.verb} the number. Jump over the red waves!`, 5000); }
  function endBoss(won) {
    clearNums(); wave.visible = false; W.view.dist = 11; const s = S(), first = !s.pets.includes('gloop'); boss = null; if (won === null) return api.toast('King Gloop is resting. Come back any time.');
    if (won) { const cash = 1500 + s.skills.boss.level * 300; burst(LAIR.x, 3, LAIR.z, PARTY, 90, 13); api.pay(cash); api.done('king'); if (first) gainPet('gloop', `You beat King Gloop! +${L.money(cash)}`); else { api.sfx.good(); api.toast(`You beat King Gloop! +${L.money(cash)}`, 4000); } }
    else { api.sfx.splash(); api.open('Out of hearts', `<p>King Gloop bounced you this time. Watch for the red wave and jump just before it reaches you.</p><div class="row"><button class="go" id="next">Got it</button></div>`); }
  }
  function hitNumber(n) {
    if (!boss || n.hit || boss.rest > 0) return; n.hit = true; n.s.material.color.set(0xffc93c); boss.picks.push(n); api.sfx.ring(boss.picks.length); if (boss.picks.length < 2) return;
    const [a, b] = boss.picks, q = boss.q; if (q.isPair(a.i, b.i)) { const up = api.tried('boss', boss.clean); boss.hp--; boss.rest = 1.3; boss.wave = 0; boss.picks.forEach(p => burst(p.o.position.x, p.o.position.y, p.o.position.z, [0x8fdcff, 0xffffff], 16)); burst(LAIR.x, 3, LAIR.z, [0x59d957, 0xffffff], 40, 10); api.sfx.good(); api.toast(`${q.says(a.i, b.i)}. Direct hit!${up}`, 2600); }
    else { if (boss.clean) { boss.clean = false; api.tried('boss', false); } api.toast(`${q.says(a.i, b.i)}. He needs ${q.target}.`, 3200); api.sfx.bad(); boss.picks = []; for (const p of [a, b]) { p.hit = false; p.s.material.color.set(0xffffff); } boss.slam = Math.min(boss.slam, .7); }
  }
  function stepBoss(dt) {
    const k = boss ? 3.4 - (4 - boss.hp) * .45 : 3.4, t = performance.now() / 1000; king.o.visible = dist(LAIR, pl) < 110; let y = 0;
    if (boss) {
      boss.t += dt; if (dist(LAIR, pl) > 26 && pl.ground) return endBoss(null);
      if (boss.rest > 0) { boss.rest -= dt; if (boss.rest <= 0) { if (boss.hp <= 0) return endBoss(true); round(); boss.slam = 3; } }
      else { boss.slam -= dt; if (boss.slam < .6) y = Math.sin(Math.max(0, boss.slam) / .6 * Math.PI) * 3; if (boss.slam <= 0) { boss.slam = 3 + boss.hp * .45; boss.wave = .1; api.sfx.boom(); burst(LAIR.x, .4, LAIR.z, [0xf6dfa0, 0xffffff], 20, 9); } }
      if (boss.wave) { boss.wave += dt * 9; const d = dist(LAIR, pl); if (Math.abs(d - boss.wave) < .55 && pl.y < .7 && safe <= 0) { boss.hearts--; hurt(LAIR); if (boss.hearts <= 0) return endBoss(false); } if (boss.wave > 19) boss.wave = 0; }
      wave.visible = !!boss.wave; wave.scale.set(boss.wave, 1, boss.wave); wave.position.set(LAIR.x, .32, LAIR.z);
      boss.nums.forEach((n, i) => { const a = boss.t * .28 + i * Math.PI / 3; n.o.position.set(LAIR.x + Math.cos(a) * 7.5, 2.6 + Math.sin(boss.t * 1.6 + i) * .5 + (i % 2) * 1.2, LAIR.z + Math.sin(a) * 6 - 1); n.o.visible = !(boss.rest > 0 && n.hit); });
      king.o.rotation.y = Math.atan2(pl.x - LAIR.x, pl.z - LAIR.z);
    }
    king.o.position.y = y; const s = 1 + Math.sin(t * 3) * .04; king.b.scale.set(2 - s, s, 2 - s); king.o.scale.setScalar(k);
  }
  const bossText = () => boss && (boss.rest > 0 ? 'Direct hit!' : `${boss.picks[0] ? boss.picks[0].num : '?'} ${boss.q.sign} ? = ${boss.q.target}<small>${'♥'.repeat(boss.hearts)}${'♡'.repeat(Math.max(0, boss.max - boss.hearts))}  King: ${boss.hp} to go</small>`);

  // ---- Glider, hoverboard and blaster on the player
  const wing = g(pl.root); for (const s of [-1, 1]) { const w = mesh(s * 1.35, 3.6, -.1, 2.7, .12, 1.5, lam(s > 0 ? 0xffc93c : 0xff4d4d), wing); w.rotation.z = s * -.14; } mesh(0, 3.1, -.1, .1, 1.1, .1, lam(0xffffff), wing);
  const board = g(pl.root); mesh(0, .08, 0, .9, .14, 2.3, lam(0x5b2bd0), board); mesh(0, .02, 0, .7, .08, 2.6, new T.MeshBasicMaterial({ color: 0x7ff6ff }), board);
  const gun = g(pl.arms[1]); mesh(0, -1.05, .02, .22, .5, .26, lam(0x35b8e0), gun); mesh(0, -1.36, .02, .32, .16, .34, lam(0xffc93c), gun);
  let dust = 0;
  function stepLook(dt) {
    wing.visible = pl.gliding; board.visible = pl.boarding; gun.visible = true; pl.blast = Math.max(0, (pl.blast || 0) - dt); if (pl.blast) pl.arms[1].rotation.x = -1.6; if (pl.gliding) pl.arms.forEach(a => { a.rotation.x = -2.9; }); if (pl.boarding) { pl.legs[0].rotation.x = .25; pl.legs[1].rotation.x = -.25; }
    pl.root.visible = safe <= 0 || Math.floor(safe * 12) % 2 === 0; dust -= dt; if (dust < 0 && pl.speed > 9 && (pl.ground || pl.gliding)) { dust = .07; burst(pl.x, pl.y + (pl.gliding ? 3.4 : .15), pl.z, pl.boarding ? [0x7ff6ff, 0xffffff] : pl.gliding ? [0xffffff] : [0xf4ead0], 1, 1.4); }
  }

  // ---- Day and night: a full day lasts six minutes
  const stars = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); { const a = []; for (let i = 0; i < 420; i++) { const u = rand(0, 7), v = rand(.12, 1.5); a.push(Math.cos(u) * Math.cos(v) * 340, Math.sin(v) * 340, Math.sin(u) * Math.cos(v) * 340); } stars.geometry.setAttribute('position', new T.Float32BufferAttribute(a, 3)); scene.add(stars); }
  const moon = new T.Mesh(new T.SphereGeometry(13, 16, 12), new T.MeshBasicMaterial({ color: 0xfff7d6, fog: false })); scene.add(moon);
  const post = lam(0x3b4a5a), glow = new T.MeshLambertMaterial({ color: 0xfff0b0, emissive: 0xffc94d, emissiveIntensity: 0 }); for (const [x, z] of [[-5, -4], [6, -2], [17, 15], [8, 16], [-22, 0], [-44, 6], [-52, -4], [-76, 10], [42, -16], [52, 9], [64, -18], [42, -40], [58, -52], [8, -40], [100, 0], [112, 22], [146, 14], [100, 58], [138, 58], [120, 104], [66, 72], [50, 50], [24, 74]]) { mesh(x, 1.6, z, .18, 3.2, .18, post); mesh(x, 3.4, z, .55, .6, .55, glow).castShadow = false; }
  const DAY = new T.Color(0xbdeaff), DUSK = new T.Color(0xffb489), NIGHT = new T.Color(0x1a2f5e), fog = new T.Color(); let clock = 40;
  function stepSky(dt) {
    clock = (clock + dt) % 360; const h = clock / 360, n = Math.max(0, Math.min(1, h < .6 ? 0 : h < .68 ? (h - .6) / .08 : h < .92 ? 1 : (1 - h) / .08)), dusk = 1 - Math.abs(n * 2 - 1); fog.copy(DAY).lerp(NIGHT, n).lerp(DUSK, dusk * .55); scene.fog.color.copy(fog); W.setSky(n, fog, dusk);
    stars.material.opacity = n; stars.visible = n > .02; stars.position.set(pl.x, 0, pl.z); moon.visible = n > .05; moon.position.set(pl.x - 150, 60 + n * 90, pl.z - 220); glow.emissiveIntensity = n * 1.3;
  }

  return {
    shoot, startBoss, pet, burst, gainPet, inFight: () => !!boss, bossText, nextEgg, EGGS, LAIR, gloops, rings, eggs, setClock: v => { clock = v; }, get boss() { return boss; }, party: () => burst(pl.x, pl.y + 2, pl.z, PARTY, 36, 8), blocked,
    step(dt, live) {
      cool -= dt; comboT -= dt; safe -= dt;
      if (live) { if (push) { if ((push.t -= dt) < 0) push = null; else W.shove(push.x * dt, push.z * dt); } for (const q of gloops) stepGloop(q, dt); stepShots(dt); stepRings(dt); stepEggs(); stepBoss(dt); target = findTarget(); } else { target = null; if (!boss) stepBoss(dt); }
      aim.visible = !!target; if (target) { const c = centre(target); aim.position.set(c.x, c.y, c.z); aim.scale.setScalar(target.num !== undefined ? 1.25 : 1.05); aim.quaternion.copy(W.camera.quaternion); }
      bits.forEach((b, i) => { if (b.life <= 0) return; b.life -= dt; b.vy -= 16 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; M.position.set(b.x, b.y, b.z); M.rotation.set(b.life * 9, b.life * 7, 0); M.scale.setScalar(b.life > 0 ? b.size * Math.min(1, b.life * 3) : 0); M.updateMatrix(); spark.setMatrixAt(i, M.matrix); }); spark.instanceMatrix.needsUpdate = true;
      stepPet(dt); stepSky(dt);
    }, look: stepLook,
  };
}
