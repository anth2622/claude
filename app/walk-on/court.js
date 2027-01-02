// Basketball you play with your own hands: one possession at a time, side on, one against one with a teammate to pass to.
import * as G from './gl.js';
import { figure, pose, shadow, basketball, crowd, banner, dark, light, TAU } from './art.js';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const HARDER = 0.95; // shooting difficulty: 1 is the first release, lower is harder
const RIM = 12.1, RIMY = 3.05, LINE = 5.6, W = 13.4; // meters: rim, three-point line, width of the view

export class Court {
  // o: { type, me, foe, mate (looks), skills, guard, energy, height, home, away, done(result), sound(name) }
  // For drills and scenarios: { open: no defender, spot: where you start, fast, solo: no teammate, clock, title, quick }
  constructor(o) {
    Object.assign(this, o); this.t = 0; this.wait = 0.55; this.k = {}; this.ending = 0; this.msg = ''; this.clock = o.clock || 9; this.ph = 0; this.trail = []; this.netT = 0; this.shake = 0;
    this.x = { type: o.type, pts: 0 };
    this.mateX = 6.4 + Math.random() * 3; this.mateOpen = false; this.mateT = 0.6 + Math.random();
    const you = o.type === 'offense';
    this.p = { x: you ? 2.4 : 5.6, y: 0, vy: 0, face: you ? 1 : -1, mode: 'move' };
    this.d = { x: you ? 5.2 : 2.2, y: 0, vy: 0, face: you ? -1 : 1, frozen: 0, mode: 'move' };
    this.ball = { mode: you ? 'me' : 'foe', x: 0, y: 1 };
    this.meter = null; this.cool = 0; this.dash = 0; this.stuck = 0; this.lag = [];
    // In shooting drills you can run anywhere on the half court (z is toward the camera); needs the 3D view
    this.roam = !!o.open && (o.roam ?? G.ready()); this.p.z = 0; this.p.yaw = 0; this.dir = [1, 0];
    if (o.spot) { const [x, z] = [].concat(o.spot, 0); this.p.x = x; if (this.roam) { this.p.z = z; this.clock = 20; } }
    if (o.fast) { this.p.x = 3.6; this.d.x = 1.8; this.d.frozen = 0.35; this.clock = 6; }
    if (o.open) this.d.x = -60;
    this.tired = 0.78 + 0.22 * o.energy;
    if (!you) this.plan();
  }
  plan() { this.goal = [4.4 + Math.random() * 1.2, 7.5 + Math.random() * 1.2, 10.9][Math.floor(Math.random() * 3)]; this.foeT = 1 + Math.random() * 1.6; this.foeDir = 1; this.foeBeat = 0.5; }
  finish(msg, extra = {}, good = null) {
    if (this.ending) return;
    Object.assign(this.x, extra); this.msg = msg; this.ending = this.quick ? 0.9 : 1.15; this.good = good;
    if (good !== null) this.sound(good ? 'cheer' : 'groan');
  }
  step(dt, inp) {
    if (this.wait > 0) { this.wait -= inp.x || inp.y ? 1 : dt; this.ph += dt * 3; return; } // move and the play starts
    if (this.p.mode === 'dunk' && this.ball.kind === 'shot') dt *= 0.6; // slow motion
    this.t += dt; this.netT = Math.max(0, this.netT - dt); this.cool -= dt; this.dash -= dt; this.stuck -= dt;
    if (this.ball.mode === 'fly') this.fly(dt);
    if (this.ending) {
      this.ending -= dt; for (const q of [this.p, this.d]) this.fall(q, dt);
      if (this.ending < 0.75 && ['a', 'b', 'p'].some(k => inp.hit(k))) this.ending = 0; // press anything to get to the next play
      const { p } = this; p.moving = !p.y && !!(inp.x || (this.roam && inp.y)); if (p.moving) { p.x = clamp(p.x + inp.x * 4 * dt, 0.6, RIM); if (this.roam) { p.z = clamp(p.z + inp.y * 4 * dt, -7.2, 7.2); p.yaw = Math.atan2(-inp.y, inp.x); } if (inp.x) p.face = inp.x; this.ph += dt * 10; }
      if (this.ending <= 0) { this.ending = 9; this.done(this.x); }
      return;
    }
    if (this.x.type === 'defense' && this.ball.mode !== 'me') this.stepDefense(dt, inp); else this.stepOffense(dt, inp);
  }
  fall(q, dt) { if (q.y > 0 || q.vy > 0) { q.y += q.vy * dt; q.vy -= 9.8 * dt; if (q.y <= 0) { q.y = 0; q.vy = 0; } } }

  // ----- You have the ball
  stepOffense(dt, inp) {
    const { p, d, skills: k } = this, g = this.guard;
    this.clock -= dt;
    this.mateT -= dt; if (this.mateT <= 0) { this.mateOpen = !this.mateOpen; this.mateT = this.mateOpen ? 0.8 + k.handle * 0.008 : 0.7 + Math.random() * 1.1; }
    if (this.ball.mode === 'mate') { this.fall(p, dt); this.fall(d, dt); return this.mateTurn(dt, inp); }
    this.mateX += Math.sin(this.t * 0.9) * dt * 0.8;
    if (this.ball.mode !== 'me') { this.fall(p, dt); this.fall(d, dt); return; }
    if (this.clock <= 0 && !this.meter) return this.finish('Shot clock!', { to: true }, false);
    // Defender follows where you were a moment ago
    this.lag.push([this.t, p.x]); const late = 0.34 - g * 0.0022; while (this.lag.length > 2 && this.lag[1][0] < this.t - late) this.lag.shift();
    d.frozen -= dt; d.face = p.x > d.x ? 1 : -1;
    if (d.frozen <= 0 && d.y === 0 && !this.open) {
      const want = Math.min(RIM - 0.4, this.lag[0][1] + (this.fast ? 0.1 : 0.95)), v = (2.7 + g * 0.021) * (this.fast ? 1.02 : 1);
      d.x += clamp(want - d.x, -v * dt, v * dt); d.moving = Math.abs(want - d.x) > 0.05;
    }
    this.fall(d, dt);
    if (this.meter) return this.shooting(dt, inp);
    if (this.roam) return this.roaming(dt, inp);
    const dir = this.dash > 0 ? 1 : inp.x, v = (3 + k.handle * 0.013) * this.tired * (this.dash > 0 ? 1.75 : 1);
    let nx = clamp(p.x + dir * v * dt, 0.6, RIM - 0.35);
    const gap = d.x - p.x;
    if (this.dash <= 0 && dir > 0 && gap > 0 && gap < 0.62 && d.frozen <= 0) nx = Math.min(p.x + v * 0.22 * dt, d.x - 0.45); // walled off
    p.x = Math.max(0.6, nx); p.moving = !!dir; if (dir) p.face = dir; this.ph += dt * (dir ? 10 : 3);
    if (inp.hit('b') && this.cool <= 0) {
      this.cool = 1.15; this.sound('squeak');
      const near = Math.abs(gap) < 1.6 && !this.fast;
      if (!near) this.dash = 0.22;
      else if (Math.random() < 0.3 + k.handle * 0.0062 - g * 0.0022) { d.frozen = 0.75 + k.handle * 0.004; this.dash = 0.42; this.pop = ['Crossed!', this.t]; }
      else if (Math.random() < 0.2) { this.ball.mode = 'gone'; return this.finish('Stolen!', { to: true }, false); }
      else this.pop = ['Defender stayed with you', this.t];
    }
    if (inp.hit('p') && !this.solo && !this.open && !this.fast) return this.pass();
    if (inp.hit('a')) this.jump();
  }
  roaming(dt, inp) {
    const { p, skills: k } = this, n = Math.hypot(inp.x, inp.y); if (n) this.dir = [inp.x / n, inp.y / n];
    const go = n || this.dash > 0, v = (3.2 + k.handle * 0.013) * this.tired * (this.dash > 0 ? 1.75 : 1); p.moving = !!go;
    if (go) { p.x = clamp(p.x + this.dir[0] * v * dt, 0, 12.2); p.z = clamp(p.z + this.dir[1] * v * dt, -7.2, 7.2); if (this.dir[0]) p.face = Math.sign(this.dir[0]); p.yaw = Math.atan2(-this.dir[1], this.dir[0]); }
    this.ph += dt * (go ? 10 : 3);
    if (inp.hit('b') && this.cool <= 0) { this.cool = 1; this.dash = 0.24; this.sound('squeak'); }
    if (inp.hit('a')) { p.yaw = Math.atan2(p.z, RIM - p.x); this.jump(); }
  }
  dist() { return Math.hypot(RIM - this.p.x, this.p.z); }
  jump() {
    const { p, d, skills: k } = this, dist = this.dist(), near = dist < 2.3;
    const press = clamp(1 - (Math.abs(d.x - p.x) - 0.45) / 1.7, 0, 1) * (d.frozen > 0 ? 0.35 : 1) * (this.fast && d.x < p.x ? 0.4 : 1);
    const dunk = near && k.finish >= 50 && press < 0.85 && dist > 0.5, three = this.roam ? dist > 6.5 : p.x < LINE;
    const skill = near ? k.finish : k.shoot;
    let zone = dunk ? 0.2 : near ? 0.06 + skill * 0.0012 : 0.03 + skill * 0.0013 - Math.max(0, dist - 3) * 0.0045;
    zone = Math.max(0.022, (dunk ? zone : zone * HARDER) * this.tired - press * 0.045);
    this.meter = { v: 0, best: near ? 0.62 : 0.7, zone, press, near, dunk, three, skill, from: p.x };
    p.face = 1; p.vy = near ? 4.6 : 3.9; p.y = 0.01; this.sound('jump');
    if (d.frozen <= 0 && Math.abs(d.x - p.x) < 1.9) d.jumpIn = 0.24 - this.guard * 0.0014 + Math.random() * 0.14;
  }
  shooting(dt, inp) {
    const { p, d, meter: m } = this;
    m.v += dt / (m.near ? 0.62 : 0.72); this.fall(p, dt);
    if (m.near && this.roam) { const d = this.dist(), s = Math.min(dt * 3, Math.max(0, d - (m.dunk ? 0.3 : 0.5))); p.x += (RIM - p.x) / d * s; p.z -= p.z / d * s; }
    else if (m.near) p.x = Math.min(RIM - (m.dunk ? 0.3 : 0.5), p.x + dt * 3);
    if (d.jumpIn !== undefined && (d.jumpIn -= dt) <= 0) { d.vy = 3.6; d.y = 0.01; d.jumpIn = undefined; }
    if (!inp.held('a') && m.v > 0.12 || m.v >= 1) this.release();
  }
  release() {
    const { p, d, meter: m, guard: g } = this, off = Math.abs(m.v - m.best), green = off <= m.zone;
    this.meter = null; p.mode = m.dunk ? 'dunk' : 'follow';
    if (!green && !m.dunk && d.y > 0.12 && Math.abs(d.x - p.x) < 1.05 && Math.random() < 0.12 + g * 0.003) {
      this.ball = { mode: 'fly', kind: 'loose', x: p.x + 0.4, y: p.y + 2.3, vx: -4, vy: 2 }; this.sound('thud');
      return this.finish('Blocked!', { shot: true, three: m.three }, false);
    }
    this.x.near = m.near; const chance = green ? 1 : m.dunk ? 0.72 : clamp(HARDER * (0.2 + m.skill * 0.0042 - m.press * 0.14 + (m.near ? 0.07 : 0)) * (1 - (off - m.zone) / 0.34), 0.02, 0.85);
    this.shoot(p, Math.random() < chance, m.three ? 3 : 2, m, green, v => {
      if (v) this.finish(m.dunk ? 'Slam dunk! +2' : green ? `Perfect! +${m.three ? 3 : 2}` : `Good! +${m.three ? 3 : 2}`, { shot: true, pts: m.three ? 3 : 2, three: m.three, dunk: m.dunk }, true);
      else this.finish(m.v < m.best - m.zone ? 'Too early' : m.v > m.best + m.zone ? 'Too late' : 'No good', { shot: true, three: m.three }, false);
    });
  }
  shoot(who, made, pts, m, green, after) {
    const h = (who === this.p ? this.height : 1), from = who.z || 0, away = Math.hypot(RIM - who.x, this.roam ? from : 0), sx = who.x + (this.roam ? 0.25 * (RIM - who.x) / away : 0.25), sy = who.y + 2.25 * h, dunk = m.dunk;
    const T = dunk ? 0.2 : 0.55 + away * 0.062, ex = made ? RIM : RIM + (Math.random() < 0.5 ? -0.24 : 0.26), ey = made ? RIMY : RIMY + 0.14;
    this.ball = { mode: 'fly', kind: 'shot', x: sx, y: sy, z0: who.z || 0, z1: 0, sx, sy, ex, ey, t: 0, T, lift: dunk ? 0.1 : 1.1 + away * 0.13, made, green, after }; this.sound('shot');
  }
  pass() {
    const k = this.skills, open = this.mateOpen, sx = this.p.x, tx = this.mateX; this.meter = null; this.sound('shot');
    const ok = Math.random() < (open ? 0.93 : 0.35 + k.handle * 0.004);
    this.ball = { mode: 'fly', kind: 'pass', x: sx, y: 1.3, z0: 0, z1: -4.2, sx, sy: 1.3, ex: tx, ey: 1.35, t: 0, T: 0.16 + Math.abs(tx - sx) * 0.035, lift: 0.25, after: () => {
      if (!ok) { this.ball.mode = 'gone'; return this.finish('Pass picked off', { to: true }, false); }
      this.x.passed = true; this.ball = { mode: 'mate' }; this.mate2 = { y: 0, vy: 0, open }; this.clock = Math.max(this.clock, 3); this.pop = ['You have him now. Shoot!', this.t];
    } };
  }
  // After a pass you play as the teammate who caught it
  mateTurn(dt, inp) {
    const q = this.mate2; let m = this.meter; this.fall(q, dt); this.ph += dt * (inp.x ? 10 : 3);
    if (!m) {
      if (this.clock <= 0) { this.ball.mode = 'gone'; return this.finish('Too slow to shoot', {}, false); }
      q.moving = !!inp.x; q.face = inp.x || q.face; this.mateX = clamp(this.mateX + inp.x * 3.4 * dt, 2.5, 11.6);
      if (!inp.hit('a')) return;
      const dist = Math.hypot(RIM - this.mateX, 4.2), skill = 45 + this.skills.handle * 0.35;
      m = this.meter = { v: 0, best: 0.7, zone: Math.max(0.022, (0.03 + skill * 0.0013 - Math.max(0, dist - 3) * 0.0045) * HARDER - (q.open ? 0 : 0.03)), skill, three: dist > 6.5, press: q.open ? 0.1 : 0.7, mate: true }; q.vy = 3.9; q.y = 0.01; q.moving = false; this.sound('jump');
    }
    m.v += dt / 0.72; if (m.v < 1 && (inp.held('a') || m.v <= 0.12)) return;
    const off = Math.abs(m.v - m.best), green = off <= m.zone, pts = m.three ? 3 : 2, hit = green || Math.random() < clamp(HARDER * (0.2 + m.skill * 0.0042 - m.press * 0.14) * (1 - (off - m.zone) / 0.34), 0.02, 0.85);
    this.meter = null; this.mateShot = 0.7; this.shoot({ x: this.mateX, y: q.y, z: -4.2 }, hit, pts, {}, green, v => v ? this.finish(`Assist! +${pts}`, { assist: pts }, true) : this.finish(m.v < m.best ? 'Good pass, shot too early' : 'Good pass, shot too late', {}, false));
  }
  fly(dt) {
    const b = this.ball;
    if (b.kind === 'loose') { b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= 9.8 * dt; if (b.y < 0.12) { b.y = 0.12; b.vy = Math.abs(b.vy) * 0.6; if (b.vy > 1) this.sound('bounce'); } return; }
    b.t += dt / b.T; const t = Math.min(1, b.t);
    b.x = b.sx + (b.ex - b.sx) * t; b.y = b.sy + (b.ey - b.sy) * t + b.lift * 4 * t * (1 - t);
    if (b.green) { this.trail.push([b.x, b.y]); if (this.trail.length > 14) this.trail.shift(); }
    if (t < 1) return;
    const { after, made, kind } = b;
    if (kind === 'shot') {
      this.trail = [];
      if (made) { this.ball = { mode: 'fly', kind: 'loose', x: RIM, y: RIMY - 0.1, vx: 0.2, vy: -2.4 }; this.netT = 0.45; this.sound('swish'); }
      else { this.ball = { mode: 'fly', kind: 'loose', x: b.x, y: b.y + 0.05, vx: -1.6 - Math.random() * 2, vy: 2.6 }; this.sound('rim'); }
    }
    after(made);
  }

  // ----- They have the ball
  stepDefense(dt, inp) {
    const { p, d, skills: k } = this, g = this.guard; this.ph += dt * 9; this.fall(p, dt); this.fall(d, dt);
    if (this.stuck <= 0 && p.y === 0) { const v = (3.1 + k.defense * 0.014) * this.tired; p.x = clamp(p.x + inp.x * v * dt, 0.6, RIM + 0.3); p.moving = !!inp.x; }
    p.face = d.x > p.x ? 1 : -1;
    if (inp.hit('a') && p.y === 0 && this.stuck <= 0) { p.vy = 3.7; p.y = 0.01; this.sound('jump'); }
    if (this.ball.mode !== 'foe') return;
    const gap = p.x - d.x;
    if (inp.hit('b') && this.cool <= 0 && p.y === 0) {
      this.cool = 0.85; this.reach = this.t; this.sound('squeak');
      if (Math.abs(gap) < 1.15 && !this.foeUp && Math.random() < 0.16 + k.defense * 0.0042 - g * 0.0012) {
        Object.assign(this.x, { stl: true }); this.sound('cheer'); this.pop = ['Steal! Go score!', this.t];
        this.ball.mode = 'me'; this.fast = true; this.clock = 6; this.lag = []; p.x = Math.max(3.4, Math.min(p.x, 5)); d.x = p.x - 1.7; d.frozen = 0.35; p.face = 1; return;
      }
      this.stuck = 0.42; this.pop = ['Missed the steal', this.t];
    }
    if (this.foeUp) {
      this.foeUp -= dt;
      if (this.foeUp <= 0) this.foeShoot(gap);
      return;
    }
    this.foeT -= dt; this.foeBeat -= dt;
    if (this.foeBeat <= 0) { this.foeBeat = 0.35 + Math.random() * 0.5; this.foeDir = Math.random() < 0.24 ? -0.7 : Math.random() < 0.12 ? 0 : 1; }
    const v = 2.2 + g * 0.021, wall = gap > 0 && gap < 0.7 && p.y === 0 && this.stuck <= 0;
    d.x = clamp(d.x + this.foeDir * v * (wall && this.foeDir > 0 ? 0.25 : 1) * dt, 0.8, this.goal); d.face = 1; d.moving = this.foeDir !== 0;
    if (wall && this.burst === undefined) this.burst = 0.35 + Math.random() * 0.6;
    if (wall && (this.burst -= dt) <= 0) { // he tries to shake you
      this.burst = 0.8 + Math.random();
      if (Math.random() < 0.42 + g * 0.003 - k.defense * 0.004) { this.stuck = 0.55; this.foeDir = 1.5; this.foeBeat = 0.5; this.goal = Math.max(this.goal, 10.9); this.pop = ['He got past you', this.t]; this.sound('squeak'); }
    }
    if (d.x >= this.goal - 0.05 || (this.foeT <= -1.8)) { this.foeUp = 0.42; d.vy = 3.7; d.y = 0.01; this.sound('jump'); }
  }
  foeShoot(gap) {
    const { p, d, skills: k } = this, g = this.guard, near = Math.abs(gap), dist = RIM - d.x, three = d.x < LINE, up = p.y > 0.22;
    if (up && near < 1.1 && Math.random() < 0.16 + k.defense * 0.0045 - g * 0.0015) {
      this.ball = { mode: 'fly', kind: 'loose', x: d.x + 0.3, y: d.y + 2.3, vx: -5, vy: 2.5 }; this.sound('thud');
      return this.finish('Blocked by you!', { blk: true }, true);
    }
    const cover = clamp(1 - (near - 0.5) / 1.6, 0, 1), base = dist < 2 ? 0.8 : three ? 0.48 : 0.6;
    const chance = clamp(base + g * 0.002 - cover * (0.14 + k.defense * 0.0028) - (up && near < 1.6 ? 0.08 : 0), 0.06, 0.92);
    this.shoot(d, Math.random() < chance, 2, {}, false, v => v ? this.finish(`They score ${three ? 3 : 2}`, { allowed: three ? 3 : 2 }, false) : this.finish(cover > 0.4 ? 'Great stop!' : 'They missed', {}, true));
  }

  // ----- Picture
  draw(c, w, h) { if (G.ready()) this.solid(c, w, h); else this.flat(c, w, h); }
  solid(c, w, h) {
    const { p, d, k: K } = this, you = this.x.type === 'offense' || this.fast, has = this.ball.mode === 'me', B = this.ball;
    G.begin('basketball', this.home, this.away);
    const yaw = (face, turn) => (face > 0 ? -turn : Math.PI + turn), rimward = clamp((p.x - 9.5) / 2, 0, 1), dunking = p.mode === 'dunk' || this.meter?.dunk;
    // You
    let ps = 'guard', turn = 0.55;
    if (has) { ps = p.y > 0 ? (this.meter?.dunk ? 'dunk' : 'shoot') : 'dribble'; if (p.y > 0) turn = 0.2; }
    else if (this.ending && this.good) ps = p.y > 0 ? (p.mode === 'dunk' ? 'dunk' : 'follow') : 'cheer';
    else if (p.y > 0) ps = p.mode === 'follow' || p.mode === 'dunk' ? p.mode : 'jump';
    else if (this.ending || you) ps = 'idle';
    if (this.ending && p.moving) ps = 'run';
    if (this.reach && this.t - this.reach < 0.22) ps = 'block';
    const pz = this.roam ? p.z : has || you ? 0.25 * (1 - rimward) : 0.2, me = G.put('me', this.me, p.x, p.y, pz, this.roam ? p.yaw : yaw(p.face, turn), ps, this.ph, { size: this.height, moving: p.moving });
    const him = this.mate2 && !this.ending; if (!him) G.ring(p.x, pz, 0.62, '#ffd83a');
    // Whoever is guarding, or being guarded
    let foe = null;
    if (!this.open) {
      const hold = B.mode === 'foe', q = hold ? (d.y > 0 ? 'shoot' : 'dribble') : d.y > 0 ? (you ? 'jump' : 'follow') : this.ending ? (this.good === false ? 'cheer' : 'idle') : this.fast ? 'run' : you ? 'guard' : 'idle';
      foe = G.put('foe', this.foe, d.x, d.y, you ? -0.28 : -0.1, yaw(d.face, 0.4), q, this.ph, { size: 1.03, moving: d.moving, down: d.frozen > 0.15 && !this.fast ? Math.min(0.32, d.frozen * 0.5) : 0 });
    }
    // Everyone else on the floor
    const crew = !this.open && !this.solo && !this.quick, A = you || this.x.type === 'offense' ? this.mate : { ...this.foe, number: 8 }, Z = you || this.x.type === 'offense' ? this.foe : this.mate, on = this.mateOpen && has && !this.fast;
    let mate = null;
    if (!this.open && !this.solo && !(this.fast && this.x.type === 'offense')) {
      const shot = this.mateShot && B.kind === 'shot', q = this.mate2, aim = Math.atan2(-4.2, RIM - this.mateX); mate = G.put('mate', A, this.mateX, q ? q.y : 0, -4.2, q ? (q.moving && q.face < 0 ? Math.PI : aim) : this.mateX > p.x ? Math.PI + 0.8 : -0.8, shot ? 'follow' : B.mode === 'mate' ? (this.meter ? 'shoot' : 'dribble') : on ? 'open' : 'set', this.ph, { moving: q?.moving });
      if (him) G.ring(this.mateX, -4.2, 0.62, '#ffd83a');
      K.gap = (K.gap ?? 0.8) + ((on ? 2.4 : 0.75) - (K.gap ?? 0.8)) * 0.12; G.put('cover', { ...Z, number: 31, skin: '#e0ac7e', style: 0 }, this.mateX + K.gap, 0, -3.5, Math.PI + 0.3, 'guard', this.ph + 2);
      if (on) G.ring(this.mateX, -4.2, 0.75, '#ffffff');
    }
    if (crew) {
      const s = Math.sin(this.t * 0.8 + this.mateX) * 0.5;
      G.put('a1', { ...A, number: 14, skin: '#5b3620', style: 4, band: true }, 11.6 + s * 0.3, 0, -5.9, Math.PI + 0.9, 'set', this.ph); G.put('z1', { ...Z, number: 42, skin: '#8a5533', style: 2 }, 10.9 + s * 0.4, 0, -4.9, Math.PI * 1.1, 'guard', this.ph + 1);
      G.put('a2', { ...A, number: 33, skin: '#f6d3b3', style: 0, hair: '#a8642a' }, 2.6 + s, 0, -5.8, -0.6, 'set', this.ph); G.put('z2', { ...Z, number: 3, skin: '#bd8052', style: 1, band: true }, 3.6 + s, 0, -4.8, Math.PI + 0.2, 'guard', this.ph + 4);
      G.put('ref', { shirt: 'ref', kit: '#17141c', trim: '#17141c', skin: '#bd8052', number: '' }, 0.4 + s, 0, -7.2, -0.9, 'idle', this.ph * 0.3);
    }
    G.put('coach', { shirt: 'suit', kit: '#2c2738', trim: this.home.color, skin: '#e0ac7e', hair: '#8b8494', number: '' }, 5.6, 0, -8.6, -Math.PI / 2, this.ending && this.good ? 'cheer' : 'hold', this.ph * 0.4);
    // Ball
    const inHand = (o, q, z, bounce) => {
      if (o.ball !== null) return G.putBall(o.r.x, o.ball, o.r.z, this.ph * 0.5);
      if (q.y > 0) return G.putBall((o.r.x + o.l.x * (this.meter?.dunk ? 0 : 1)) / (this.meter?.dunk ? 1 : 2) + 0.06, (this.meter?.dunk ? o.r.y : (o.r.y + o.l.y) / 2) + 0.1, (o.r.z + (this.meter?.dunk ? 0 : o.l.z)) / (this.meter?.dunk ? 1 : 2), 0.4);
      const b = Math.abs(Math.cos(bounce)); G.putBall(o.r.x + q.face * 0.05, 0.13 + b * (o.r.y - 0.26), o.r.z + 0.04, this.ph * 0.5);
    };
    if (B.mode === 'mate') G.putBall(...(this.meter ? [(mate.r.x + mate.l.x) / 2 + 0.05, (mate.r.y + mate.l.y) / 2 + 0.1, (mate.r.z + mate.l.z) / 2] : [mate.r.x, mate.ball ?? mate.r.y, mate.r.z]), this.ph * 0.5);
    if (has) inHand(me, p, pz, this.ph * 0.85); else if (B.mode === 'foe') inHand(foe, d, 0, this.ph * 0.85);
    else if (B.mode === 'fly') G.putBall(B.x, Math.max(0.13, B.y), (B.z0 || 0) + ((B.z1 || 0) - (B.z0 || 0)) * Math.min(1, B.t || 0), this.t * 9);
    G.trail(!!B.green && B.kind === 'shot'); G.net(this.netT);
    if (this.ending && this.good) G.cheer(this.x.dunk || (this.last && this.x.pts) ? 2 : 1);
    // Television camera: follows the play, and moves in for a dunk
    const wide = clamp(w / h * 7.4, 6.3, W), far = Math.max(wide / (0.536 * w / h), 10.2), flying = B.mode === 'fly' && B.kind === 'shot', aim = flying ? Math.max(B.x, p.x) + 0.6 : B.mode === 'mate' ? this.mateX + wide * 0.12 : (p.x + (this.open || this.fast ? Math.min(RIM, p.x + 2) : d.x)) / 2 + wide * 0.14;
    const to = wide > 12.5 ? 7 : clamp(aim, wide / 2 - 0.4, 14 - wide / 2); K.x = K.x === undefined ? to : K.x + (to - K.x) * 0.08; K.z = (K.z ?? 1) + ((dunking ? 0.6 : 1) - (K.z ?? 1)) * 0.09;
    const cx = K.x + (RIM - 0.8 - K.x) * (1 - K.z) * 2, D = far * K.z; K.side = (K.side ?? 0) + (clamp(p.z, -4, 5) * 0.45 - (K.side ?? 0)) * 0.08; G.camera([cx - D * 0.13, 1.9 + D * 0.24, D * 0.95 + Math.max(0, K.side)], [cx, 1.75 + (w < h ? 0.6 : 0) + (1 - K.z), -0.7 + K.side]);
    G.show(c, w, h);
    const hx = him ? this.mateX : p.x, hz = him ? -4.2 : pz, head = G.spot(hx, (him ? mate.top : me.top) + 0.12, hz, w, h), mid = G.spot(hx, (him ? this.mate2.y : p.y) + 1.1, hz, w, h), unit = Math.abs(G.spot(p.x, 1, pz, w, h).y - G.spot(p.x, 0, pz, w, h).y);
    if (on && mate) { const q = G.spot(this.mateX, 2.45, -4.2, w, h); banner(c, 'Open', Math.min(w - 38, q.x), q.y, clamp(unit * 0.26, 13, 22), '#1c0c16', '#fff'); }
    const clock = G.spot(12.5, 4.5, 0, w, h); this.hud(c, w, h, unit, head, mid, { x: Math.min(w - 26, clock.x), y: Math.max(18, clock.y) });
  }
  hud(c, w, h, m, head, mid, clock) {
    const you = this.x.type === 'offense' || this.ball.mode === 'me' || this.fast;
    c.fillStyle = '#ffd83a'; c.beginPath(); c.moveTo(head.x - 8, head.y - 11); c.lineTo(head.x + 8, head.y - 11); c.lineTo(head.x, head.y); c.fill();
    if (this.meter) {
      const q = this.meter, bw = clamp(m * 0.28, 16, 26), bh = clamp(m * 2.1, 116, 190), bx = Math.max(8, mid.x - m * 0.85 - bw), by = Math.max(8, mid.y - bh / 2);
      c.fillStyle = 'rgba(28,12,22,.88)'; c.beginPath(); c.roundRect(bx - 5, by - 5, bw + 10, bh + 10, 9); c.fill();
      c.fillStyle = '#4a3040'; c.fillRect(bx, by, bw, bh); c.fillStyle = '#ffcf3a'; c.fillRect(bx, by + bh * (1 - Math.min(1, q.v)), bw, bh * Math.min(1, q.v));
      c.fillStyle = '#3ddc74'; c.fillRect(bx, by + bh * (1 - q.best - q.zone), bw, Math.max(5, bh * q.zone * 2)); c.fillStyle = '#fff'; c.fillRect(bx - 5, by + bh * (1 - Math.min(1, q.v)) - 2, bw + 10, 4);
    }
    const size = clamp(w * 0.045, 18, 38), top = Math.max(h * 0.13, 34);
    if (this.wait > 0) banner(c, this.title || (this.last ? 'Last shot!' : you ? 'Your ball' : 'Get a stop'), w / 2, top, size);
    else if (this.ending && this.msg) banner(c, this.msg, w / 2, top, size, this.good ? '#1c0c16' : '#fff', this.good ? '#ffe27a' : undefined);
    else if (this.pop && this.t - this.pop[1] < 0.9) banner(c, this.pop[0], w / 2, top, size * 0.8);
    if (you && !this.ending && this.wait <= 0 && (this.ball.mode === 'me' || this.ball.mode === 'mate')) banner(c, String(Math.max(0, Math.ceil(this.clock))), clock.x, clock.y, clamp(m * 0.34, 15, 26), this.clock < 3 ? '#ffb3a1' : '#fff');
  }
  flat(c, w, h) { // for browsers without 3D
    // Narrow screens zoom in and follow the play; wide ones show the whole half court
    const wide = clamp(w / h * 8.6, 8.2, W), m = Math.min(w / wide, h / 5.4), seen = w / m, fy = h * 0.84;
    const flying = this.ball.mode === 'fly' && this.ball.kind !== 'pass', aim = flying ? Math.max(this.ball.x, this.p.x) + 1 : (this.p.x + this.d.x) / 2 + seen * 0.2;
    const to = seen >= W ? W / 2 : clamp(aim, seen / 2, W - seen / 2); this.cam = this.cam === undefined ? to : this.cam + (to - this.cam) * 0.1;
    const ox = w / 2 - this.cam * m, X = x => ox + x * m, Y = y => fy - y * m;
    const home = this.home, wall = h * 0.6, s = m * 0.98;
    crowd(c, w, wall, home.color, home.trim, 0, clamp(m * 0.36, 11, 24));
    c.fillStyle = home.color; c.fillRect(0, wall - m * 0.55, w, m * 0.55); c.fillStyle = home.trim; c.fillRect(0, wall - m * 0.6, w, m * 0.06);
    c.fillStyle = home.trim; c.font = `${m * 0.34}px Graduate, Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let x = X(-13.5); x < w + m * 4; x += m * 5.5) c.fillText(home.nick.toUpperCase(), x, wall - m * 0.26);
    // Hardwood
    const f = c.createLinearGradient(0, wall, 0, h); f.addColorStop(0, '#d99a55'); f.addColorStop(1, '#f2c07a'); c.fillStyle = f; c.fillRect(0, wall, w, h - wall);
    c.strokeStyle = 'rgba(120,60,20,.16)'; c.lineWidth = 1; c.beginPath();
    for (let i = 1; i < 9; i++) { const y = wall + (h - wall) * (i / 9) ** 1.3; c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
    const quad = (x1, x2, col) => { const y1 = wall + (h - wall) * 0.22, y2 = wall + (h - wall) * 0.86, sk = m * 0.5; c.beginPath(); c.moveTo(X(x1) + sk, y1); c.lineTo(X(x2) + sk, y1); c.lineTo(X(x2) - sk * 0.4, y2); c.lineTo(X(x1) - sk * 0.4, y2); c.closePath(); if (col) { c.fillStyle = col; c.fill(); } c.strokeStyle = '#fff7e8'; c.lineWidth = Math.max(2, m * 0.055); c.stroke(); };
    quad(7.6, 13, home.color);
    c.beginPath(); c.moveTo(X(LINE) + m * 0.75, wall + 2); c.quadraticCurveTo(X(LINE) - m * 0.55, (wall + h) / 2, X(LINE) + m * 0.2, h); c.lineWidth = Math.max(2, m * 0.06); c.stroke();
    c.fillStyle = '#7a4218'; c.font = `${clamp(m * 0.26, 11, 20)}px Barlow, sans-serif`; c.textAlign = 'left'; c.fillText('3-point line', X(LINE) + m * 0.15, h - clamp(m * 0.2, 9, 18)); 
    // Hoop
    c.fillStyle = '#4b4450'; c.fillRect(X(13), Y(3.3), m * 0.14, m * 3.3); c.fillRect(X(12.55), Y(3.2), m * 0.55, m * 0.1);
    c.fillStyle = 'rgba(255,255,255,.9)'; c.fillRect(X(12.46), Y(4.05), m * 0.1, m * 1.15); c.fillStyle = home.color; c.fillRect(X(12.46), Y(2.98), m * 0.1, m * 0.09);
    const net = front => {
      const l = X(RIM - 0.25), r = X(RIM + 0.25), y = Y(RIMY), sw = Math.sin(this.netT * 26) * this.netT * m * 0.25;
      c.strokeStyle = front ? '#fff' : 'rgba(255,255,255,.55)'; c.lineWidth = Math.max(1, m * 0.026); c.beginPath();
      for (let i = 0; i <= 4; i++) { c.moveTo(l + (r - l) * i / 4, y); c.lineTo(l + (r - l) * (0.2 + 0.6 * ((i + (front ? 1 : 0)) % 5) / 4) + sw, y + m * 0.45); } c.stroke();
      c.strokeStyle = '#e4431f'; c.lineWidth = Math.max(2.5, m * 0.07); c.beginPath(); c.ellipse((l + r) / 2, y, (r - l) / 2, m * 0.07, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke();
    };
    net(false);
    const you = this.x.type === 'offense' || this.ball.mode === 'me' || this.fast, { p, d } = this, bench = fy - (h - wall) * 0.36;
    // Teammate
    if (this.x.type === 'offense' && !this.solo && !this.open && !this.fast) {
      const mx = X(this.mateX), ms = s * 0.86; shadow(c, mx, bench, ms);
      const on = this.mateOpen && this.ball.mode === 'me';
      if (on) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.ellipse(mx, bench, ms * 0.62, ms * 0.19, 0, 0, TAU); c.stroke(); }
      figure(c, mx, bench, ms, this.mate, pose(this.ball.mode === 'fly' && this.mateShot ? 'follow' : on ? 'open' : 'set', this.ph), this.mateShot || this.p.x > this.mateX ? 1 : -1);
      if (on) banner(c, 'Open', mx, bench - ms * 2.75, clamp(m * 0.3, 13, 24), '#1c0c16', '#fff');
    }
    // The two of you
    const drawOne = (q, look, hasBall, tall, mine) => {
      shadow(c, X(q.x), fy, s * (1 - q.y * 0.3));
      let ps = 'guard';
      if (hasBall) ps = q.y > 0 ? (mine && this.meter?.dunk ? 'dunk' : 'shoot') : 'dribble';
      else if (this.good && mine && this.ending) ps = 'cheer';
      else if (q.y > 0) ps = q.mode === 'follow' || (!mine && !you) ? 'follow' : q.mode === 'dunk' ? 'dunk' : 'jump';
      else if (this.ending) ps = 'idle';
      const hand = figure(c, X(q.x), Y(q.y), s * tall, look, pose(ps, q.moving || !hasBall ? this.ph : 0), q.face, q.frozen > 0 && this.dash < 0.2 && !hasBall && !mine ? 0.18 : 0);
      if (hasBall) {
        if (q.y > 0) basketball(c, hand.x + q.face * m * 0.02, hand.y - m * 0.14, m * 0.15, 0.3);
        else { const b = Math.abs(Math.cos(this.ph * 0.85)); basketball(c, hand.x + q.face * m * 0.06, fy - m * 0.14 - b * (fy - hand.y - m * 0.2), m * 0.15, this.ph * 0.4); }
      }
    };
    if (!this.open) drawOne(d, this.foe, this.ball.mode === 'foe', 1.02, false);
    drawOne(p, this.me, this.ball.mode === 'me', this.height, true);
    this.trail.forEach(([x, y], i) => { c.fillStyle = `rgba(255,240,180,${i / 24})`; c.beginPath(); c.arc(X(x), Y(y), m * 0.13, 0, TAU); c.fill(); });
    if (this.ball.mode === 'mate') basketball(c, X(this.mateX) + m * 0.3, bench - s * 0.9, m * 0.13, this.t);
    if (this.ball.mode === 'fly') basketball(c, X(this.ball.x), Math.max(m * 0.2, Y(this.ball.y)), m * 0.15, this.t * 9);
    net(true);
    this.hud(c, w, h, m, { x: X(p.x), y: Y(p.y) - s * 2.5 * this.height }, { x: X(p.x), y: Y(p.y) - s }, { x: Math.min(w - 24, X(12.5)), y: Math.max(16, Y(4.45)) });
  }
}
