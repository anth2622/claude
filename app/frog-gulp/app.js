import { SUBJECTS, ALL, GRADES, shuffle, spoken } from './skills.js';
import * as E from './engine.js';
import { STORIES } from './stories.js';
import { frog, foe, scene, mark, SKINS, HATS, FOES } from './art.js';
import { GAMES, makeGames } from './games.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const view = $('#view'), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const KEY = 'frog-gulp-v1', NAMES = { math: 'Math', reading: 'Reading' };
const today = () => E.dayKey();

/* ---------- saving: on this device only ---------- */
let db = { kids: [], scores: [], sound: true }, kid = null, canSave = true;
try { const d = JSON.parse(localStorage.getItem(KEY)); if (d?.kids) db = { sound: d.sound !== false, kids: d.kids.map(E.cleanKid), scores: E.cleanScores(d.scores) }; } catch { /* start fresh */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); canSave = true; } catch { canSave = false; } };
navigator.storage?.persist?.().catch(() => {});

/* ---------- sound ---------- */
let ac;
const beep = (...notes) => {
  if (!db.sound) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    notes.forEach(([f, at = 0, len = .12, type = 'square', vol = .06]) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); });
  } catch { /* no sound here */ }
};
const SFX = { hop: () => beep([260, 0, .04]), yes: (m = 1) => beep([440 + m * 60], [660 + m * 90, .07, .12]), no: () => beep([170, 0, .14, 'sawtooth'], [110, .13, .28, 'sawtooth']), life: () => beep([784], [988, .08], [1319, .16, .25]), win: () => beep([523], [659, .09], [784, .18], [659, .27], [1047, .36, .3]),
  ping: d => beep([1100 - d * 60, 0, .3, 'sine', .12]), beat: n => beep([n % 2 ? 62 : 73, 0, .09, 'triangle', .14]) };
const synth = window.speechSynthesis;
const english = () => { try { return synth?.getVoices().filter(v => /^en/i.test(v.lang)) || []; } catch { return []; } };
const canSpeak = () => db.sound && english().length > 0;
english(); // some browsers only load voices once asked
const say = text => {
  if (!canSpeak()) return;
  synth.cancel(); const u = new SpeechSynthesisUtterance(spoken(text)), vs = english();
  u.voice = vs.find(v => /en.US/i.test(v.lang) && v.default) || vs.find(v => /en.US/i.test(v.lang)) || vs[0]; u.lang = u.voice.lang; u.rate = .88; synth.speak(u);
};
const ear = '<button class="flat" data-say aria-label="Read it to me"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8q3 4 0 8M19 5q5 7 0 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>';

/* ---------- screens ---------- */
let leave = null, playing = false, lastTouch = 0;
const show = (html, { play = false, off = null } = {}) => { leave?.(); leave = off; playing = play; synth?.cancel(); document.body.classList.toggle('young', !!kid && kid.grade < 2); view.innerHTML = html; scrollTo(0, 0); };
const on = (sel, fn, type = 'click') => $$(sel, view).forEach(b => b.addEventListener(type, e => fn(b, e)));
const me = mood => frog(kid.skin, kid.hat, mood);
const topbar = (title, right = '') => `<div class="top"><button class="flat" id="back">Back</button><b class="grow">${title}</b>${right}</div>`;
for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { lastTouch = Date.now(); }, true);
// Minutes count only while someone is really playing: page visible, touched in the last 30 seconds.
setInterval(() => { if (kid && playing && !document.hidden && Date.now() - lastTouch < 30000) { const d = E.day(kid, today()); if (++d.sec % 10 === 0) save(); } }, 1000);

function who() {
  kid = null;
  show(`${scene('green', 'none')}<h1>Frog Gulp</h1><p>Gulp what fits the rule. Don't get caught.</p>
    ${db.kids.length ? `<h2>Select player</h2><div class="who">${db.kids.map((k, i) => `<button data-kid="${i}">${frog(k.skin, k.hat)}${esc(k.name)}</button>`).join('')}</div>` : ''}
    ${db.kids.length ? '<div class="row"><button id="add">New player</button><button class="flat" id="parents">Grown-ups</button></div>' : ''}
    <form class="sheet" id="new" ${db.kids.length ? 'hidden' : ''}><label class="f" for="name">Player name<input id="name" maxlength="20" autocomplete="off" required></label>
    <label class="f" for="grade">Grade<select id="grade">${GRADES.map((g, i) => `<option value="${i}" ${i === 5 ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
    <button class="go">Start</button><p>Names and scores stay on this device.</p></form>${db.kids.length ? '' : '<button class="flat" id="parents">Grown-ups: how it works, or restore a backup</button>'}`);
  on('[data-kid]', b => { kid = db.kids[b.dataset.kid]; home(); });
  on('#add', b => { $('#new').hidden = false; b.hidden = true; $('#name').focus(); });
  on('#parents', gate);
  on('#new', (f, e) => { e.preventDefault(); const name = $('#name').value.trim(); if (!name) return; kid = E.newKid(name, +$('#grade').value); db.kids.push(kid); save(); home(); }, 'submit');
}

const skillLine = s => { if (!kid.placed[s]) return 'Take the level test'; const id = E.current(kid, s); return id ? ALL[id].name : 'All clear. Keep it sharp'; };
function home() {
  const mins = Math.floor(E.day(kid, today()).sec / 60), done = mins >= kid.goal, best = g => db.scores.find(s => s.game === g)?.score;
  show(`${scene(kid.skin, kid.hat)}<div class="row"><h2 class="grow">${esc(kid.name)}</h2><span>${kid.flies} flies</span></div>
    <div><p>${done ? "That's your time for today. Go do something else for a while." : `Played today: ${mins} of ${kid.goal} min`}</p><div class="bar"><i style="width:${Math.min(100, mins / kid.goal * 100)}%"></i></div></div>
    <h2>Games</h2><div class="arcade">${Object.entries(GAMES).map(([g, [name, line]]) => `<button data-game="${g}">${mark(g)}<b>${name}</b><span>${line}</span>${best(g) !== undefined ? `<i>Best ${best(g)}</i>` : ''}</button>`).join('')}</div>
    <h2>Training</h2><div class="menu">${['math', 'reading'].map(s => `<button data-go="${s}"><b>${NAMES[s]}</b><span>${skillLine(s)}</span></button>`).join('')}
    <button id="story"><b>Read</b><span>${Object.keys(kid.stories).length} of ${STORIES.length} stories</span></button><button id="shop"><b>Skins</b><span>Spend your flies</span></button></div>
    <div class="row"><button class="flat" id="sound" aria-pressed="${db.sound}">Sound: ${db.sound ? 'on' : 'off'}</button><button class="flat" id="switch">Switch player</button><button class="flat" id="parents">Grown-ups</button></div>`);
  on('[data-go]', b => kid.placed[b.dataset.go] ? start(b.dataset.go) : place(b.dataset.go));
  on('[data-game]', b => b.dataset.game === 'gulp' ? arcadeMenu() : games[b.dataset.game]()); on('#story', stories); on('#shop', shop); on('#switch', who); on('#parents', gate);
  on('#sound', () => { db.sound = !db.sound; save(); home(); });
}

/* ---------- one question, used by the level finder, the check and stories ---------- */
const dots = n => `<div class="dots" style="--n:${n > 4 ? Math.ceil(n / 2) : n}">${'<i></i>'.repeat(n)}</div>`;
// Draws q into el and calls done(ok) once the child has moved on.
function question(el, q, done, { teach = true } = {}) {
  let typed = '', over = false;
  const isSum = q.type === 'num', long = q.opts?.some(o => o.length > 13);
  const tiles = q.type === 'spell' ? shuffle([...q.a, ...shuffle([...'abdeimnoprstu'].filter(c => !q.a.includes(c))).slice(0, 2)]) : [];
  el.innerHTML = `<div class="frog">${me('happy')}</div><h2 class="${isSum && !q.dots ? 'sum' : 'words'}">${esc(q.q)}</h2>${q.dots ? dots(q.dots) : ''}${canSpeak() ? ear : ''}
    ${q.type === 'pick' ? `<div class="opts ${long ? 'long' : ''}">${q.opts.map((o, i) => `<button data-o="${i}">${esc(o)}</button>`).join('')}</div>` : `<div class="box" id="typed" aria-live="polite"></div>`}
    ${isSum ? `<div class="keys">${[7, 8, 9, 4, 5, 6, 1, 2, 3, q.dec ? '.' : q.neg ? '−' : 'Clear', 0].map(k => `<button data-k="${k}">${k}</button>`).join('')}<button class="go" data-k="ok">OK</button>${q.dec || q.neg ? '<button class="full" data-k="Clear">Clear</button>' : ''}</div>` : ''}
    ${tiles.length ? `<div class="tiles">${tiles.map((c, i) => `<button data-t="${i}">${c}</button>`).join('')}</div><div class="row"><button data-undo>Undo</button><button class="go" data-done>Done</button></div>` : ''}<div data-why></div>`;
  const speak = () => say(q.say || q.q);
  if (kid.aloud || q.type === 'spell') speak();
  $('[data-say]', el)?.addEventListener('click', speak);
  const finish = ok => {
    if (over) return; over = true;
    $$('.opts button', el).forEach(b => { if (q.opts[b.dataset.o] === q.a) b.classList.add('yes'); b.disabled = true; });
    $$('.keys button, .tiles button, [data-undo], [data-done]', el).forEach(b => { b.disabled = true; });
    $('.frog', el).innerHTML = me(ok ? 'gulp' : 'ouch'); SFX[ok ? 'yes' : 'no'](); $('#say').textContent = ok ? 'Right' : `Wrong. ${q.why}`;
    if (ok || !teach) return void setTimeout(() => el.isConnected && done(ok), 750);
    $$('.keys, .tiles, [data-undo], [data-done]', el).forEach(b => { b.hidden = true; b.style.display = 'none'; });
    $('[data-why]', el).innerHTML = `<div class="why"><span>${esc(q.why)}</span><button class="go">Next</button></div>`;
    if (kid.aloud) say(q.why);
    const b = $('.why button', el); b.focus(); b.addEventListener('click', () => done(false)); b.scrollIntoView({ block: 'nearest' });
  };
  const put = s => { typed = s; $('#typed', el).textContent = s; };
  const key = k => {
    if (over) return;
    if (k === 'ok') { if (/\d/.test(typed)) finish(Math.abs(+typed.replace('−', '-') - +q.a) < 1e-9); }
    else if (k === 'Clear') put(''); else if (k === '−') put(typed.startsWith('−') ? typed.slice(1) : `−${typed}`); else if (k === 'del') put(typed.slice(0, -1));
    else if (typed.length < 5 && !(k === '.' && typed.includes('.'))) put(typed + k);
  };
  $$('[data-k]', el).forEach(b => b.addEventListener('click', () => key(b.dataset.k)));
  $$('[data-o]', el).forEach(b => b.addEventListener('click', () => { const ok = q.opts[b.dataset.o] === q.a; if (!ok) b.classList.add('no'); finish(ok); }));
  const used = [];
  $$('[data-t]', el).forEach(b => b.addEventListener('click', () => { used.push(b); b.disabled = true; put(typed + tiles[b.dataset.t]); }));
  $('[data-undo]', el)?.addEventListener('click', () => { if (used.length) { used.pop().disabled = false; put(typed.slice(0, -1)); } });
  $('[data-done]', el)?.addEventListener('click', () => typed && finish(typed === q.a));
  question.key = e => { if (!isSum || over || e.target.closest('button') && e.key === 'Enter' && e.target.dataset.k !== undefined) return; if (/^[\d.]$/.test(e.key) && (e.key !== '.' || q.dec)) key(e.key); else if (e.key === '-' && q.neg) key('−'); else if (e.key === 'Enter') key('ok'); else if (e.key === 'Backspace') key('del'); };
}
addEventListener('keydown', e => { if ($('.ask')) question.key?.(e); });

/* ---------- finding a starting level ---------- */
function place(subject) {
  const p = E.placement(subject, kid.grade), seen = new Set();
  show(`${topbar(`${NAMES[subject]} level test`)}<div class="ask"><div class="frog">${me('happy')}</div><h2>Where do you start?</h2><p>About 10 questions. Some will be too easy and some too hard. That's how it finds your level.</p><button class="go" id="start">Start</button></div>`, { play: true });
  on('#back', home); if (kid.aloud) say("Level test. Some questions will be too easy, and some too hard. That's how it finds your level.");
  const next = () => {
    if (p.done) {
      E.applyPlacement(kid, subject, p.level, today()); save(); SFX.win(); const id = E.current(kid, subject);
      $('.ask').innerHTML = `<div class="frog">${me('gulp')}</div><h2>Level found</h2><p>${id ? `You start at <b>${ALL[id].name}</b>.` : 'You know everything in here. Runs will keep it sharp.'}</p><button class="go">Start the run</button>`;
      $('.ask button').onclick = () => start(subject); return;
    }
    let q; for (let i = 0; i < 20 && (!q || seen.has(q.key)); i++) q = ALL[p.skill].ask(Math.random, { voice: false });
    seen.add(q.key); question($('.ask'), q, ok => { p.answer(ok); next(); }, { teach: false });
  };
  on('#start', next);
}

/* ---------- the board ---------- */
// run: { mode: 'train' | 'arcade', subject, level, score, lives }. Training lives refill on each board; arcade lives don't.
const NEW_AT = { 1: 'snapper', 2: 'drifter', 3: 'stalker', 4: 'sludge' };
const foesFor = run => {
  if (kid.calm) return [];
  if (run.mode === 'train') { const g = kid.grade; return g < 1 ? ['snapper'] : g < 3 ? ['snapper', run.level > 1 ? 'drifter' : 'snapper'] : ['snapper', ...shuffle(['drifter', 'stalker', 'sludge']).slice(0, run.level > 2 ? 2 : 1)]; }
  const all = Object.values(NEW_AT).slice(0, run.level), now = NEW_AT[run.level];
  return [now || all.pop(), ...shuffle(all.filter(f => f !== now))].filter(Boolean).slice(0, run.level < 3 ? 2 : run.level < 6 ? 3 : 4);
};
const arcadeSkill = run => {
  const s = run.subject === 'mix' ? shuffle(['math', 'reading'])[0] : run.subject, cur = E.current(kid, s);
  // whatever this player has passed, plus what they're working on; before a level test, go by grade
  const pool = SUBJECTS[s].filter(x => kid.placed[s] ? E.skillState(kid, x.id).st === 'passed' || x.id === cur : x.grade <= kid.grade).slice(-9).filter(x => x.id !== run.last);
  return run.last = (pool.length ? shuffle(pool)[0] : SUBJECTS[s][0]).id;
};
function pond(run) {
  const arcade = run.mode === 'arcade', id = arcade ? arcadeSkill(run) : E.current(kid, run.subject) || shuffle(SUBJECTS[run.subject])[0].id;
  const { rule, pads, spare } = E.makePond(id), N = pads.length, kinds = foesFor(run);
  const tick = Math.max(480, arcade ? 1050 - run.level * 55 : [1500, 1300, 1100, 950, 850, 800, 780][kid.grade] - run.level * 20);
  if (!arcade) run.lives = 3;
  let frogAt = 0, combo = 0, over = false, paused = true, safeUntil = 0, path = [], hopper = null, beat = 0, refills = 4, left = pads.filter(p => p.ok).length;
  const foes = [], size = t => t.length > 8 ? 'l' : t.length > 5 ? 'm' : t.length < 3 ? 's' : '', mult = () => Math.min(5, 1 + Math.floor(combo / 3));
  const label = p => p.dots ? `${p.dots} bugs` : p.t, inside = p => p.dots ? dots(p.dots) : p.pic ? `<b class="pic">${esc(p.pic)}</b><small>${esc(p.t)}</small>` : `<b class="${size(p.t)}">${esc(p.t)}</b>`;
  show(`<div class="hud"><button class="flat" id="back">Quit</button><b id="score"></b><b class="x" id="mult"></b><b>L${run.level}</b><div class="lives" id="lives" role="img"></div></div>
    <div class="rule"><h2>${esc(rule)}</h2>${canSpeak() ? ear : ''}</div>
    <div class="pond" id="pond">${pads.map((p, i) => `<button class="pad" data-i="${i}" aria-label="${esc(label(p))}">${inside(p)}</button>`).join('')}<div id="foes"></div><div class="mover" id="frog">${me('happy')}</div></div><dialog id="box"></dialog>`,
    { play: true, off: () => { over = true; clearInterval(timer); clearTimeout(hopper); removeEventListener('resize', draw); removeEventListener('keydown', keys); } });
  const board = $('#pond'), F = $('#frog'), box = $('#box'), cell = i => $(`[data-i="${i}"]`);
  const cols = () => +getComputedStyle(board).getPropertyValue('--c') || 4, rows = () => N / cols(), at = (r, c) => r * cols() + c;
  const put = (el, r, c) => { el.style.width = `${100 / cols()}%`; el.style.height = `${100 / rows()}%`; el.style.transform = `translate(${c * 100}%, ${r * 100}%)`; };
  const draw = () => { put(F, Math.floor(frogAt / cols()), frogAt % cols()); foes.forEach(f => put(f.el, f.r, f.c)); };
  const hud = () => { $('#score').textContent = run.score; $('#mult').textContent = mult() > 1 ? `x${mult()}` : ''; $('#lives').innerHTML = frog(kid.skin).repeat(Math.max(0, run.lives)); $('#lives').setAttribute('aria-label', `${run.lives} lives`); };
  const mood = (m, ms = 260) => { F.innerHTML = me(m); setTimeout(() => { if (!over) F.innerHTML = me('happy'); }, ms); };
  const points = n => { const was = run.score; run.score += n; if (arcade && Math.floor(run.score / 1000) > Math.floor(was / 1000) && run.lives < 5) { run.lives++; SFX.life(); }
    const el = document.createElement('span'); el.className = 'plus'; el.textContent = `+${n}`; el.style.left = `${(frogAt % cols() + .3) / cols() * 100}%`; el.style.top = `${(Math.floor(frogAt / cols()) + .3) / rows() * 100}%`; board.append(el); setTimeout(() => el.remove(), 700); };
  const pop = (html, then) => { paused = true; path = []; box.innerHTML = html; box.oncancel = e => e.preventDefault(); $('button', box).onclick = () => { box.close(); paused = false; safeUntil = Date.now() + 1500; then?.(); }; box.showModal(); };
  const lose = (title, why) => {
    run.lives--; combo = 0; hud(); SFX.no(); mood('ouch', 900); board.classList.remove('shake'); void board.offsetWidth; board.classList.add('shake'); $('#say').textContent = why; if (kid.aloud) say(why);
    pop(`${me('ouch')}<h2>${title}</h2><p>${esc(why)}</p><button class="go">${run.lives ? 'Continue' : arcade ? 'Game over' : 'Bonus round'}</button>`, () => run.lives ? null : arcade ? gameOver(run) : check(run));
  };
  const clear = () => {
    over = true; clearInterval(timer); const bonus = 50 + run.lives * 10 * run.level; run.score += bonus; kid.flies += 5; save(); SFX.win();
    pop(`${me('gulp')}<h2>Board clear</h2><p>+${bonus} bonus. Score ${run.score}.</p><button class="go">${arcade ? `Level ${run.level + 1}` : 'Bonus round'}</button>`, () => { if (!arcade) return check(run); run.level++; pond(run); });
  };
  const shielded = () => cell(frogAt).classList.contains('safe');
  const hit = () => {
    if (over || paused || Date.now() < safeUntil || shielded()) return;
    const f = foes.find(f => at(f.r, f.c) === frogAt && f.wait <= 0 && f.c >= 0 && f.c < cols()); if (!f) return;
    f.wait = 3; f.r = f.c = -3; draw(); lose('Caught!', `${FOES[f.kind][0]} got you. ${FOES[f.kind][1]}`);
  };
  const gulp = () => {
    const p = pads[frogAt]; if (over || paused || p.gone) return;
    p.gone = true; const el = cell(frogAt); el.classList.add('gone'); el.setAttribute('aria-label', 'Empty');
    if (!p.ok) return lose('Wrong', p.why);
    combo++; left--; points(5 * run.level * mult()); hud(); mood('gulp'); SFX.yes(mult()); if (!left) clear();
  };
  const hopTo = i => { frogAt = i; F.classList.remove('up'); void F.offsetWidth; F.classList.add('up'); SFX.hop(); draw(); hit(); };
  const walk = () => { clearTimeout(hopper); if (over || paused) return; if (!path.length) return gulp(); hopTo(path.shift()); hopper = setTimeout(walk, 130); };
  on('.pad', b => {
    if (over || paused) return; const C = cols(), to = +b.dataset.i; let r = Math.floor(frogAt / C), c = frogAt % C; path = [];
    while (c !== to % C) { c += Math.sign(to % C - c); path.push(at(r, c)); } while (r !== Math.floor(to / C)) { r += Math.sign(Math.floor(to / C) - r); path.push(at(r, c)); }
    walk();
  });
  const keys = e => {
    if (over || paused) return; const C = cols(), r = Math.floor(frogAt / C), c = frogAt % C, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const go = { ArrowLeft: [0, -1], a: [0, -1], ArrowRight: [0, 1], d: [0, 1], ArrowUp: [-1, 0], w: [-1, 0], ArrowDown: [1, 0], s: [1, 0] }[k];
    if (go) { e.preventDefault(); path = []; clearTimeout(hopper); const R = r + go[0], K = c + go[1]; if (R >= 0 && K >= 0 && R < rows() && K < C) hopTo(at(R, K)); }
    else if (k === ' ' && !e.target.closest('#back, [data-say]')) { e.preventDefault(); gulp(); }
  };
  const moveSafe = () => { $$('.pad.safe').forEach(p => p.classList.remove('safe')); shuffle(pads.map((_, i) => i)).slice(0, 2).forEach(i => cell(i).classList.add('safe')); };
  // Enemies peek in at the edge for one beat before they cross, so there is always time to move.
  const enter = f => { const C = cols(), R = rows(), side = Math.floor(Math.random() * 4), r = Math.floor(Math.random() * R), c = Math.floor(Math.random() * C); [f.r, f.c, f.dr, f.dc] = [[r, -.6, 0, 1], [r, C - .4, 0, -1], [-.6, c, 1, 0], [R - .4, c, -1, 0]][side]; f.steps = 0; f.el.style.transition = 'none'; draw(); void f.el.offsetWidth; f.el.style.transition = ''; };
  const steer = f => {
    if (!f.steps++) return; // the first step is always straight in
    if (f.kind === 'drifter' && Math.random() < .45) [f.dr, f.dc] = shuffle([[0, 1], [0, -1], [1, 0], [-1, 0]])[0];
    if (f.kind === 'stalker' && f.steps < 12) { const dr = Math.floor(frogAt / cols()) - f.r, dc = frogAt % cols() - f.c; if (dr || dc) [f.dr, f.dc] = Math.abs(dr) > Math.abs(dc) ? [Math.sign(dr), 0] : [0, Math.sign(dc)]; }
  };
  const swim = () => {
    if (over || paused || document.hidden) return; F.classList.toggle('safe', Date.now() < safeUntil); SFX.beat(beat++); if (beat % 14 === 0) moveSafe();
    for (const f of foes) {
      if (f.wait > 0) { if (--f.wait === 0) enter(f); continue; }
      steer(f); f.r = f.dr > 0 ? Math.floor(f.r + 1) : f.dr < 0 ? Math.ceil(f.r - 1) : f.r; f.c = f.dc > 0 ? Math.floor(f.c + 1) : f.dc < 0 ? Math.ceil(f.c - 1) : f.c;
      if (f.r < 0 || f.c < 0 || f.r >= rows() || f.c >= cols()) { f.wait = 2 + Math.floor(Math.random() * 3); continue; }
      const i = at(f.r, f.c);
      if (f.kind === 'sludge' && pads[i].gone && i !== frogAt && refills > 0 && spare.length) { refills--; const p = pads[i] = spare.pop(), el = cell(i); if (p.ok) left++; el.classList.remove('gone'); el.innerHTML = inside(p); el.setAttribute('aria-label', label(p)); }
    }
    draw(); hit();
  };
  kinds.forEach((kind, i) => { const el = document.createElement('div'); el.className = 'mover'; el.innerHTML = foe(kind); put(el, -3, -3); $('#foes').append(el); foes.push({ kind, el, r: -3, c: -3, wait: 2 + i * 3 }); });
  const timer = setInterval(swim, tick);
  addEventListener('resize', draw); addEventListener('keydown', keys); on('#back', () => arcade && run.score > 0 ? gameOver(run) : home()); on('[data-say]', () => say(rule));
  frogAt = pads.findIndex(p => !p.ok); moveSafe(); hud(); draw(); // starts on a wrong square, so nothing is given away for free
  const fresh = kinds.length && (arcade ? NEW_AT[run.level] : run.level === 1 && kinds[kinds.length - 1]);
  pop(`<h2>Level ${run.level}</h2><p>${esc(rule)}</p>${fresh ? `<div class="new">${foe(fresh)}<div><b>${FOES[fresh][0]}</b><br>${FOES[fresh][1]}</div></div>` : ''}${run.level === 1 ? `<p style="font-size:21px">Tap a square to go there and gulp. On a keyboard: arrows or WASD, space to gulp.${kinds.length ? ' Blue squares are safe.' : ''}</p>` : ''}<button class="go">Go</button>`);
  if (kid.aloud) say(rule);
}

/* ---------- arcade ---------- */
const start = subject => pond({ mode: 'train', subject, level: 1, score: 0 });
const table = (game, run) => { const list = db.scores.filter(s => s.game === game); return list.length ? `<table class="scores"><tr><th>#</th><th>Name</th><th>${game === 'market' ? 'Night' : game === 'blackwater' ? 'Clues' : 'Level'}</th><th>Score</th></tr>${list.map((s, i) => `<tr class="${s === run ? 'mine' : ''}"><td>${i + 1}</td><td>${esc(s.name)}</td><td>${s.level}</td><td>${s.score}</td></tr>`).join('')}</table>` : '<p>No scores yet. Be the first.</p>'; };
function arcadeMenu() {
  show(`${topbar('Gulp')}<h2>Endless boards. Three lives. How far can you get?</h2><p>Every level is faster, with new enemies. An extra life every 1,000 points. It doesn't change your training level.</p>
    <div class="menu">${[['math', 'Math', 'Numbers only'], ['reading', 'Words', 'Words only'], ['mix', 'Mixed', 'Anything goes']].map(([k, a, b]) => `<button data-a="${k}"><b>${a}</b><span>${b}</span></button>`).join('')}</div><section class="sheet"><h2>High scores</h2>${table('gulp')}</section>`);
  on('#back', home); on('[data-a]', b => pond({ mode: 'arcade', subject: b.dataset.a, level: 1, score: 0, lives: 3 }));
}
const gameOver = run => finish('gulp', run.score, run.level, () => pond({ mode: 'arcade', subject: run.subject, level: 1, score: 0, lives: 3 }));
// Every game ends here: high scores, a few flies, and anything worth knowing about how it ended.
function finish(game, score, level, again, notes = []) {
  const mine = { name: kid.name, score, level, game }, flies = Math.min(25, Math.floor(score / 40));
  db.scores = [...db.scores, mine].sort((a, b) => b.score - a.score).filter((s, i, all) => all.slice(0, i).filter(x => x.game === s.game).length < 10); kid.flies += flies; save();
  const top = db.scores.find(s => s.game === game) === mine && score > 0; if (top) SFX.win();
  show(`${topbar(GAMES[game][0])}<div class="ask"><div class="frog">${me(top ? 'gulp' : 'ouch')}</div><h2>${top ? 'New high score' : game === 'market' || game === 'blackwater' ? 'The end' : 'Game over'}</h2><p>Score ${score}. ${flies} flies earned.</p>${notes.length ? `<div class="how">${notes.map(t => `<p>${esc(t)}</p>`).join('')}</div>` : ''}<section class="sheet" style="width:100%">${table(game, mine)}</section><div class="row"><button class="go" id="again">Play again</button><button id="home">All games</button></div></div>`);
  on('#back', home); on('#home', home); on('#again', again);
}
const games = makeGames({ $: s => $(s, view), $$: s => $$(s, view), on, show, esc, topbar, home, finish, SFX, kid: () => kid, miss: (id, q) => { E.noteMiss(kid, id, q); save(); }, aloud: t => { if (kid.aloud) say(t); } });

/* ---------- the recall check ---------- */
function check(run) {
  const { subject } = run; let combo = 0;
  const list = E.makeRound(kid, subject, today(), { voice: canSpeak() }).map(q => ({ q })), first = [], n = list.length;
  show(`${topbar('Bonus round', '<b id="score"></b>')}<div class="flies">${'<i></i>'.repeat(n)}</div><div class="ask"></div>`, { play: true }); on('#back', home);
  const next = () => {
    const it = list.shift(); if (!it) return results(run, first);
    $('#score').textContent = run.score; if (!it.again) $$('.flies i')[first.length].classList.add('now');
    question($('.ask'), it.q, ok => {
      if (!it.again) { const i = $$('.flies i')[first.length]; i.className = ok ? 'y' : 'n'; first.push({ q: it.q, ok }); combo = ok ? combo + 1 : 0; if (ok) run.score += 10 * Math.min(5, combo); }
      // a miss comes round again soon, for practice; only the first try counts
      if (!ok) list.splice(Math.min(2, list.length), 0, { q: it.q.type === 'pick' ? { ...it.q, opts: shuffle(it.q.opts) } : it.q, again: true });
      next();
    });
  };
  next();
}
const NEWS = { passed: n => `${n}: cleared. It comes back tomorrow to see if it stuck.`, locked: n => `${n}: locked in. You still had it after a week.`, kept: n => `${n}: still got it.`, soon: n => `${n}: getting rusty. Rematch tomorrow.`, back: n => `${n}: back in training.` };
function results(run, answers) {
  const { subject } = run, right = answers.filter(a => a.ok).length, events = E.finishRound(kid, answers, today()); kid.flies += right + events.filter(e => ['passed', 'locked'].includes(e.type)).length * 15; save();
  const id = E.current(kid, subject), win = id ? E.skillState(kid, id).win : [], up = events.some(e => ['passed', 'locked'].includes(e.type)); if (up) SFX.win();
  const mins = E.day(kid, today()).sec / 60;
  show(`${topbar('Results', `<b>${run.score}</b>`)}<div class="ask"><div class="frog">${me(right > 6 ? 'gulp' : 'happy')}</div><h2>${right} of ${answers.length} right</h2>
    ${events.map(e => `<p><b>${NEWS[e.type](esc(ALL[e.id].name))}</b></p>`).join('')}
    ${id && !up ? `<p>${esc(ALL[id].name)}: ${win.reduce((a, b) => a + b, 0)} right in your last ${win.length}. 9 of 10 moves you up.</p>` : id ? `<p>Next up: ${esc(ALL[id].name)}</p>` : ''}
    ${mins >= kid.goal ? '<p>Training done for today.</p>' : ''}
    <div class="row" style="justify-content:center">${mins >= kid.goal ? '<button class="go" id="home">Done</button><button id="more">One more level</button>' : '<button class="go" id="more">Next level</button><button id="home">Home</button>'}</div></div>`);
  on('#back', home); on('#home', home); on('#more', () => { run.level++; pond(run); });
}

/* ---------- stories ---------- */
function stories() {
  const mine = [0, 0, 1, 1, 2, 2, 2][kid.grade], bands = ['Short', 'Medium', 'Long'];
  show(`${topbar('Read')}${[mine, ...[0, 1, 2].filter(b => b !== mine)].map(b => `<h2>${bands[b]}</h2><div class="menu">${STORIES.filter(s => s.band === b).map(s => `<button data-s="${s.id}"><b>${esc(s.title)}</b><span>${kid.stories[s.id] !== undefined ? `Best: ${kid.stories[s.id]} of ${s.qs.length}` : 'New'}</span></button>`).join('')}</div>`).join('')}`);
  on('#back', home); on('[data-s]', b => story(STORIES.find(s => s.id === b.dataset.s)));
}
function story(s) {
  const words = t => esc(t).split(' ').map(x => `<span>${x}</span>`).join(' ');
  const read = at => {
    show(`${topbar(esc(s.title), canSpeak() ? ear : '')}<article class="sheet tale"><div>${s.text.map(p => `<p>${words(p)}</p>`).join('')}</div></article>${canSpeak() ? '<p>Tap a word to hear it.</p>' : ''}<button class="go" id="next">${at ? 'Back to the question' : 'Questions'}</button>`, { play: true });
    on('#back', stories); on('[data-say]', () => say(s.text.join(' '))); on('.tale span', b => say(b.textContent)); on('#next', () => ask(at));
  };
  let right = 0; const qs = s.qs.map(([q, a, ...wrong]) => ({ type: 'pick', q, a, opts: shuffle([a, ...wrong]), why: `The answer is: ${a}` }));
  const ask = i => {
    if (i >= qs.length) {
      const was = kid.stories[s.id]; kid.stories[s.id] = Math.max(was || 0, right); if (was === undefined) kid.flies += right * 2; save(); SFX.win();
      show(`${topbar(esc(s.title))}<div class="ask"><div class="frog">${me('gulp')}</div><h2>${right} of ${qs.length} right</h2><p>${was === undefined ? `${right * 2} flies earned.` : 'No flies for a repeat.'}</p><button class="go" id="next">More stories</button></div>`); on('#back', stories); on('#next', stories); return;
    }
    show(`${topbar(`Question ${i + 1} of ${qs.length}`, '<button class="flat" id="look">Look back</button>')}<div class="ask"></div>`, { play: true });
    on('#back', stories); on('#look', () => read(i)); question($('.ask'), qs[i], ok => { if (ok) right++; ask(i + 1); });
  };
  read(0);
}

/* ---------- shop ---------- */
function shop(note = '') {
  const tile = (kind, key, [name, cost], art) => { const own = kid.owned.includes(key), worn = kid[kind] === key; return `<button data-kind="${kind}" data-key="${key}" aria-pressed="${worn}">${art}${name}<small>${worn ? 'Wearing' : own ? 'Yours' : `${cost} flies`}</small></button>`; };
  show(`${topbar('Skins', `<b>${kid.flies} flies</b>`)}<div class="ask" style="flex:none"><div class="frog">${me('happy')}</div>${typeof note === 'string' && note ? `<p role="status">${note}</p>` : ''}</div>
    <h2>Colors</h2><div class="shop">${Object.entries(SKINS).map(([k, v]) => tile('skin', k, v, frog(k))).join('')}</div><h2>Gear</h2><div class="shop">${Object.entries(HATS).map(([k, v]) => tile('hat', k, v, frog(kid.skin, k))).join('')}</div>`);
  on('#back', home);
  on('[data-key]', b => { const { kind, key } = b.dataset, cost = (kind === 'skin' ? SKINS : HATS)[key][1];
    if (!kid.owned.includes(key)) { if (kid.flies < cost) return shop(`${cost - kid.flies} more flies needed.`); kid.flies -= cost; kid.owned.push(key); SFX.win(); }
    kid[kind] = key; save(); shop(); });
}

/* ---------- grown-ups ---------- */
function gate() {
  const from = kid ? home : who, a = 12 + Math.floor(Math.random() * 7), b = 6 + Math.floor(Math.random() * 3);
  show(`${topbar('Grown-ups')}<form class="sheet" id="gate"><label class="f" for="ans">What is ${a} × ${b}?<input id="ans" inputmode="numeric" autocomplete="off"></label><p class="err" role="alert" hidden>Not quite. Try again.</p><button class="go">Open</button></form>`);
  on('#back', from); $('#ans').focus(); on('#gate', (f, e) => { e.preventDefault(); if (+$('#ans').value === a * b) parents(kid || db.kids[0], from); else $('.err').hidden = false; }, 'submit');
}
function parents(k, from, note = '') {
  const t = today(), s = k && E.summary(k, t);
  const row = sk => { const st = k.skills[sk.id], lock = E.isLocked(st), tag = lock ? ['locked', 'Locked in'] : st?.st === 'passed' ? ['passed', st.placed ? 'Placed out' : 'Learned'] : st?.st === 'learning' ? ['learning', 'Working on it'] : ['', 'Not yet'];
    return `<li><span>${sk.name} <small>${GRADES[sk.grade]}</small></span>${st?.n ? `<small>${Math.round(st.right / st.n * 100)}% of ${st.n}</small>` : ''}<b class="tag ${tag[0]}">${tag[1]}</b></li>`; };
  const miss = k ? Object.entries(k.miss).flatMap(([id, l]) => l.map(q => ({ id, q }))).slice(-12).reverse() : [];
  show(`${topbar('Grown-ups')}${note ? `<p role="status"><b>${note}</b></p>` : ''}${canSave ? '' : '<p role="alert"><b>This browser is not saving progress. Private windows often block it.</b></p>'}
  ${db.kids.length > 1 ? `<div class="row">${db.kids.map((x, i) => `<button data-pick="${i}" aria-pressed="${x === k}">${esc(x.name)}</button>`).join('')}</div>` : ''}
  ${k ? `<section class="sheet"><h2>${esc(k.name)}'s last 7 days</h2><div class="stats">
    <div><b>${s.minutes}</b><span>minutes, over ${s.days} ${s.days === 1 ? 'day' : 'days'}</span></div><div><b>${s.asked ? `${Math.round(s.right / s.asked * 100)}%` : '–'}</b><span>right on first try, of ${s.asked} check questions</span></div></div>
    <h3>So far</h3><div class="stats"><div><b>${s.learned}</b><span>skills learned in the app</span></div><div><b>${s.locked}</b><span>locked in: remembered after 1, 3 and 7 days</span></div><div><b>${s.placed}</b><span>skipped by the level finder, being rechecked</span></div></div>
    <p>Trust “locked in” most. “Learned” means 9 of the last 10 right, which can fade. These are this app's own checks, not a standardized test, so compare with school results before deciding anything.</p></section>
  <section class="sheet"><h2>Recent misses</h2>${miss.length ? `<ul class="list">${miss.map(({ id, q }) => `<li><span>${esc(q.dots ? `Count ${q.dots} bugs` : q.type === 'spell' ? `Spell “${q.a}”` : q.q)}</span><small>${esc(q.why)}</small></li>`).join('')}</ul>` : '<p>Nothing to work on yet.</p>'}</section>
  ${['math', 'reading'].map(x => `<section class="sheet"><h2>${NAMES[x]}</h2><ul class="list">${SUBJECTS[x].map(row).join('')}</ul><button data-re="${x}">Find ${NAMES[x].toLowerCase()} level again</button></section>`).join('')}
  <section class="sheet"><h2>Settings for ${esc(k.name)}</h2><label class="f" for="goal">Minutes a day<select id="goal">${[10, 15, 20, 30, 45].map(m => `<option ${m === k.goal ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <label class="c"><input type="checkbox" id="aloud" ${k.aloud ? 'checked' : ''}>Read questions aloud</label><label class="c"><input type="checkbox" id="calm" ${k.calm ? 'checked' : ''}>No enemies</label><button id="del">Remove ${esc(k.name)}</button></section>` : ''}
  <section class="sheet"><h2>How it works</h2><p>Each math or reading level is a board, then a bonus round of 10 check questions. Only first tries on the check count. The other games never move a player up or down, but facts missed in Skyfall come back in training. Learned skills come back after 1, 3, 7, 21 and 60 days, and a forgotten one goes back into practice.</p><p>The games use logic, coordinates, unit prices, percents, word parts and close reading. It still isn't a whole school curriculum: there is little geometry, no writing and no long books. Nothing replaces reading together.</p>${canSpeak() ? '' : '<p>This device has no English voice, or sound is off, so reading aloud and spelling are off.</p>'}</section>
  <section class="sheet"><h2>Backup</h2><p>Progress lives only in this browser. Copy a backup now and then, or to move to another device.</p>${db.kids.length ? '<button id="copy">Copy backup</button>' : ''}<label class="f" for="paste">Paste a backup here<textarea id="paste" rows="3"></textarea></label><p class="err" role="alert" hidden></p><button id="restore">Restore</button></section>`);
  const again = n => parents(k, from, n);
  on('#back', () => { save(); if (from === home && !db.kids.includes(kid)) who(); else from(); }); on('[data-pick]', b => parents(db.kids[b.dataset.pick], from));
  on('[data-re]', b => { delete k.placed[b.dataset.re]; save(); again(`${esc(k.name)} will get the ${b.dataset.re} level finder next time. Finishing it resets those skills.`); });
  on('#goal', x => { k.goal = +x.value; save(); }, 'change'); on('#aloud', x => { k.aloud = x.checked; save(); }, 'change'); on('#calm', x => { k.calm = x.checked; save(); }, 'change');
  on('#del', b => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to remove for good'; return; } db.kids = db.kids.filter(x => x !== k); if (kid === k) kid = null; save(); parents(db.kids[0], kid ? from : who); });
  on('#copy', async b => { const text = JSON.stringify(db); try { await navigator.clipboard.writeText(text); b.textContent = 'Copied. Paste it somewhere safe'; } catch { $('#paste').value = text; $('#paste').select(); b.textContent = 'Copy the text below'; } });
  on('#restore', () => { try { const d = JSON.parse($('#paste').value), kids = d.kids.map(E.cleanKid); if (!db.scores.length) db.scores = E.cleanScores(d.scores); for (const x of kids) { const i = db.kids.findIndex(y => y.id === x.id); if (i < 0) db.kids.push(x); else db.kids[i] = x; } kid = null; save(); parents(kids[0], who, `Restored ${kids.length} ${kids.length === 1 ? 'player' : 'players'}.`); } catch { const p = $$('.err').at(-1); p.textContent = "That text isn't a Frog Gulp backup. Copy the whole thing and try again."; p.hidden = false; } });
}

who();
try { if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch { /* not allowed here */ }
