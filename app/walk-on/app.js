// Screens, saves, controls and sound. The rules live in logic.js; the playing in court.js and field.js.
import * as L from './logic.js';
import { Stage, SKINS, HAIRS, STYLES, figure, pose, shadow, basketball, football, crowd, dark } from './art.js';
import * as G from './gl.js';
import { Court } from './court.js';
import { Field } from './field.js';

const app = document.getElementById('app'), box = document.getElementById('box');
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const $ = (q, el = app) => el.querySelector(q);
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
let career = null, stages = [], canSave = true;

// ---------- Saves: one career per sport, in this browser
const KEY = 'walk-on-';
const load = sport => { try { const s = JSON.parse(localStorage.getItem(KEY + sport)); return L.valid(s) ? s : null; } catch { return null; } };
const save = () => { if (career.guest) { pref('guest-' + career.sport, JSON.stringify({ camp: career.camp, scen: career.scen, pos: career.who.pos, seen: career.seen })); return; } try { localStorage.setItem(KEY + career.sport, JSON.stringify(career)); } catch { canSave = false; } };
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(KEY + k); localStorage.setItem(KEY + k, v); } catch { return null; } };

// ---------- Sound
let ac = null, mute = pref('mute') === '1';
function tone(f, len, type = 'sine', vol = 0.12, to = f, at = 0) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
function noise(len, freq, vol, slow = 0.01) { const n = ac.sampleRate * len, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7; g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + slow); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g).connect(ac.destination); s.start(); }
const SOUNDS = {
  swish: () => noise(0.28, 3200, 0.35), rim: () => tone(420, 0.25, 'triangle', 0.16, 300), shot: () => noise(0.12, 900, 0.12), jump: () => tone(180, 0.12, 'sine', 0.1, 320),
  bounce: () => tone(130, 0.09, 'sine', 0.2, 70), squeak: () => tone(1500, 0.07, 'square', 0.025, 2100), thud: () => { tone(110, 0.16, 'sine', 0.3, 50); noise(0.1, 400, 0.2); },
  cheer: () => noise(1.3, 1100, 0.3, 0.12), groan: () => noise(0.8, 420, 0.2, 0.1), horn: () => { tone(220, 0.7, 'sawtooth', 0.1); tone(277, 0.7, 'sawtooth', 0.08); },
  token: () => [660, 880, 1175].forEach((f, i) => tone(f, 0.14, 'triangle', 0.12, f, i * 0.08)), level: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.25, 'triangle', 0.14, f, i * 0.1)),
};
function sound(name) { if (mute) return; try { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); SOUNDS[name]?.(); } catch { /* no sound here */ } }

// ---------- Controls
const input = {
  x: 0, y: 0, keys: new Set(), down: new Set(), hits: new Set(), stick: [0, 0],
  hit(k) { return this.hits.has(k); }, held(k) { return this.down.has(k); }, clear() { this.hits.clear(); },
  press(k) { this.down.add(k); this.hits.add(k); }, lift(k) { this.down.delete(k); },
  aim() { const k = this.keys, on = (...c) => c.some(x => k.has(x)); this.x = Math.sign((on('ArrowRight', 'KeyD') ? 1 : 0) - (on('ArrowLeft', 'KeyA') ? 1 : 0) + this.stick[0]); this.y = Math.sign((on('ArrowDown', 'KeyS') ? 1 : 0) - (on('ArrowUp', 'KeyW') ? 1 : 0) + this.stick[1]); },
  reset() { this.keys.clear(); this.down.clear(); this.hits.clear(); this.stick = [0, 0]; this.x = this.y = 0; },
};
const ACT = { Space: 'a', KeyC: 'b', KeyX: 'b', KeyV: 'p', KeyE: 'p', Digit1: '1', Digit2: '2', Digit3: '3', Numpad1: '1', Numpad2: '2', Numpad3: '3' };
let playing = false;
addEventListener('keydown', e => { if (!playing || box.open || e.ctrlKey || e.metaKey) return; const k = ACT[e.code]; if (k || /^Arrow|^Key[WASD]$/.test(e.code)) { e.preventDefault(); if (e.repeat) return; k ? input.press(k) : input.keys.add(e.code); input.aim(); } });
addEventListener('keyup', e => { const k = ACT[e.code]; if (k) { input.lift(k); if (playing) e.preventDefault(); } input.keys.delete(e.code); input.aim(); });
addEventListener('blur', () => input.reset());

// ---------- Scenery behind the menus
const lookOf = (s, team = L.teamOf(s, s.team)) => ({ ...s.who, kit: team.color, trim: team.trim, helmet: s.sport === 'football' });
class Scenery {
  constructor(sport, look, team, o = {}) { Object.assign(this, { sport, look, team, t: 0, at: 0.76, ...o }); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; }
  step(dt) { if (!this.still) this.t += dt; }
  draw(c, w, h) {
    if (!G.ready()) return this.flat(c, w, h);
    const hoop = this.sport === 'basketball', T = this.team, foe = this.foe || L.LEAGUES[this.sport].college.teams.find(t => t.id !== T.id), t = this.t, k = this.tall || 1;
    G.begin(this.sport, T, foe); const x = hoop ? 7.6 : -14, z = hoop ? 1.2 : 1, turn = Math.sin(t * 0.35) * 0.22, out = w < 560 ? 1.18 : 1;
    const o = G.put('me', { band: hoop, ...this.look }, x, 0, z, -Math.PI / 2 + (this.face === 1 ? 0.35 : -0.45) + turn, this.pose || 'hold', t * 2.2, { size: k });
    if (hoop) G.putBall((this.pose ? o.r.x : o.r.x + 0.02), o.r.y + 0.13, o.r.z + 0.07, t); else G.putBall(o.r.x, o.r.y + 0.03, o.r.z + 0.1, 0.4, 0.25, 0.85);
    if (this.party) G.cheer(2);
    const D = (this.near || 5.4) * out; G.camera([x - 0.25 * D, 1.15, z + D * 0.97], [x, 1.18 + (this.up || 0), z], 30, 0.5 - this.at); G.show(c, w, h);
    const v = c.createLinearGradient(0, h * 0.7, 0, h); v.addColorStop(0, 'rgba(20,8,16,0)'); v.addColorStop(1, 'rgba(20,8,16,.45)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  }
  flat(c, w, h) {
    const hoop = this.sport === 'basketball', wall = h * 0.66, T = this.team, narrow = w < 560;
    crowd(c, w, wall, T.color, T.trim, 0, Math.max(13, Math.min(26, w / 40)));
    const L1 = c.createRadialGradient(w * this.at, h * 0.3, 10, w * this.at, h * 0.4, h * 0.8); L1.addColorStop(0, 'rgba(255,244,214,.5)'); L1.addColorStop(1, 'rgba(255,244,214,0)'); c.fillStyle = L1; c.fillRect(0, 0, w, h);
    c.fillStyle = T.color; c.fillRect(0, wall - h * 0.09, w, h * 0.09); c.fillStyle = T.trim; c.fillRect(0, wall - h * 0.1, w, h * 0.012);
    c.fillStyle = hoop ? '#eab26b' : '#3c9a4b'; c.fillRect(0, wall, w, h - wall);
    if (hoop) { c.strokeStyle = 'rgba(120,60,20,.2)'; c.lineWidth = 2; for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, wall + (h - wall) * (i / 6) ** 1.4); c.lineTo(w, wall + (h - wall) * (i / 6) ** 1.4); c.stroke(); } c.fillStyle = T.color; c.beginPath(); c.ellipse(w * this.at, h * 0.93, h * 0.42, h * 0.11, 0, 0, 7); c.fill(); c.strokeStyle = '#fff7e8'; c.lineWidth = 4; c.stroke(); }
    else { for (let i = -6; i < 9; i++) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2 + i * w * 0.14, wall); c.lineTo(w / 2 + i * w * 0.23, h); c.stroke(); } }
    const s = h * (this.size || (narrow ? 0.31 : 0.36)) * (this.tall || 1), x = w * this.at, y = h * 0.93;
    shadow(c, x, y, s);
    const hand = figure(c, x, y, s, this.look, pose('hold', this.t * 2.2), this.face || -1);
    if (hoop) basketball(c, hand.x - s * 0.02, hand.y - s * 0.17, s * 0.17, this.t); else football(c, hand.x, hand.y - s * 0.04, s * 0.14, 0.5);
  }
}
// What you see while the clock runs between your plays
class Action {
  constructor(g, s, us, them, home) { Object.assign(this, { g, s, us, them, home, t: 0 }); this.men = Array.from({ length: 8 }, (_, i) => ({ mine: i % 2, off: Math.random() * 6, y: 0.1 + (i / 8) * 0.8, n: 3 + i * 7 })); }
  step(dt) { this.t += dt; }
  draw(c, w, h) {
    if (!G.ready()) return this.flat(c, w, h);
    const foot = this.g.foot, t = this.t, on = this.g.on.has(this.g.minute), sw = Math.sin(t * 0.4), dir = Math.cos(t * 0.4) > 0 ? 1 : -1; G.begin(foot ? 'football' : 'basketball', this.home, this.home === this.us ? this.them : this.us);
    const mid = foot ? -32 + sw * 14 : 0.5 + sw * 6.5, n = foot ? 14 : 10; let ball = null;
    for (let i = 0; i < n; i++) {
      const mine = i % 2, you = on && i === 7, x = mid + (((i * 3) % n) - n / 2) * (foot ? 1.7 : 0.95) + Math.sin(t * 0.9 + i * 2) * (foot ? 1.2 : 0.7), z = Math.sin(i * 12.9 + 1) * (foot ? 9.5 : 5.2) + Math.cos(t * 0.7 + i) * 0.5, kit = mine ? this.us : this.them;
      const h2 = G.put('m' + i, you ? lookOf(this.s) : { kit: kit.color, trim: kit.trim, number: 3 + i * 6, helmet: foot, skin: SKINS[(i * 2) % 5], style: i % 5, band: i % 3 === 0, hair: '#1d1512' }, x, 0, z, (dir > 0 ? 0 : Math.PI) - 0.3 * dir, i === 4 && !foot ? 'dribble' : i === 4 ? 'carry' : 'run', t * 9 + i * 1.7, { size: foot ? 1.4 : 1 });
      if (you) G.ring(x, z, foot ? 1.05 : 0.62, '#ffd83a'); if (i === 4) ball = h2;
    }
    foot ? G.putBall(ball.r.x, ball.r.y + 0.06, ball.r.z, 0, -0.4) : G.putBall(ball.r.x, 0.13 + Math.abs(Math.cos(t * 7)) * (ball.r.y - 0.25), ball.r.z, t * 5);
    const a = w / h, D = foot ? Math.max(26 / (0.536 * a), 25) : Math.max(9 / (0.536 * a), 10); G.camera([mid - D * 0.2, D * 0.36, D * 0.9], [mid, 1.4, -0.5]); G.show(c, w, h);
  }
  flat(c, w, h) {
    const hoop = !this.g.foot, wall = h * 0.5, sw = Math.sin(this.t * 0.55); crowd(c, w, wall, this.home.color, this.home.trim, sw * 40, Math.max(12, Math.min(22, w / 45)));
    c.fillStyle = this.home.color; c.fillRect(0, wall - 16, w, 16); c.fillStyle = hoop ? '#eab26b' : '#3c9a4b'; c.fillRect(0, wall, w, h - wall);
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3; for (let i = -2; i < 14; i += hoop ? 6 : 1) { const x = i * w / 11 - sw * w * 0.12; c.beginPath(); c.moveTo(x + 20, wall); c.lineTo(x - 30, h); c.stroke(); }
    const face = Math.cos(this.t * 0.55) > 0 ? 1 : -1, on = this.g.on.has(this.g.minute);
    this.men.forEach((m, i) => {
      const x = w / 2 + sw * w * 0.12 + Math.sin(m.off + this.t * 0.8) * w * 0.05 + (((i * 3) % 8) - 3.5) * w * 0.095, y = wall + (h - wall) * (0.18 + m.y * 0.78), s = Math.min(h * 0.17, w * 0.13) * (0.8 + m.y * 0.4), you = on && i === 7; // the nearest one is you
      shadow(c, x, y, s); if (you) { c.strokeStyle = '#ffe27a'; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, s * 0.6, s * 0.19, 0, 0, 7); c.stroke(); }
      const hand = figure(c, x, y, s, you ? lookOf(this.s) : { kit: m.mine ? this.us.color : this.them.color, trim: m.mine ? this.us.trim : this.them.trim, number: m.n, helmet: this.g.foot, skin: SKINS[i % 5], style: i % 3 }, pose('run', this.t * 9 + m.off), face);
      if (i === 4) hoop ? basketball(c, hand.x, y - Math.abs(Math.sin(this.t * 7)) * s * 0.8 - s * 0.1, s * 0.14) : football(c, hand.x, hand.y, s * 0.13);
    });
  }
}
const clearStages = () => { stages.forEach(x => x.stop()); stages = []; };
function show(html, sport, team) {
  clearStages(); if (box.open) box.close(); playing = false; input.reset();
  document.body.className = sport || ''; if (team) { document.body.style.setProperty('--team', team.color); document.body.style.setProperty('--trim', team.trim); }
  app.innerHTML = html; scrollTo(0, 0);
}
const stage = (canvas, scene, inp) => { const st = new Stage(canvas, inp); st.set(scene); st.paint(); stages.push(st); return st; };
function ask(html, acts) { // acts: button id -> what it does
  box.innerHTML = html; if (!box.open) box.showModal(); box.scrollTop = 0;
  for (const [id, fn] of Object.entries(acts)) $('#' + id, box).onclick = () => { box.close(); fn(); };
}
box.addEventListener('cancel', e => { if (!$('#no', box)) e.preventDefault(); else { e.preventDefault(); $('#no', box).click(); } });
const muteLabel = () => mute ? 'Sound off' : 'Sound on';
const flipMute = b => { mute = !mute; pref('mute', mute ? '1' : '0'); b.textContent = muteLabel(); };

// ---------- Start: pick a sport, then what to play
function title() {
  career = null; const sport = pref('sport') === 'football' ? 'football' : 'basketball', s = load(sport), team = s ? L.teamOf(s, s.team) : L.COLLEGES[sport === 'football' ? 1 : 0];
  const kinds = Object.entries(L.SPORTS), modes = [
    ['career', s ? 'Continue career' : 'Start a career', s ? `${esc(s.who.name)}, level ${s.level}, ${s.retired ? 'retired' : team.name}` : 'Go from college benchwarmer to pro champion'],
    ['camp', 'Training camp', sport === 'basketball' ? 'Shooting, passing, one on one and defense drills' : 'Throwing, catching, juking and red zone drills'],
    ['scenarios', 'Game scenarios', sport === 'basketball' ? 'Buzzer beaters, comebacks and overtime' : 'Last drives, shootouts and comebacks']];
  show(`<div class="title"><canvas aria-hidden="true"></canvas><div class="front"><h1>Walk-On</h1><div class="switch" role="group" aria-label="Sport">${kinds.map(([k, x]) => `<button id="sport-${k}" aria-pressed="${k === sport}">${x.name}</button>`).join('')}</div>${modes.map(([id, name, text], i) => `<button class="mode ${i ? '' : 'go'}" id="mode-${id}"><b>${name}</b><span>${text}</span></button>`).join('')}</div></div>`, sport, team);
  stage($('canvas'), new Scenery(sport, s ? lookOf(s) : sport === 'football' ? { skin: SKINS[1], number: 22, helmet: true, kit: team.color, trim: team.trim } : { skin: SKINS[3], style: 1, number: 11, kit: team.color, trim: team.trim }, team, innerWidth > 700 ? { at: 0.71, tall: s ? L.posOf(s).height : 1 } : { at: 0.5, near: 8.4, up: -0.82, tall: s ? L.posOf(s).height : 1 }));
  for (const [k] of kinds) $('#sport-' + k).onclick = () => { pref('sport', k); title(); $('#sport-' + k).focus(); };
  $('#mode-career').onclick = () => { if (s) { career = s; home(); } else create(sport); };
  $('#mode-camp').onclick = () => { pickPlayer(sport); drills(); }; $('#mode-scenarios').onclick = () => { pickPlayer(sport); scenarios(); };
}

// ---------- Training camp and game scenarios. You play as your career player, or as a ready-made all-star.
function allStar(sport, pos) { let g = {}; try { g = JSON.parse(pref('guest-' + sport)) || {}; } catch { /* first visit */ } const P = L.SPORTS[sport].positions; return L.guest(sport, P[pos] ? pos : P[g.pos] ? g.pos : Object.keys(P)[0], { camp: g.camp || {}, scen: g.scen || {}, seen: g.seen }); }
function pickPlayer(sport) { const s = load(sport); career = s && !s.retired && pref('play-as') !== 'star' ? s : allStar(sport); }
const star = on => `<svg viewBox="0 0 24 24" class="star ${on ? 'on' : ''}" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>`;
function modePage(name, intro, again, rows) {
  const s = career, own = s.guest ? load(s.sport) : s, has = own && !own.retired, team = L.teamOf(s, s.team), ovr = L.overall(s), P = Object.entries(L.SPORTS[s.sport].positions);
  show(`<div class="hero short"><canvas aria-hidden="true"></canvas><div class="who"><button id="back">${s.guest ? 'Back to start' : 'Back to career'}</button><span>${s.guest ? 'All-star guest' : esc(s.who.name)}, rated ${ovr}</span></div><div class="card"><h1>${name}</h1><p>${intro}</p>
    ${has ? `<div class="switch" role="group" aria-label="Play as"><button id="as-mine" aria-pressed="${!s.guest}">${esc(own.who.name)} (${L.overall(own)})</button><button id="as-star" aria-pressed="${!!s.guest}">All-star (66)</button></div>` : ''}
    ${s.guest && s.sport === 'football' ? `<div class="switch" role="group" aria-label="Position">${P.map(([k, p]) => `<button data-pos="${k}" aria-pressed="${k === s.who.pos}">${p.name}</button>`).join('')}</div>` : ''}</div></div><div class="list">${rows}</div>`, s.sport, team);
  stage($('canvas'), new Scenery(s.sport, lookOf(s), team, { at: innerWidth > 700 ? 0.78 : 0.84, tall: L.posOf(s).height, near: 5.8, pose: s.sport === 'basketball' ? undefined : 'ready' }));
  $('#back').onclick = () => (s.guest ? title() : home());
  if (has) { $('#as-mine').onclick = () => { pref('play-as', 'mine'); career = own; again(); }; $('#as-star').onclick = () => { pref('play-as', 'star'); career = allStar(s.sport); again(); }; }
  app.querySelectorAll('[data-pos]').forEach(b => b.onclick = () => { career = allStar(s.sport, b.dataset.pos); save(); again(); });
}
function drills() {
  const s = career; s.camp ??= {};
  modePage('Training camp', s.guest ? 'Earn up to three stars in every drill.' : 'Every new star pays one token.', drills, L.DRILLS[s.sport].map(d => `<article><h2>${d.name}</h2><p>${d.text}</p><p class="stars">${[1, 2, 3].map(n => star((s.camp[d.id] || 0) >= n)).join('')}<span>${d.goals.join(', ')} ${d.unit}</span></p><button class="go" data-drill="${d.id}">Start drill</button></article>`).join('') + `<article><h2>Free practice</h2><p>Play as long as you like. Nothing is scored.</p><p class="stars"><span>No stars, no pressure</span></p><button id="free">Practice</button></article>`);
  const first = fn => () => s.seen ? fn() : lesson(fn);
  app.querySelectorAll('[data-drill]').forEach(b => b.onclick = first(() => drill(L.DRILLS[s.sport].find(d => d.id === b.dataset.drill)))); $('#free').onclick = first(practice);
}
function scenarios() {
  const s = career; s.scen ??= {};
  modePage('Game scenarios', s.guest ? 'Drop into the end of a close game.' : `Drop into the end of a close game. Each new win pays ${L.SCENARIO_PAY} tokens.`, scenarios, L.SCENARIOS[s.sport].map(d => `<article><h2>${d.name}</h2><p>${d.text}</p><div class="levels" role="group" aria-label="${d.name} level">${L.LEVELS.map((l, i) => `<button data-sc="${d.id}" data-level="${i + 1}">${(s.scen[d.id] || []).includes(i + 1) ? star(true) : ''}${l.name}</button>`).join('')}</div></article>`).join(''));
  app.querySelectorAll('[data-sc]').forEach(b => { const go = () => scenario(L.SCENARIOS[s.sport].find(d => d.id === b.dataset.sc), +b.dataset.level); b.onclick = () => s.seen ? go() : lesson(go); });
}
async function drill(d) {
  const s = career, us = L.teamOf(s, s.team), st = gameScreen(us, us), root = $('.game'); let score = 0;
  const line = i => { $('.score').innerHTML = `<div class="side" style="--c:${us.color}"><span>${d.name}</span><span class="big">${score}</span></div><div class="clock"><span>${Math.min(i + 1, d.reps)} of ${d.reps}</span><small>Stars at ${d.goals.join(', ')}</small></div><button id="stop">Quit</button>`; $('#stop').onclick = drills; };
  for (let i = 0; i < d.reps; i++) { line(i); const o = d.rep(i); const x = await run(st, o.type || 'drive', null, false, { ...o, single: true, quick: true, title: i ? `${i + 1} of ${d.reps}` : d.name, guard: s.guest ? 50 : L.leagueOf(s).guard }); if (!root.isConnected) return; score += d.score(x); line(i + 1); }
  sound('horn'); const n = L.starsFor(d, score), pay = L.payDrill(s, d.id, n); save(); await sleep(500); if (!root.isConnected) return;
  const all = L.DRILLS[s.sport], next = all[(all.indexOf(d) + 1) % all.length], need = d.goals[n]; drills(); if (pay) sound('token');
  ask(`<div class="${n ? 'won' : 'lost'}"><h2>${d.name}</h2><p class="big final">${score} ${d.unit}</p><p class="stars big3">${[1, 2, 3].map(k => star(n >= k)).join('')}</p></div><p>${n === 3 ? 'Perfect. Nothing left to prove here.' : `${need} ${d.unit} gets you ${n ? 'the next star' : 'your first star'}.`}${pay && !s.guest ? ` <b>You earned ${many(pay, 'token')}.</b>` : ''}</p><div class="row"><button class="go" id="again">Try again</button><button id="next">Next: ${next.name}</button><button class="text" id="no">All drills</button></div>`, { again: () => drill(d), next: () => drill(next), no() {} });
}
async function scenario(d, level) {
  const s = career, lv = L.LEVELS[level - 1], us = L.teamOf(s, s.team), them = L.leagueOf(s).teams.find(t => t.id !== s.team && t.color !== us.color), st = gameScreen(us, them), root = $('.game'), t = L.startScenario(d), foot = s.sport === 'football';
  const board = () => { const left = t.steps.length - t.i; $('#us').textContent = t.us; $('#them').textContent = t.them; $('#clock').textContent = t.ot ? 'Overtime' : foot ? `${many(Math.max(1, left), 'drive')} left` : d.clock && !t.i ? '0:05 left' : left > 1 ? `${Math.floor(left * 14 / 60)}:${String(left * 14 % 60).padStart(2, '0')} left` : '0:09 left'; $('#line').textContent = `${d.name}, ${lv.name}`; };
  board(); sound('horn');
  while (!t.over) {
    const step = t.steps[t.i], final = t.i === t.steps.length - 1, gap = t.us - t.them, title = t.i ? undefined : gap ? `${gap < 0 ? 'Down' : 'Up'} ${Math.abs(gap)}` : 'Tie game';
    const x = await run(st, foot ? 'drive' : step, null, final && gap <= 0, { ...(foot ? { goal: step } : { clock: t.i ? 0 : d.clock }), title: title && !foot ? title : undefined, guard: lv.guard, foeTeam: them, energy: 0.85 }); if (!root.isConnected) return;
    const lines = L.stepScenario(t, x); board(); lines.forEach(say); if (lines.length && !t.over) { await sleep(1300); if (!root.isConnected) return; }
  }
  sound('horn'); if (t.won) sound('cheer'); const pay = t.won ? L.payScenario(s, d.id, level) : 0; save(); await sleep(600); if (!root.isConnected) return;
  scenarios(); if (pay && !s.guest) sound('token'); if (t.won) stages[0].scene.party = true;
  ask(`<div class="${t.won ? 'won' : 'lost'}"><h2>${t.won ? (d.big ? 'Champions!' : 'You pulled it off') : 'Not this time'}</h2><p class="big final">${t.us}–${t.them}</p></div><p>${d.name} on ${lv.name}.${pay && !s.guest ? ` <b>You earned ${many(pay, 'token')}.</b>` : ''}</p><div class="row"><button class="go" id="again">${t.won ? 'Play again' : 'Try again'}</button>${t.won && level < 3 ? `<button id="up">Try ${L.LEVELS[level].name}</button>` : ''}<button class="text" id="no">All scenarios</button></div>`, { again: () => scenario(d, level), up: () => scenario(d, level + 1), no() {} });
}

// ---------- Create a player
function create(sport) {
  const S = L.SPORTS[sport], P = Object.entries(S.positions);
  let who = { name: '', number: 7, pos: P[0][0], skin: SKINS[2], hair: HAIRS[0], style: 0, team: 'cedar' };
  try { const d = JSON.parse(pref('draft-' + sport)); if (d && S.positions[d.pos] && L.COLLEGES.some(t => t.id === d.team)) who = { ...who, ...d }; } catch { /* start fresh */ }
  const radio = (name, list) => list.map(([v, inner, cls = '', style = '']) => `<label><input type="radio" name="${name}" value="${v}" ${String(who[name]) === String(v) ? 'checked' : ''}><span class="${cls}" style="${style}">${inner}</span></label>`).join('');
  show(`<div class="make"><div class="look"><canvas aria-hidden="true"></canvas></div><form id="form"><h1>New ${sport} player</h1>
    <div class="two"><label><b>Name</b><input id="name" name="name" maxlength="18" autocomplete="off" placeholder="Your player's name" value="${esc(who.name)}"></label><label><b>Number</b><input id="number" name="number" type="number" inputmode="numeric" min="0" max="99" value="${+who.number || 0}"></label></div>
    <fieldset><legend>Position</legend><div class="opts">${radio('pos', P.map(([id, p]) => [id, `${p.name}<small>${p.note}</small>`]))}</div></fieldset>
    <fieldset><legend>Skin</legend><div class="opts">${radio('skin', SKINS.map((c, i) => [c, `<span style="position:absolute;opacity:0">Skin tone ${i + 1}</span>`, 'dot', `background:${c}`]))}</div></fieldset>
    ${sport === 'basketball' ? `<fieldset><legend>Hair</legend><div class="opts">${radio('style', STYLES.map((n, i) => [i, n]))}</div></fieldset><fieldset><legend>Hair color</legend><div class="opts">${radio('hair', HAIRS.map((c, i) => [c, `<span style="position:absolute;opacity:0">Hair color ${i + 1}</span>`, 'dot', `background:${c}`]))}</div></fieldset>` : ''}
    <fieldset><legend>College</legend><div class="opts schools">${radio('team', L.COLLEGES.map(t => [t.id, `${t.name}<small>${t.nick}, ${t.str > 54 ? 'strong team' : t.str > 49 ? 'average team' : 'weak team'}</small>`, '', `--c:${t.color}`]))}</div></fieldset>
    <div class="row"><button class="go large">Join the team</button><button type="button" class="text" id="back">Back</button></div></form></div>`, sport);
  const team = () => L.COLLEGES.find(t => t.id === who.team), look = () => ({ ...who, kit: team().color, trim: team().trim, helmet: sport === 'football' });
  const sc = new Scenery(sport, look(), team(), { at: 0.5, face: 1, tall: S.positions[who.pos].height, size: innerWidth > 700 ? 0.3 : 0.36 }); stage($('canvas'), sc);
  const form = $('#form');
  form.oninput = () => { const f = new FormData(form); who = { ...who, ...Object.fromEntries(f), style: +(f.get('style') || 0), number: Math.max(0, Math.min(99, Math.floor(+f.get('number')) || 0)) }; sc.look = look(); sc.team = team(); sc.tall = S.positions[who.pos].height; pref('draft-' + sport, JSON.stringify(who)); };
  form.onsubmit = e => { e.preventDefault(); form.oninput(); who.name = who.name.trim() || 'Rookie'; career = L.newCareer(sport, who); save(); home(); ask(`<div class="won"><h2>Welcome to ${esc(L.teamOf(career, career.team).name)}</h2><p class="big final">Training camp is open</p></div><p>Drills teach you the controls, and every star you earn pays a token. Ten tokens buy your first level.</p><div class="row"><button class="go" id="yes">Go to training camp</button><button id="no">Skip to game 1</button></div>`, { yes: drills, no() {} }); };
  $('#back').onclick = title;
}

// ---------- Career home
const statNames = s => s.sport === 'basketball' ? [['pts', 'points'], ['reb', 'rebounds'], ['ast', 'assists'], ['min', 'minutes']] : [['yds', 'yards'], ['td', 'touchdowns'], ['min', 'minutes']];
const yearName = s => s.league === 'college' ? ['Freshman', 'Sophomore', 'Junior', 'Senior'][s.year - 1] + ' year' : `Pro year ${s.year}`;
function home() {
  const s = career, team = L.teamOf(s, s.team), z = s.season, next = L.nextGame(s), ovr = L.overall(s), t = L.table(s), mine = z.teams[s.team], place = t.findIndex(x => x.id === s.team) + 1;
  if (s.retired) return legacy();
  const opp = next && L.teamOf(s, next.opp), champ = z.champ && L.teamOf(s, z.champ);
  let card;
  if (next) card = `<p>${next.label}, ${next.home ? 'home' : 'away'}</p><h1>${next.home ? 'vs' : 'at'} ${opp.name} ${opp.nick}</h1><p>You should play about ${many(L.minutesFor(s), 'minute')}. Coach's challenge, +${L.CHALLENGE_PAY}: ${L.challengeOf(s).text.toLowerCase()}.</p><div class="row"><button class="go large" id="play">Play game</button><button class="text" id="practice">Training camp</button><button class="text" id="scen">Scenarios</button></div>`;
  else {
    const last = s.league === 'college' && s.year >= 4, end = s.league === 'pro' && s.year >= L.MAX_PRO_YEARS;
    card = `<p>${yearName(s)} is over: ${mine.w} wins, ${mine.l} losses</p><h1>${z.champ === s.team ? 'You won the championship!' : `${champ.name} won the title`}</h1><div class="row">${last || end ? '' : `<button class="go large" id="again">Play next season</button>`}${s.league === 'college' ? `<button class="${last ? 'go large' : ''}" id="draft">Enter the pro draft</button>` : `<button class="${end ? 'go large' : ''}" id="retire">Retire</button>`}</div>`;
    if (s.league === 'college') { const n = L.draftPick(s); card += `<p>Scouts say: ${n > 60 ? 'you would not be drafted yet' : `around pick ${n} of 60`}.</p>`; }
  }
  const tasks = L.tasksOf(s).map(q => ({ q, p: L.taskProgress(s, q) })), open = tasks.filter(x => !x.p.done), done = tasks.filter(x => x.p.done);
  const item = ({ q, p }) => `<li class="task"><span>${q.name}${q.repeat && p.times ? ` <span class="small">again (done ${p.times}×)</span>` : ''}</span><span class="pay">+${q.pay}</span>${p.need > 1 ? `<div class="bar"><i style="width:${p.have / p.need * 100}%"></i></div><small>${p.have} / ${p.need}</small>` : ''}</li>`;
  const need = Math.max(0, L.LEVEL_COST - s.tokens);
  show(`<div class="hero"><canvas aria-hidden="true"></canvas><div class="who"><span>${esc(s.who.name)}, ${L.posOf(s).name}, ${team.name} ${team.nick}</span><button id="menu">Menu</button></div><div class="card">${card}</div></div>
  <div class="level"><div class="ovr"><span class="big">${ovr}</span><div><h2>${L.rankOf(ovr)}</h2><p>Level ${s.level}, ${yearName(s).toLowerCase()}</p></div></div>
    <div><p><b>${many(s.tokens, 'token')}</b>${need ? `, ${need} more to level up` : '. You can level up!'}</p><div class="tokens" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i class="${i < s.tokens ? 'on' : ''}"></i>`).join('')}</div></div>
    <button class="large" id="level" ${need ? 'disabled' : ''}>Level up (10 tokens)</button></div>
  <div class="home">
    <section><h2>Skills${s.points ? `: ${many(s.points, 'upgrade')} to use` : ''}</h2><ul class="panel">${L.skillsOf(s).map(k => `<li class="skill"><div>${k.name}<br><small>${k.note}</small><div class="bar"><i style="width:${s.skills[k.id]}%"></i></div></div><span class="big">${s.skills[k.id]}</span>${s.points && s.skills[k.id] < 99 ? `<button data-up="${k.id}" aria-label="Upgrade ${k.name} by ${L.gainAt(s.skills[k.id])}">+</button>` : '<span></span>'}</li>`).join('')}</ul></section>
    <section><h2>Tasks that pay tokens</h2><ul class="panel">${open.slice(0, 6).map(item).join('')}<details ${pref('all') ? 'open' : ''}><summary>All tasks (${open.length > 6 ? `${open.length - 6} more, ` : ''}${done.length} done)</summary><ul>${open.slice(6).map(item).join('')}${done.map(({ q }) => `<li class="done"><s>${q.name}</s><span>Done</span></li>`).join('')}</ul></details></ul></section>
    <section><h2>Standings: you are ${place}${['th', 'st', 'nd', 'rd'][place] || 'th'}</h2><div class="panel"><table><tr><th>Team</th><th>W</th><th>L</th><th>+/−</th></tr>${t.map((x, i) => { const q = L.teamOf(s, x.id); return `<tr class="${x.id === s.team ? 'me' : ''} ${i === 3 ? 'cut' : ''}"><td><i class="chip" style="background:${q.color}"></i>${q.name}</td><td>${x.w}</td><td>${x.l}</td><td>${x.diff > 0 ? '+' : x.diff < 0 ? '−' : ''}${Math.abs(x.diff)}</td></tr>`; }).join('')}</table><p class="small" style="padding:10px 0">The top four make the playoffs.</p></div></section>
    <section><h2>Your season</h2><div class="panel"><div class="stats">${statNames(s).map(([k, n]) => `<div><span class="big">${L.per(z.stats, k)}</span>${n} a game</div>`).join('')}</div><ul>${z.results.slice(-5).reverse().map(r => `<li class="done"><span>${r.us > r.them ? 'Won' : 'Lost'} ${r.home ? 'vs' : 'at'} ${L.teamOf(s, r.opp).name}</span><b>${r.us}–${r.them}</b></li>`).join('') || '<li>No games yet. Your first one is up next.</li>'}</ul></div>
    ${s.history.length ? `<h2 style="margin:26px 0 12px">Career so far</h2><div class="panel">${historyList(s)}</div>` : ''}</section>
  </div>`, s.sport, team);
  stage($('canvas'), new Scenery(s.sport, lookOf(s), team, { at: innerWidth > 700 ? 0.76 : 0.82, tall: L.posOf(s).height }));
  $('details').ontoggle = e => pref('all', e.target.open ? '1' : '');
  $('#menu').onclick = menu;
  $('#level').onclick = () => { if (L.levelUp(s)) { save(); sound('level'); keepScroll(home); $('[data-up]')?.focus({ preventScroll: true }); $('.home').scrollIntoView({ block: 'start' }); } };
  app.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const id = b.dataset.up; if (L.upgrade(s, id)) { save(); sound('token'); keepScroll(home); ($(`[data-up=${id}]`) || $('#play'))?.focus({ preventScroll: true }); } });
  if (next) { $('#play').onclick = () => s.seen ? game() : lesson(game); $('#practice').onclick = drills; $('#scen').onclick = scenarios; return; }
  if ($('#again')) $('#again').onclick = () => { L.nextSeason(s); save(); home(); };
  if ($('#draft')) $('#draft').onclick = () => s.year >= 4 ? draft() : ask(`<h2>Leave college for the draft?</h2><p>You can't come back to college. ${L.draftPick(s) > 60 ? 'Right now you would go undrafted and have to earn a spot from the end of the bench.' : 'Pro defenders are much tougher.'}</p><div class="row"><button class="go" id="yes">Enter the draft</button><button id="no">Stay in school</button></div>`, { yes: draft, no() {} });
  if ($('#retire')) $('#retire').onclick = () => ask(`<h2>Retire now?</h2><p>This ends ${esc(s.who.name)}'s career for good.</p><div class="row"><button class="go" id="yes">Retire</button><button id="no">Keep playing</button></div>`, { yes() { L.retire(s); save(); legacy(); }, no() {} });
}
const keepScroll = fn => { const y = scrollY; fn(); scrollTo(0, y); };
const historyList = s => `<ul>${[...s.history].reverse().map(h => `<li class="done"><span>${h.league === 'college' ? 'College' : 'Pro'} year ${h.year}, ${L.LEAGUES[s.sport][h.league].teams.find(t => t.id === h.team).name}<br><span class="small">${statNames(s).slice(0, 2).map(([k, n]) => `${L.per(h.stats, k)} ${n}`).join(', ')} a game</span></span><b>${h.champ ? 'Champions' : `${h.w}–${h.l}`}</b></li>`).join('')}</ul>`;
function menu() {
  ask(`<h2>Menu</h2><div class="row"><button id="camp">Training camp</button><button id="scenes">Game scenarios</button><button id="how">How to play</button><button id="snd">${muteLabel()}</button><button id="sports">Start screen</button></div><p class="small">${canSave ? 'Your career is saved in this browser, on this device.' : 'This browser is not letting the game save, so your career will be lost when you close it.'}</p><div class="row"><button class="go" id="no">Back to career</button><button class="text" id="wipe">Start this career over</button></div>`, { camp: drills, scenes: scenarios, how: () => lesson(() => {}), snd() {}, sports: title, no() {}, wipe: () => ask(`<h2>Start over?</h2><p>This deletes ${esc(career.who.name)} and every token, skill and trophy.</p><div class="row"><button id="yes">Delete and start over</button><button class="go" id="no">Keep my career</button></div>`, { yes() { const k = career.sport; try { localStorage.removeItem(KEY + k); } catch { /* nothing saved */ } create(k); }, no() {} }) });
  $('#snd', box).onclick = e => flipMute(e.target);
}
function draft() {
  const s = career, x = L.enterDraft(s), t = L.teamOf(s, s.team); save(); sound('horn'); home();
  ask(`<div class="${x.pick ? 'won' : 'lost'}"><h2>${x.pick ? `Pick ${x.pick}: ${esc(s.who.name)}` : 'You went undrafted'}</h2><p class="big final">${t.name} ${t.nick}</p></div><p>${x.pick ? 'You are a pro now.' : 'One team gave you a tryout and the last seat on the bench. Prove them wrong.'} The players here are bigger, faster and smarter.</p>${paid(x.got)}<button class="go" id="ok">Go pro</button>`, { ok() {} });
}
function legacy() {
  const s = career, c = s.count, stats = s.sport === 'basketball' ? [['games', 'games'], ['wins', 'wins'], ['titles', 'titles'], ['pts', 'points'], ['reb', 'rebounds'], ['ast', 'assists']] : [['games', 'games'], ['wins', 'wins'], ['titles', 'titles'], ['yds', 'yards'], ['td', 'touchdowns']], t = L.teamOf(s, s.team);
  show(`<div class="hero"><canvas aria-hidden="true"></canvas><div class="who"><span>${esc(s.who.name)}</span><button id="sports">Switch sport</button></div><div class="card"><p>Retired, level ${s.level}</p><h1>${c.titles >= 5 ? 'An all-time great' : c.titles ? 'A champion' : c.wins > 80 ? 'A real pro' : 'A career to be proud of'}</h1><button class="go large" id="new">Start a new career</button></div></div><div class="home"><section><h2>The numbers</h2><div class="panel"><div class="stats">${stats.map(([k, n]) => `<div><span class="big">${c[k].toLocaleString()}</span>${n}</div>`).join('')}</div></div></section><section><h2>Season by season</h2><div class="panel">${historyList(s)}</div></section></div>`, s.sport, t);
  stage($('canvas'), new Scenery(s.sport, lookOf(s), t, { tall: L.posOf(s).height })); $('#sports').onclick = title; $('#new').onclick = () => create(s.sport);
}
const paid = got => got.length ? `<ul>${got.map(g => `<li><span>${g.name}</span><span class="pay">+${g.pay}</span></li>`).join('')}</ul>` : '';

// ---------- How to play
function lesson(then) {
  const touch = matchMedia('(pointer: coarse)').matches, k = (key, btn) => touch ? `<b>${btn}</b>` : `<kbd>${key}</kbd>`, move = touch ? '<b>the stick</b>' : '<kbd>←</kbd> <kbd>→</kbd>', all = touch ? '<b>the stick</b>' : 'the <kbd>arrow keys</kbd>', pos = career.who.pos;
  const lines = career.sport === 'basketball' ? [`Move with ${move}. In the shooting drill you can run in every direction.`, `Shoot: hold ${k('Space', 'Shoot')}, let go when the white line is in the green. Get close for an easier shot.`, `Cross over your defender with ${k('C', 'Move')}, then drive.`, `Pass with ${k('V', 'Pass')} when your teammate is open.`, `On defense, stay close. ${k('Space', 'Jump')} blocks a shot, ${k('C', 'Steal')} goes for the ball.`]
    : [`You get three plays to reach the end zone.`, ...(pos === 'quarterback' ? [`Throw to receiver 1, 2 or 3 ${touch ? 'by tapping them or their button' : 'with <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>'}. Green means open. Then you run with the catch.`, 'Throw before the rush reaches you, or run past the yellow line.'] : pos === 'receiver' ? ['Run your route any way you like and lose your defender.', `When the ball is in the air, get to the circle and press ${k('Space', 'Catch')} as the yellow ring closes.`] : ['You get the handoff. Follow your blockers and find a gap.']), `Run with ${all}.`, `Juke with ${k('Space', 'Juke')} just before a tackler reaches you.`];
  ask(`<h2>How to play</h2><ul>${lines.map(l => `<li style="display:block">${l}</li>`).join('')}</ul><p>You are not good yet, so expect to miss. Finish tasks for tokens. Ten tokens buy a level.</p><button class="go" id="ok">Got it</button>`, { ok() { career.seen = 1; save(); then(); } });
}

// ---------- Playing
function sceneFor(type, g, done, last, extra = {}) {
  const s = career, us = L.teamOf(s, s.team), them = g ? L.teamOf(s, g.next.opp) : extra.foeTeam || L.leagueOf(s).teams.find(t => t.id !== s.team), house = g && !g.next.home ? them : us, foot = s.sport === 'football';
  const any = n => ({ skin: SKINS[Math.floor(Math.random() * 5)], hair: HAIRS[Math.floor(Math.random() * 3)], style: Math.floor(Math.random() * 5), number: n, helmet: foot });
  const o = { type, role: s.who.pos, skills: s.skills, guard: g ? g.guard : L.leagueOf(s).guard - 6, energy: g ? g.energy : 1, height: L.posOf(s).height, home: house, away: them, last, done, sound, me: lookOf(s), foe: { ...any(24), kit: them.color, trim: them.trim }, mate: { ...any(5), kit: us.color, trim: us.trim }, ...extra };
  return foot ? new Field(o) : new Court(o);
}
function padFor(scene) {
  const B = (k, name, key, main) => `<button data-k="${k}" class="${main ? 'main' : ''}">${name}<small>${key}</small></button>`, touch = matchMedia('(pointer: coarse)').matches, t = x => touch ? '' : x;
  let set;
  if (scene instanceof Court) set = scene.x.type === 'defense' && !scene.fast ? B('b', 'Steal', t('C')) + B('a', 'Jump', t('Space'), 1) : (scene.x.type === 'offense' && !scene.solo && !scene.open && !(scene.fast) ? B('p', 'Pass', t('V')) : '') + B('b', 'Move', t('C')) + B('a', 'Shoot', touch ? 'hold' : 'hold Space', 1);
  else set = scene.has === 'qb' ? [1, 2, 3].map(n => B(n, n, t('key ' + n))).join('') : B('a', scene.has === 'me' || scene.role === 'quarterback' ? 'Juke' : 'Catch', t('Space'), 1);
  const acts = $('.acts'); if (acts && acts.dataset.set !== set) { acts.dataset.set = set; acts.innerHTML = set; }
}
function wirePad() {
  $('.pad').innerHTML = '<div class="stick" role="application" aria-label="Move stick"><i></i></div><div class="acts"></div>';
  const st = $('.stick'), knob = $('i', st); let id = null;
  const aim = e => { const r = st.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const n = Math.max(1, Math.hypot(x, y)); x /= n; y /= n; knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`; input.stick = [Math.abs(x) > 0.33 ? Math.sign(x) : 0, Math.abs(y) > 0.36 ? Math.sign(y) : 0]; input.aim(); };
  const off = e => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; input.stick = [0, 0]; input.aim(); };
  st.onpointerdown = e => { id = e.pointerId; st.setPointerCapture(id); aim(e); }; st.onpointermove = e => { if (e.pointerId === id) aim(e); }; st.onpointerup = st.onpointercancel = off;
  const acts = $('.acts');
  acts.onpointerdown = e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); const k = b.dataset.k; input.press(k); const up = x => { if (x.pointerId !== e.pointerId) return; input.lift(k); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointerup', up); addEventListener('pointercancel', up); };
  acts.oncontextmenu = e => e.preventDefault();
}
function gameScreen(us, them) {
  const side = (t, id) => `<div class="side" style="--c:${t.color}"><span>${t.nick}</span><span class="big" id="${id}">0</span></div>`;
  show(`<div class="game"><div class="score">${side(us, 'us')}<div class="clock"><span id="clock"></span><small id="line"></small></div>${side(them, 'them')}</div><div class="view"><canvas aria-label="The game"></canvas><div class="feed" role="status"></div></div><div class="pad"></div></div>`, career.sport, L.teamOf(career, career.team));
  const st = stage($('canvas'), null, input); playing = true;
  $('canvas').onpointerdown = e => { const f = st.scene; if (!(f instanceof Field) || f.has !== 'qb') return; const r = e.target.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, near = f.mates.filter(m => m.sx).map(m => [Math.hypot(m.sx - x, m.sy - y), m]).sort((a, b) => a[0] - b[0])[0]; if (near && near[0] < 70) { input.press(String(near[1].id)); input.lift(String(near[1].id)); } };
  return st;
}
const boxLine = (s, b) => s.sport === 'basketball' ? `${b.pts} pts, ${b.reb} reb, ${b.ast} ast` : `${b.yds} yds, ${b.td} TD`;
const say = t => { const f = $('.feed'); if (!f) return; const p = document.createElement('p'); p.textContent = t; f.append(p); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => p.remove(), 2600); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Runs one scene to its end, keeping the buttons right for what you can do now
const run = (st, type, g, last, extra) => new Promise(done => { wirePad(); $('.feed').textContent = ''; input.hits.clear(); let over = false; const sc = sceneFor(type, g, x => { if (!over) { over = true; done(x); } }, last, extra), step = sc.step.bind(sc); sc.step = (dt, inp) => { step(dt, inp); padFor(sc); }; padFor(sc); st.set(sc); });

async function game() {
  const s = career, g = L.startGame(s), us = L.teamOf(s, s.team), them = L.teamOf(s, g.next.opp), st = gameScreen(us, them), root = $('.game');
  const live = () => root.isConnected; let fast = pref('fast') === '1', skip = false;
  const board = () => { $('#us').textContent = g.us; $('#them').textContent = g.them; $('#clock').textContent = L.clockText(g); $('#line').textContent = boxLine(s, g.box); };
  const between = () => {
    st.set(new Action(g, s, us, them, g.next.home ? us : them));
    $('.pad').innerHTML = `<div class="idle"><div><b id="where"></b><br><span class="mini" id="chal">Challenge: ${L.challengeOf(s).text}</span></div><div class="row"><button id="fast"></button><button id="skip">Skip to the end</button></div></div>`;
    const lab = () => { $('#fast').textContent = fast ? 'Slow the clock' : 'Speed up the clock'; }; lab();
    $('#fast').onclick = () => { fast = !fast; pref('fast', fast ? '1' : '0'); lab(); }; $('#skip').onclick = () => { skip = true; };
  };
  const where = () => { const w = $('#where'); if (w) w.textContent = g.on.has(g.minute) ? "You're in the game" : "You're on the bench"; };
  board(); between(); where(); sound('horn');
  while (!g.over) {
    if (!skip) { await sleep(fast ? 130 : 420); while (document.hidden && live()) await sleep(300); if (!live()) return; }
    const { lines, moment, last } = L.playMinute(s, g); board(); where(); if (!skip) lines.slice(-2).forEach(say);
    if (!moment) continue;
    if (skip) { L.applyMoment(s, g, L.autoMoment(s, g, moment)); continue; }
    await sleep(350); if (!live()) return;
    const x = await run(st, moment, g, last); if (!live()) return;
    const more = L.applyMoment(s, g, x); between(); board(); where(); more.forEach(say);
  }
  sound('horn'); board();
  const res = L.finishGame(s, g); save(); playing = false; if (!skip) await sleep(700); if (!live()) return;
  results(res);
}
function results(x) {
  const s = career, opp = L.teamOf(s, x.opp), b = x.box, total = x.got.reduce((n, g) => n + g.pay, 0);
  const stats = s.sport === 'basketball' ? [[b.pts, 'points'], [b.reb, 'rebounds'], [b.ast, 'assists'], [b.stl + b.blk, 'stops'], [b.min, 'minutes']] : [[b.yds, 'yards'], [b.td, 'touchdowns'], [`${b.good}/${b.plays}`, s.who.pos === 'quarterback' ? 'completed' : s.who.pos === 'receiver' ? 'caught' : 'runs'], [b.to, 'turnovers'], [b.min, 'minutes']];
  const [was, now] = x.minutes, sameLeague = now !== was;
  if (total) sound('token'); home();
  ask(`<div class="${x.won ? 'won' : 'lost'}"><h2>${x.champion ? 'Champions!' : x.won ? 'You won' : 'You lost'}, ${x.home ? 'vs' : 'at'} ${opp.name}</h2><p class="big final">${x.us}–${x.them}</p></div><div class="stats">${stats.map(([n, l]) => `<div><span class="big">${n}</span>${l}</div>`).join('')}</div><p>Coach's grade: <b>${x.grade.toFixed(1)}</b> out of 10.${sameLeague ? ` You'll play ${now > was ? 'more' : 'less'} next time: about ${many(now, 'minute')}.` : ''}${x.madePlayoffs ? ' <b>You made the playoffs!</b>' : ''}</p>${total ? `<h3>${many(total, 'token')} earned</h3>${paid(x.got)}` : '<p>No tokens this time. Check your tasks for the next one.</p>'}<button class="go" id="ok">${s.tokens >= L.LEVEL_COST ? 'Continue and level up' : 'Continue'}</button>`, { ok() { if (s.tokens >= L.LEVEL_COST) $('.level')?.scrollIntoView({ block: 'center' }); } });
}
async function practice() {
  const s = career, us = L.teamOf(s, s.team), st = gameScreen(us, us), root = $('.game'); let n = 0, made = 0;
  $('.score').innerHTML = `<div class="side" style="--c:${us.color}"><span>Practice</span></div><div class="clock"><span id="line">No tokens, no pressure</span></div><button id="stop">Done</button>`;
  $('#stop').onclick = drills;
  while (root.isConnected) {
    const x = await run(st, s.sport === 'football' ? 'drive' : n % 3 === 2 ? 'defense' : 'offense', null, false); if (!root.isConnected) return;
    n++; if (x.pts || x.assist || x.stl || x.blk || x.td || (x.type === 'defense' && !x.allowed)) made++; $('#line').textContent = `${made} good out of ${n}`;
  }
}

if (location.hash === '#test') window.walkOn = { L, input, get career() { return career; }, get scene() { return stages[0]?.scene; }, home, save, title };
document.fonts?.ready.then(() => stages.forEach(x => x.paint()));
document.fonts?.ready.then(() => { if ($('.title')) title(); }); // redraw the painted floors in the right lettering
title();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
