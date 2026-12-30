// The learning rules, with no screen code. The recall check decides progress, never the pond game:
// spotting a right answer on a pad is easier than coming up with it.
import { SUBJECTS, ALL, shuffle, pick } from './skills.js';

export const PASS = { of: 10, right: 9 };       // 9 of the last 10 first tries
export const GAPS = [1, 3, 7, 21, 60];          // days until each check of a passed skill
export const LOCKED = 3;                        // passed the 1, 3 and 7 day checks: "locked in"
export const ROUND = 10;

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n, 12)); };

export const newKid = (name, grade) => ({ id: Math.random().toString(36).slice(2, 10), name, grade, skin: 'green', hat: 'none', owned: ['green', 'none'], flies: 0, goal: 20, calm: false, aloud: grade <= 1, placed: {}, skills: {}, miss: {}, days: {}, stories: {} });
export const skillState = (kid, id) => kid.skills[id] ||= { st: 'new', win: [], box: 0, due: '', n: 0, right: 0 };
export const day = (kid, today) => kid.days[today] ||= { sec: 0, n: 0, right: 0 };

const passed = (kid, id) => kid.skills[id]?.st === 'passed';
export const current = (kid, subject) => SUBJECTS[subject].find(s => !passed(kid, s.id))?.id || null;
export const dueSkills = (kid, subject, today) => SUBJECTS[subject].filter(s => passed(kid, s.id) && kid.skills[s.id].due <= today)
  .sort((a, b) => kid.skills[a.id].due.localeCompare(kid.skills[b.id].due)).map(s => s.id);
export const isLocked = s => s?.st === 'passed' && s.box >= LOCKED;

// Finds a starting level: two questions at a time, halving the list. One miss counts as "not yet".
export function placement(subject, grade) {
  const list = SUBJECTS[subject], start = list.findIndex(s => s.grade >= grade);
  let lo = 0, hi = list.length, at = start < 0 ? list.length - 1 : start, asked = 0;
  return {
    get done() { return lo >= hi; },
    get skill() { return list[at].id; },
    get level() { return lo; },
    answer(ok) {
      if (!ok) hi = at; else if (++asked < 2) return; else lo = at + 1;
      asked = 0; at = Math.floor((lo + hi) / 2);
    },
  };
}
export function applyPlacement(kid, subject, level, today) {
  SUBJECTS[subject].forEach((s, i) => {
    if (i < level) kid.skills[s.id] = { ...skillState(kid, s.id), st: 'passed', placed: true, box: 0, due: addDays(today, 1 + i % 5) };
    else kid.skills[s.id] = { ...skillState(kid, s.id), st: 'new', win: [], box: 0, due: '' };
  });
  kid.placed[subject] = today;
}

export function makeRound(kid, subject, today, { voice = false, rnd = Math.random } = {}) {
  const now = current(kid, subject), due = dueSkills(kid, subject, today).slice(0, 2), out = [];
  const addOne = (id, review, ready) => {
    let q = ready;
    for (let i = 0; i < 40 && (!q || out.some(o => o.key === q.key)); i++) q = ALL[id].ask(rnd, { voice });
    if (q.type === 'pick') q = { ...q, opts: shuffle(q.opts, rnd) };
    out.push({ ...q, skill: id, review });
  };
  for (const id of due) for (let i = 0; i < 3; i++) addOne(id, true);
  if (now) for (const q of shuffle(kid.miss[now] || [], rnd).filter(q => voice || q.type !== 'spell').slice(0, 3)) addOne(now, false, q);
  // everything passed: mix practice from the whole list, which doesn't change any skill
  while (out.length < ROUND) addOne(now || pick(SUBJECTS[subject], rnd).id, false);
  return shuffle(out, rnd);
}

// answers: [{ q, ok }], first tries only. Returns what changed, for the results screen.
export function finishRound(kid, answers, today) {
  const events = [], d = day(kid, today), reviews = new Map();
  for (const { q, ok } of answers) {
    const s = skillState(kid, q.skill);
    s.n++; d.n++; if (ok) { s.right++; d.right++; }
    const list = (kid.miss[q.skill] || []).filter(m => m.key !== q.key);
    if (!ok) { const { skill, review, ...plain } = q; list.push(plain); }
    kid.miss[q.skill] = list.slice(-10);
    if (q.review) reviews.set(q.skill, [...(reviews.get(q.skill) || []), ok]);
    else if (s.st !== 'passed') { s.st = 'learning'; s.win = [...s.win, ok ? 1 : 0].slice(-PASS.of); }
  }
  for (const [id, r] of reviews) {
    const s = skillState(kid, id);
    if (r.every(Boolean)) {
      const was = isLocked(s); s.box = Math.min(s.box + 1, GAPS.length - 1); s.due = addDays(today, GAPS[s.box]);
      events.push({ id, type: !was && isLocked(s) ? 'locked' : 'kept' });
    } else if (s.box === 0) { Object.assign(s, { st: 'learning', win: [], due: '' }); delete s.placed; events.push({ id, type: 'back' }); }
    else { s.box = 0; s.due = addDays(today, GAPS[0]); events.push({ id, type: 'soon' }); }
  }
  for (const id of new Set(answers.filter(a => !a.q.review).map(a => a.q.skill))) {
    const s = kid.skills[id];
    if (s.st === 'learning' && s.win.length === PASS.of && s.win.reduce((a, b) => a + b) >= PASS.right) {
      Object.assign(s, { st: 'passed', box: 0, due: addDays(today, GAPS[0]), on: today }); events.push({ id, type: 'passed' });
    }
  }
  return events;
}

// 24 squares for the board, 8 to 11 of them right, plus spares for refills;, repeats only when a skill has few different pads
export function makePond(id, rnd = Math.random) {
  const p = ALL[id].pond(rnd), want = 8 + Math.floor(rnd() * 4);
  const fill = (list, n) => { const out = []; while (out.length < n) out.push(...shuffle(list, rnd).slice(0, n - out.length)); return out; };
  return { rule: p.rule, pads: shuffle([...fill(p.good, want).map(x => ({ ...x, ok: true })), ...fill(p.bad, 24 - want).map(x => ({ ...x, ok: false }))], rnd), spare: shuffle([...fill(p.good, 3).map(x => ({ ...x, ok: true })), ...fill(p.bad, 5).map(x => ({ ...x, ok: false }))], rnd) };
}

export function summary(kid, today) {
  const from = addDays(today, -6), week = Object.entries(kid.days).filter(([k]) => k >= from && k <= today).map(([, v]) => v), sum = f => week.reduce((t, d) => t + d[f], 0);
  const sk = Object.values(kid.skills);
  return { days: week.filter(d => d.sec >= 60).length, minutes: Math.round(sum('sec') / 60), asked: sum('n'), right: sum('right'),
    learned: sk.filter(s => s.st === 'passed' && !s.placed).length, placed: sk.filter(s => s.st === 'passed' && s.placed).length, locked: sk.filter(isLocked).length };
}

/* ---------- backup ---------- */

// A backup is pasted text, so rebuild every kid field by field and drop anything unexpected.
const n = (v, max = 1e9) => Number.isFinite(+v) ? Math.min(Math.max(Math.round(+v), 0), max) : 0;
const isDay = k => /^\d{4}-\d\d-\d\d$/.test(k);
const text = (v, max = 200) => String(v ?? '').slice(0, max);
export const cleanScores = l => (Array.isArray(l) ? l : []).filter(s => s && s.name).map(s => ({ name: text(s.name, 20), score: n(s.score), level: n(s.level, 999), game: s.game && /^[a-z]{3,12}$/.test(s.game) ? s.game : 'gulp' })).sort((a, b) => b.score - a.score).filter((s, i, all) => all.slice(0, i).filter(x => x.game === s.game).length < 10);
// a fact missed in a game turns up again in training
export const noteMiss = (kid, id, q) => { const list = (kid.miss[id] || []).filter(m => m.key !== q.key); kid.miss[id] = [...list, q].slice(-10); };
export function cleanKid(k) {
  if (!k || typeof k !== 'object' || !text(k.name).trim()) throw new Error('That is not a Frog Gulp backup');
  const kid = newKid(text(k.name, 20), n(k.grade, 6));
  if (/^[a-z0-9]{4,12}$/.test(k.id)) kid.id = k.id;
  Object.assign(kid, { flies: n(k.flies), goal: n(k.goal, 60) || 20, calm: !!k.calm, aloud: !!k.aloud });
  if (Array.isArray(k.owned)) kid.owned = [...new Set(['green', 'none', ...k.owned.map(x => text(x, 12))])].slice(0, 40);
  for (const f of ['skin', 'hat']) if (kid.owned.includes(k[f])) kid[f] = k[f];
  for (const s of ['math', 'reading']) if (isDay(k.placed?.[s])) kid.placed[s] = k.placed[s];
  for (const [id, s] of Object.entries(k.skills || {})) if (ALL[id] && s) {
    kid.skills[id] = { st: ['learning', 'passed'].includes(s.st) ? s.st : 'new', win: Array.isArray(s.win) ? s.win.slice(-PASS.of).map(x => x ? 1 : 0) : [], box: n(s.box, GAPS.length - 1), due: isDay(s.due) ? s.due : '', n: n(s.n), right: n(s.right), ...(s.placed ? { placed: true } : {}), ...(isDay(s.on) ? { on: s.on } : {}) };
  }
  for (const [id, list] of Object.entries(k.miss || {})) if (ALL[id] && Array.isArray(list)) {
    kid.miss[id] = list.slice(-10).filter(q => q && ['num', 'pick', 'spell'].includes(q.type)).map(q => ({ type: q.type, q: text(q.q), a: text(q.a, 40), why: text(q.why), key: text(q.key), ...(q.say ? { say: text(q.say) } : {}), ...(q.dots ? { dots: n(q.dots, 10) } : {}), ...(q.dec ? { dec: true } : {}), ...(q.neg ? { neg: true } : {}), ...(q.type === 'pick' ? { opts: (Array.isArray(q.opts) ? q.opts : [q.a]).slice(0, 4).map(o => text(o, 40)) } : {}) }));
  }
  for (const [d, v] of Object.entries(k.days || {})) if (isDay(d) && v) kid.days[d] = { sec: n(v.sec), n: n(v.n), right: n(v.right) };
  for (const [id, v] of Object.entries(k.stories || {})) if (/^s\d+$/.test(id)) kid.stories[id] = n(v, 10);
  return kid;
}
