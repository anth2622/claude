// Football you play with your own hands: three plays to reach the end zone, seen from the sideline.
import * as G from './gl.js';
import { figure, pose, shadow, football, crowd, banner, dark, light, TAU } from './art.js';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const WIDE = 24; // yards across the strip of field you play on
const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rnd = (a, b) => a + Math.random() * (b - a);

export class Field {
  // o: { role, me, foe, mate (looks), skills, guard, energy, home, away, done(result), sound(name), last }
  // For drills and scenarios: { goal: yards to the end zone, single: one play, crew: 'one' | 'none' | 'cover', catchEnds, title, quick }
  constructor(o) {
    Object.assign(this, o); this.goal = o.goal || 22 + Math.floor(Math.random() * 20); this.k = {}; this.start = this.goal; this.down = 1;
    this.x = { type: 'drive', plays: 0, good: 0, yds: 0, long: 0, td: false, to: false, fg: false };
    this.tired = 0.86 + 0.14 * o.energy; this.setup();
  }
  setup() { // x is yards past the line of scrimmage, y is yards from the far sideline
    const mid = 12, qb = this.role === 'quarterback', wr = this.role === 'receiver';
    this.t = 0; this.wait = this.down === 1 ? 0.8 : 0.6; this.ending = 0; this.msg = ''; this.ph = 0; this.air = null; this.juke = 0; this.cool = 0; this.caught = false; this.passT = rnd(1.1, 1.9);
    const man = (x, y, k = {}) => ({ x, y, face: 1, stun: 0, down: 0, ...k });
    this.line = [8.5, 11, 13.5, 16].map(y => man(-0.8, y));
    this.foes = this.line.map((b, i) => man(0.8, b.y, { face: -1, held: b, shed: rnd(1.6, 4) - this.guard * 0.007 + (qb ? 0.7 : 0) }));
    this.foes.push(man(5.5, rnd(6, 11), { face: -1, lag: rnd(0.5, 1.1) }), man(6.5, rnd(13, 19), { face: -1, lag: rnd(0.5, 1.1) }));
    this.mates = [];
    this.qb = man(-5, mid);
    if (qb) {
      this.p = this.qb;
      const routes = [[2.5, 9], [21.5, 14], [18.5, 5]].map(([y, deep], i) => man(-0.3, y, { route: true, deep: deep + rnd(-2, 4), cut: rnd(-1, 1) > 0 ? 1 : -1, id: i + 1, v: rnd(6.2, 7.4) }));
      this.mates = routes; for (const r of routes) this.foes.push(man(rnd(2.5, 5), r.y, { face: -1, cover: r, soft: rnd(0.4, 2.6) }));
    } else if (wr) {
      this.p = man(-0.3, 3.5); this.foes.push(man(4.2, 3.8, { face: -1, cover: this.p, soft: rnd(0, 0.7) }), man(13, 9, { face: -1, lag: 0.8 }));
    } else { this.p = man(-6.5, mid + rnd(-1.5, 1.5)); this.foes.push(man(12, rnd(7, 17), { face: -1, lag: 1.2 })); this.line.push(man(-3.5, this.p.y - 1, { lead: true }), man(-1, this.p.y + (this.p.y > 12 ? 3 : -3), { lead: true })); }
    if (this.crew === 'none') this.foes = [];
    if (this.crew === 'cover') { this.foes = this.foes.filter(f => f.cover); }
    if (this.crew === 'one') { this.foes = [man(rnd(6, 8), 12 + rnd(-3, 3), { face: -1, lag: 0.1 })]; this.p.x = -2; }
    if (this.crew) this.line = [];
    this.has = qb ? 'qb' : wr ? 'other' : 'me'; this.cam = this.p.x;
  }
  call(msg, gain, o = {}) {
    if (this.ending) return;
    gain = Math.round(Math.min(gain, this.goal)); const x = this.x;
    x.plays++; if (o.good) { x.good++; x.yds += gain; x.long = Math.max(x.long, gain); }
    this.gain = gain; this.msg = msg; this.win = o.td || (o.good && gain >= 10) || false; this.ending = this.quick ? 0.9 : o.td ? 1.6 : 1; if (o.td) x.td = true; if (o.to) x.to = true;
    this.over = o.td || o.to || this.down >= 3 || this.goal - gain < 1;
    this.sound(this.win ? 'cheer' : o.to ? 'groan' : 'thud');
  }
  after() {
    if (this.single) { this.ending = 99; return this.done(this.x); }
    this.goal = Math.min(60, this.goal - this.gain);
    if (!this.over) { this.down++; return this.setup(); }
    if (!this.x.td && !this.x.to && !this.kicked) {
      const p = clamp(1.02 - this.goal * 0.016, 0, 0.97); this.kicked = true; this.ending = 1.2;
      if (this.goal <= 42) { this.x.fg = Math.random() < p; this.msg = this.x.fg ? `${Math.round(this.goal + 17)}-yard field goal is good! +3` : 'Field goal is no good'; this.win = this.x.fg; this.sound(this.x.fg ? 'cheer' : 'groan'); return; }
      this.msg = 'Too far for a field goal';
      return;
    }
    this.ending = 99; this.done(this.x);
  }
  step(dt, inp) {
    this.ph += dt * 11;
    if (this.wait > 0) { this.wait -= inp.x || inp.y ? dt * 4 : dt; return; } // move and the ball is snapped
    if (this.ending) { this.ending -= dt; if (this.ending < 0.7 && ['a', '1', '2', '3'].some(k => inp.hit(k))) this.ending = 0; for (const f of [...this.foes, this.p, ...this.mates]) if (f.hit) f.down = Math.min(1, f.down + dt * 5); if (this.ending <= 0) this.after(); return; }
    this.t += dt; this.cool -= dt; this.juke -= dt;
    const { p } = this, k = this.skills;
    const v = (6 + k.speed * 0.032) * this.tired * (this.has === 'me' ? 1 : this.has === 'qb' ? 0.78 : 1.02) * (this.juke > 0 ? 1.35 : 1);
    const n = Math.hypot(inp.x, inp.y) || 1; let ax = inp.x / n, ay = inp.y / n;
    if (!inp.x && !inp.y && this.has === 'me') { ax = 0.55; } // keeps the runner drifting upfield
    p.x = Math.max(-11, p.x + ax * v * dt); p.y = clamp(p.y + ay * v * dt * 0.92, -0.5, WIDE + 0.5); if (ax) p.face = ax < 0 ? -1 : 1; p.moving = !!(ax || ay);
    this.others(dt);
    if (this.has === 'me') this.running(dt, inp); else if (this.has === 'qb') this.passing(dt, inp); else if (this.has === 'other') this.waiting(); else if (this.has === 'air') this.flying(dt, inp);
  }
  others(dt) {
    const { p } = this, g = this.guard, carrier = this.has === 'qb' || this.has === 'me' ? p : this.has === 'air' ? this.air : this.qb, vf = (5.9 + g * 0.028) * (this.role === 'runner' ? 0.88 : 1);
    for (const r of this.mates) if (r.route && !r.gone) { if (r.x < r.deep) r.x += r.v * dt; else { r.y = clamp(r.y + r.cut * r.v * 0.8 * dt, 1.5, WIDE - 1.5); r.x += r.v * 0.3 * dt; } r.moving = true; }
    for (const b of this.line) {
      if (!b.lead) { if (this.has === 'me') b.x += dt * 1.1; continue; }
      if (this.foes.some(f => f.held === b)) { b.x += dt * 1.5; continue; } // lead blockers hunt for the next tackler
      const f = this.foes.filter(f => !f.held && f.stun <= 0 && f.x > p.x - 1).sort((a, c) => hyp(a, p) + hyp(a, b) * 0.6 - hyp(c, p) - hyp(c, b) * 0.6)[0];
      const tx = f ? f.x : p.x + 4, ty = f ? f.y : p.y, d = Math.hypot(tx - b.x, ty - b.y) || 1, sp = 7.6 * dt; b.x += (tx - b.x) / d * Math.min(d, sp); b.y += (ty - b.y) / d * Math.min(d, sp); b.moving = true;
      if (f && d < 1.2) { f.held = b; f.shed = rnd(0.9, 1.8) - g * 0.005; }
    }
    for (const f of this.foes) {
      f.stun -= dt; if (f.stun > 0) continue; f.moving = true;
      const go = (x, y, s) => { const d = Math.hypot(x - f.x, y - f.y); if (d > 0.05) { f.x += (x - f.x) / d * Math.min(d, s * dt); f.y += (y - f.y) / d * Math.min(d, s * dt); if (Math.abs(x - f.x) > 0.3) f.face = x > f.x ? 1 : -1; } };
      if (f.held) { f.shed -= dt; if (f.shed <= 0) f.held = null; else { f.x = f.held.x + 1.1; f.y = f.held.y + Math.sin(this.t * 3 + f.y) * 0.02; continue; } }
      if (f.cover && this.has !== 'me') {
        const c = f.cover; if (this.has === 'air' && hyp(f, this.air.to) < 7) go(this.air.to.x, this.air.to.y, vf * 0.93);
        else go(c.x + (c.x < f.x - 1 ? 1.2 : -0.2) + f.soft * 0.5, c.y + (c.y < 12 ? f.soft * 0.6 : -f.soft * 0.6), vf * 0.98);
        continue;
      }
      if (this.has === 'air' || (this.has === 'qb' && f.lag !== undefined && p.x < 0)) { if (f.lag !== undefined) go(f.x + 0.2, f.y + Math.sin(this.t + f.x) * 0.5, 2); continue; }
      if (f.lag > 0) { f.lag -= dt; go(f.x - 1, f.y, 2.5); continue; }
      const lead = clamp(hyp(f, carrier) / 9, 0, 0.9), rush = this.has === 'qb' || this.has === 'other' ? 0.72 : 1; // chasers aim ahead of the runner
      go(carrier.x + lead * (carrier.moving ? 5 : 0), carrier.y, vf * rush);
    }
    for (let i = 0; i < this.foes.length; i++) for (let j = 0; j < i; j++) { const a = this.foes[i], b = this.foes[j], d = hyp(a, b); if (d < 1 && d > 0) { const q = (1 - d) / 2 / d; a.x += (a.x - b.x) * q; a.y += (a.y - b.y) * q; b.x -= (a.x - b.x) * q; b.y -= (a.y - b.y) * q; } }
  }
  running(dt, inp) {
    const { p } = this, k = this.skills, g = this.guard;
    if (inp.hit('a') && this.cool <= 0) { this.cool = 1.3; this.juke = 0.38; this.sound('squeak'); }
    if (p.x >= this.goal) return this.call('Touchdown! +7', this.goal, { good: true, td: true });
    if (p.y < 0 || p.y > WIDE) return this.call(p.x < 0 ? `Out of bounds, ${Math.round(p.x)}` : `Out of bounds, +${Math.round(p.x)}`, p.x, { good: true });
    for (const f of this.foes) {
      if (f.stun > 0 || hyp(f, p) > (f.held ? 0.75 : 0.95)) continue;
      const slip = this.juke > 0 ? 0.45 + k.moves * 0.0055 - g * 0.0018 : 0.2 + k.power * 0.006 - g * 0.0022 + (f.held ? 0.25 : 0);
      if (Math.random() < slip) { f.stun = 1.5; this.pop = [this.juke > 0 ? 'Juked!' : 'Broke the tackle!', this.t]; continue; }
      if (Math.random() < 0.05 - k.ball * 0.00045) { p.hit = f.hit = true; return this.call('Fumble! They recover', p.x, { to: true }); }
      p.hit = f.hit = true; const y = Math.round(p.x);
      return this.call(y > 0 ? `Tackled, +${y} yards` : y < 0 ? `Tackled for a loss of ${-y}` : 'No gain', p.x, { good: true });
    }
  }
  passing(dt, inp) {
    const { p } = this;
    for (const f of this.foes) if (!f.stun || f.stun <= 0) if (!f.held && !f.cover && hyp(f, p) < 0.95) { if (Math.random() < 0.05 + this.skills.power * 0.004) { f.stun = 1; continue; } p.hit = f.hit = true; return this.call('Sacked!', Math.max(-9, p.x), {}); }
    if (p.x > 0.3) { this.has = 'me'; this.pop = ['You take off running', this.t]; return; }
    for (const r of this.mates) if (inp.hit(String(r.id))) return this.toss(p, r);
  }
  // Which receivers are open right now: distance to the nearest defender
  room(r) { return Math.min(...this.foes.map(f => hyp(f, r))); }
  toss(from, r) {
    const T = clamp(hyp(from, r) / 21, 0.45, 1.35), miss = this.role === 'quarterback' ? Math.max(0, 2.4 - this.skills.ball * 0.026) : 0.6;
    const to = { x: r.x + (r.x < r.deep ? r.v * T : r.v * 0.3 * T) + rnd(-miss, miss), y: clamp(r.y + (r.x + r.v * T * 0.5 < r.deep ? 0 : r.cut * r.v * 0.6 * T) + rnd(-miss, miss), 0.8, WIDE - 0.8) };
    if (this.role === 'quarterback') { this.p = r; this.pop = ['You are the receiver now', this.t]; } // you play the catch too
    r.gone = true; this.has = 'air'; this.air = { x: from.x, y: from.y, sx: from.x, sy: from.y, to, t: 0, T, r, z: 0 }; this.sound('shot');
  }
  waiting() { // you are the receiver, running your route
    if (this.t < this.passT) return;
    const p = this.p, T = clamp(hyp(this.qb, p) / 17, 0.85, 1.6), lead = p.moving ? p.x + 4 * T : p.x + 1;
    this.has = 'air'; this.air = { x: this.qb.x, y: this.qb.y, sx: this.qb.x, sy: this.qb.y, t: 0, T, z: 0, me: true, to: { x: Math.min(lead + rnd(-1.5, 1), this.goal + 5), y: clamp(p.y + rnd(-3, 4), 1.5, WIDE - 1.5) } }; this.sound('shot');
  }
  flying(dt, inp) {
    const a = this.air, { x, p } = this; a.t += dt / a.T; const t = Math.min(1, a.t); a.x = a.sx + (a.to.x - a.sx) * t; a.y = a.sy + (a.to.y - a.sy) * t; a.z = 4 * t * (1 - t) * (2 + a.T * 2) + 1.4;
    const k = this.skills, g = this.guard;
    if (a.r && !inp.x && !inp.y) { const r = a.r, d = Math.hypot(a.to.x - r.x, a.to.y - r.y), s = Math.min(d, r.v * 1.12 * dt); if (d > 0.05) { r.x += (a.to.x - r.x) / d * s; r.y += (a.to.y - r.y) / d * s; } }
    if (a.me) {
      const d = hyp(this.p, a.to), left = (1 - a.t) * a.T, win = 0.1 + k.ball * 0.0022;
      if (inp.hit('a') && !a.tried) { a.tried = true; if (Math.abs(left) < win && d < 2.2) a.grab = true; else a.why = d >= 2.2 ? 'Too far from the ball' : 'Reached too early'; }
      if (a.t < 1) return; if (!a.tried && a.t < 1 + win * 0.6 / a.T && d < 2.2) return;
      const press = this.room(this.p) < 1.1, ok = a.grab && Math.random() < 0.62 + k.ball * 0.0038 - (press ? 0.4 - k.ball * 0.0028 : 0);
      if (ok && this.catchEnds) { x.caught = true; return this.call('Caught it!', p.x, { good: true }); }
      if (ok) { this.has = 'me'; this.pop = ['Caught it!', this.t]; for (const f of this.foes) if (f.cover) { f.cover = null; f.stun = 0; f.lag = 0; } this.sound('swish'); return; }
      if (a.grab && press && Math.random() < 0.1 + g * 0.0008) return this.call('Intercepted!', 0, { to: true });
      return this.call(a.why || (a.grab ? 'Broken up' : 'Dropped. Press Catch when it lands'), 0);
    }
    if (a.t < 1) return;
    const r = a.r, near = Math.min(...this.foes.filter(f => f.stun <= 0).map(f => hyp(f, a.to))), d = hyp(r, a.to);
    const catchIt = clamp(0.62 + k.ball * 0.0035 + (near - 1.6) * 0.16 - d * 0.22, 0.04, 0.97);
    if (Math.random() < catchIt) {
      if (this.catchEnds) { x.caught = true; return this.call('Complete!', r.x, { good: true }); }
      this.has = 'me'; this.p = r; r.gone = false; r.route = false; this.pop = ['Caught! Now run', this.t]; this.sound('swish');
      for (const f of this.foes) { if (f.cover) { f.stun = f.cover === r ? 0.4 : 0; f.cover = null; } if (f.lag) f.lag = 0; } this.qb.idle = true; return;
    }
    if (near < 1.4 && Math.random() < 0.24 + g * 0.002 - k.ball * 0.0022) return this.call('Intercepted!', 0, { to: true });
    this.call(near < 1.6 ? 'Broken up' : 'Incomplete', 0);
  }

  draw(c, w, h) { if (G.ready()) this.solid(c, w, h); else this.flat(c, w, h); }
  solid(c, w, h) {
    G.begin('football', this.home, this.away);
    const { p, k: K } = this, g = this.goal, wx = x => x - g, wz = y => y - 12, view = clamp(w / 26, 19, 33), size = 1.5, qbRole = this.role === 'quarterback';
    const all = [...this.line.map(q => ({ q, k: 'line' })), ...this.foes.map(q => ({ q, k: 'foe' })), ...this.mates.map(q => ({ q, k: 'mate' }))]; if (!this.crew || qbRole || this.role === 'receiver') all.push({ q: this.qb, k: 'mate' }); if (!all.some(a => a.q === p)) all.push({ q: p, k: 'me' });
    let held = null; const labels = [];
    all.forEach(({ q, k }, i) => {
      const mine = q === p, isMe = qbRole ? q === this.qb : k === 'me', has = mine && (this.has === 'me' || this.has === 'qb'), qbHold = q === this.qb && this.has === 'other', blocking = (k === 'line' && !q.lead) || (k === 'foe' && q.held) || (q.lead && this.foes.some(f => f.held === q));
      let ps = 'run'; if (this.wait > 0) ps = k === 'line' && !q.lead ? 'stance' : k === 'foe' && q.held ? 'stance' : 'ready'; else if (blocking) ps = 'block'; else if (has) ps = this.has === 'qb' ? (q.moving ? 'carry' : 'throw') : 'carry'; else if (q === this.qb) ps = 'throw'; else if (!q.moving) ps = 'ready'; else if (mine && this.has === 'air' && this.air.t > 0.72) ps = 'jump';
      if (this.ending && !q.hit) ps = this.x.td && k !== 'foe' ? 'cheer' : 'idle';
      const look = k === 'foe' ? { ...this.foe, skin: ['#8a5533', '#e0ac7e', '#5b3620', '#bd8052'][i % 4], number: 40 + (this.foes.indexOf(q) * 7) % 50 } : isMe ? this.me : { ...this.mate, skin: ['#5b3620', '#f6d3b3', '#8a5533'][i % 3], number: q === this.qb ? 12 : q.id ? 80 + q.id : 60 + this.line.indexOf(q) };
      const face = q.face > 0 ? (mine && this.ending && this.x.td ? -1 : -0.3) : Math.PI + 0.3, dy = q.py === undefined ? 0 : clamp((q.y - q.py) * 9, -0.9, 0.9); q.py = q.y;
      const hand = G.put(isMe ? 'me' : k + (k === 'foe' ? this.foes.indexOf(q) : k === 'line' ? this.line.indexOf(q) : q.id || 'qb'), look, wx(q.x), 0, wz(q.y), face - dy * (q.face > 0 ? 1 : -1), ps, this.ph + q.y, { size, down: Math.max(q.down, q.stun > 0.2 && k === 'foe' ? 0.55 : 0) });
      if (mine) G.ring(wx(q.x), wz(q.y), 1.05, '#ffd83a'); if ((has || qbHold) && !(this.ending && this.x.to)) held = hand;
      if (q.id && this.has === 'qb' && this.wait <= 0 && !this.ending) { const r = this.room(q), col = r > 2.6 ? '#3ddc74' : r > 1.5 ? '#ffe27a' : '#ff8c78'; G.ring(wx(q.x), wz(q.y), 1.1, col); labels.push([q, col]); }
    });
    if (this.has === 'air' && !this.ending) { const a = this.air, left = Math.max(0, 1 - a.t); G.ring(wx(a.to.x), wz(a.to.y), 1.5, '#ffffff'); G.ring(wx(a.to.x), wz(a.to.y), 1.5 + left * 4.5, '#ffd83a'); G.putBall(wx(a.x), a.z * 1.05, wz(a.y), this.t * 16, -Math.atan2(a.to.y - a.sy, a.to.x - a.sx)); }
    else if (held) G.putBall(held.r.x, held.r.y + 0.06, held.r.z, 0, -0.4);
    G.lineAt(-this.goal); if (this.ending && this.win) G.cheer(this.x.td || this.x.fg ? 2 : 1);
    const focus = this.has === 'air' ? (p.x + this.air.x) / 2 : p.x, want = wx(focus + view * (qbRole && this.has !== 'me' ? 0.24 : 0.17)), wantZ = wz(p.y) * (w < h ? 0.45 : 0.3); if (K.x === undefined || (this.wait > 0 && this.t === 0)) { K.x = want; K.z = wantZ; } K.x += (want - K.x) * 0.09; K.z += (wantZ - K.z) * 0.06;
    const td = this.ending && this.x.td; K.d = (K.d ?? 1) + ((td ? 0.62 : 1) - (K.d ?? 1)) * 0.05; const D = Math.max(view / (0.536 * w / h), 27) * K.d;
    G.camera([K.x - D * 0.12, D * 0.5, K.z + D * 0.86], [K.x, 1, K.z - (w < h ? 0 : 0.8)]); G.show(c, w, h);
    for (const [q, col] of labels) { const u = G.spot(wx(q.x), 2.05 * size + 0.9, wz(q.y), w, h), b = G.spot(wx(q.x), 1, wz(q.y), w, h), r = clamp(w * 0.022, 15, 21); q.sx = u.x; q.sy = (u.y + b.y) / 2; c.fillStyle = '#1c0c16'; c.beginPath(); c.arc(u.x, u.y, r + 2.5, 0, TAU); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(u.x, u.y, r, 0, TAU); c.fill(); c.fillStyle = '#1c0c16'; c.font = `${r * 1.2}px Graduate, Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.id, u.x, u.y + 1); }
    this.hud(c, w, h);
  }
  hud(c, w, h) {
    const size = clamp(w * 0.043, 17, 36), y = Math.max(h * 0.12, 34);
    if (this.wait > 0) banner(c, this.title || (this.last && this.down === 1 ? 'Last drive!' : `Play ${this.down} of 3, ${Math.round(this.goal)} yards to go`), w / 2, y, size);
    else if (this.ending && this.msg) banner(c, this.msg, w / 2, y, size, this.win ? '#1c0c16' : '#fff', this.win ? '#ffe27a' : undefined);
    else if (this.pop && this.t - this.pop[1] < 0.9 && this.t >= this.pop[1]) banner(c, this.pop[0], w / 2, y, size * 0.85);
    else if (this.has === 'air' && this.air.me) banner(c, 'Get to the circle and press Catch', w / 2, y, size * 0.8);
  }
  flat(c, w, h) { // for browsers without 3D
    const view = clamp(w / 26, 23, 34), m = w / view, wall = h * 0.3, low = h * 0.95, dy = (low - wall) / (WIDE + 2);
    const focus = this.has === 'air' ? (this.p.x + this.air.x) / 2 : this.p.x, want = focus + view * (this.role === 'quarterback' && this.has !== 'me' ? 0.27 : 0.2);
    this.cam += (want - this.cam) * 0.09; if (this.wait > 0) this.cam = want;
    const X = (x, y = 12) => w / 2 + (x - this.cam) * m + (y - 12) * -m * 0.07, Y = y => wall + (y + 1) * dy, S = y => clamp(m * 1.55, 24, h * 0.125) * (0.86 + 0.28 * y / WIDE);
    crowd(c, w, wall, this.home.color, this.home.trim, this.cam * m * 0.6, clamp(m * 0.9, 11, 22));
    c.fillStyle = this.home.color; c.fillRect(0, wall - h * 0.045, w, h * 0.045); c.fillStyle = this.home.trim; c.fillRect(0, wall - h * 0.05, w, 3);
    // Mown stripes every five yards, counted from the goal line
    c.fillStyle = '#3c9a4b'; c.fillRect(0, wall, w, h - wall);
    const strip = (a, b, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(X(a, -1), wall); c.lineTo(X(b, -1), wall); c.lineTo(X(b, 26), h); c.lineTo(X(a, 26), h); c.fill(); };
    const first = Math.floor((this.cam - view) / 5), G = this.goal, off = ((G % 5) + 5) % 5;
    for (let i = first; i < first + Math.ceil(view / 5) * 2 + 2; i++) { const a = i * 5 + off; if (a >= G) break; if (Math.round((G - a) / 5) % 2) strip(a, Math.min(a + 5, G), '#338a42'); }
    strip(G, G + 10, this.away.color); strip(G + 10, G + 60, '#2a6f38');
    c.save(); c.translate(X(G + 5), (wall + low) / 2); c.rotate(-Math.PI / 2); c.fillStyle = this.away.trim; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${Math.min(m * 4.4, (low - wall) / this.away.nick.length * 1.1)}px Graduate, Georgia, serif`; c.fillText(this.away.nick.toUpperCase(), 0, 0); c.restore();
    const yard = (x, col, wd) => { c.strokeStyle = col; c.lineWidth = wd; c.beginPath(); c.moveTo(X(x, -1), wall); c.lineTo(X(x, 26), h); c.stroke(); };
    for (let i = first; i < first + 24; i++) { const a = i * 5 + off, n = Math.round(G - a); if (n <= 0) break; yard(a, 'rgba(255,255,255,.72)', 2); if (n % 10 === 0 && n <= 50) { c.fillStyle = 'rgba(255,255,255,.85)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `${clamp(m * 1.5, 16, 40)}px Graduate, Georgia, serif`; c.fillText(n, X(a, 21), Y(21.5)); } }
    yard(G, '#fff', 6); yard(0, '#ffe27a', 4);
    c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, Y(-0.4)); c.lineTo(w, Y(-0.4)); c.moveTo(0, Y(WIDE + 0.4)); c.lineTo(w, Y(WIDE + 0.4)); c.stroke();
    // Goal posts
    const gx = X(G + 10, 12), gy = Y(12), gs = m; c.strokeStyle = '#ffd23f'; c.lineWidth = Math.max(3, m * 0.22); c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx, gy - gs * 3); c.moveTo(gx + gs * 0.7, gy - gs * 4.4); c.lineTo(gx - gs * 0.7, gy - gs * 1.8); c.moveTo(gx + gs * 0.7, gy - gs * 4.4); c.lineTo(gx + gs * 0.7, gy - gs * 8.4); c.moveTo(gx - gs * 0.7, gy - gs * 1.8); c.lineTo(gx - gs * 0.7, gy - gs * 5.8); c.stroke();
    // Where the ball comes down
    if (this.has === 'air' && !this.ending) {
      const a = this.air, x = X(a.to.x, a.to.y), y = Y(a.to.y), left = Math.max(0, 1 - a.t); c.strokeStyle = '#fff'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(x, y, m * 1.5, m * 0.6, 0, 0, TAU); c.stroke(); c.strokeStyle = '#ffe27a'; c.beginPath(); c.ellipse(x, y, m * (1.5 + left * 4), m * (0.6 + left * 1.6), 0, 0, TAU); c.stroke();
    }
    const all = [...this.line.map(q => ({ q, k: 'line' })), ...this.foes.map(q => ({ q, k: 'foe' })), ...this.mates.map(q => ({ q, k: 'mate' })), { q: this.qb, k: 'mate' }];
    if (!all.some(a => a.q === this.p)) all.push({ q: this.p, k: 'me' });
    all.sort((a, b) => a.q.y - b.q.y);
    for (const { q, k } of all) {
      const x = X(q.x, q.y), y = Y(q.y), s = S(q.y); if (x < -s * 2 || x > w + s * 2) continue;
      const mine = q === this.p, isMe = this.role === 'quarterback' ? q === this.qb : k === 'me', ball = mine && (this.has === 'me' || this.has === 'qb'), qbHold = q === this.qb && this.has === 'other';
      shadow(c, x, y, s);
      if (mine) { c.strokeStyle = '#ffe27a'; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, s * 0.6, s * 0.19, 0, 0, TAU); c.stroke(); }
      let ps = 'run'; if (this.wait > 0) ps = 'block'; else if ((k === 'line' && !q.lead) || (k === 'foe' && q.held)) ps = 'block'; else if (ball) ps = this.has === 'qb' ? (q.moving ? 'carry' : 'throw') : 'carry'; else if (q === this.qb) ps = 'throw'; else if (!q.moving) ps = 'set'; else if (mine && this.has === 'air' && this.air.t > 0.75) ps = 'jump';
      if (this.ending && !q.hit) ps = this.x.td && k !== 'foe' ? 'cheer' : 'idle';
      const look = k === 'foe' ? { ...this.foe, number: 40 + (this.foes.indexOf(q) * 7) % 50 } : isMe ? this.me : { ...this.mate, number: q === this.qb ? 12 : q.id ? 80 + q.id : 60 + this.line.indexOf(q) };
      const hand = figure(c, x, y, s, look, pose(ps, this.ph + q.y), q.face, Math.max(q.down, q.stun > 0.2 && k === 'foe' ? 0.35 : 0));
      if ((ball || qbHold) && !q.down) football(c, hand.x, hand.y - s * 0.04, s * 0.13);
      if (q.id && this.has === 'qb' && this.wait <= 0 && !this.ending) {
        const r = this.room(q), open = r > 2.6; c.fillStyle = open ? '#3ddc74' : r > 1.5 ? '#ffe27a' : '#ff8c78'; c.beginPath(); c.arc(x, y - s * 2.55, clamp(s * 0.4, 13, 22), 0, TAU); c.fill(); q.sx = x; q.sy = y - s;
        c.fillStyle = '#1c0c16'; c.font = `${clamp(s * 0.46, 15, 26)}px Graduate, Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.id, x, y - s * 2.53);
      }
    }
    if (this.has === 'air' && !this.ending) football(c, X(this.air.x, this.air.y), Y(this.air.y) - this.air.z * m * 0.8, clamp(m * 0.26, 5, 10), this.t * 5);
    this.hud(c, w, h);
  }
}
