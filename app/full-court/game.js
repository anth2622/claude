// The rules: plans, points, streaks, milestones and rewards. No screen code, so it can all be tested.
// Everything is worked out by replaying the saved days, so totals can never drift from what was done.
import { byId } from './moves.js';

export const LEVELS = [
  { name: 'Rookie', x: 0.6, about: 'New to this, or under 12' },
  { name: 'Starter', x: 1, about: 'Active most weeks' },
  { name: 'All-star', x: 1.4, about: 'Already train hard' },
];
export const POINTS = { exercise: 20, basketball: 40, workout: 50, extra: 10, best: 25, gate: 200 };
export const STREAK_BONUS = { 3: 100, 7: 300, 14: 700, 21: 1000, 30: 2000, 60: 4000, 100: 8000 };
export const WEEK_BONUS = { 3: 75, 5: 150, 7: 300 };
export const MAX_TIMEOUTS = 2;
const EXTRAS_A_DAY = 3;

// Milestones. `at` is how many workouts open the challenge. `need` is by level: Rookie, Starter, All-star.
export const STAGES = [
  { name: 'Driveway', at: 3,
    hoop: { move: 'form', need: [3, 5, 7], of: 10, ask: 'Make {n} of 10 shots from one big step away.' },
    solo: { move: 'pound', need: [20, 30, 45], secs: 30, ask: 'Do {n} pound dribbles in 30 seconds with your weaker hand.' } },
  { name: 'Blacktop', at: 7,
    hoop: { move: 'layup', need: [4, 8, 12], secs: 120, ask: 'Make {n} layups in 2 minutes, switching sides each time.' },
    solo: { move: 'crossover', need: [20, 35, 50], secs: 45, ask: 'Do {n} crossovers in 45 seconds without losing the ball.' } },
  { name: 'Rec league', at: 12,
    hoop: { move: 'freethrow', need: [3, 5, 7], of: 10, ask: 'Make {n} of 10 free throws. Rookies can stand closer.' },
    solo: { move: 'figure8', need: [4, 8, 12], secs: 60, ask: 'Complete {n} full figure 8s in 60 seconds.' } },
  { name: 'Varsity', at: 18,
    hoop: { move: 'mikan', need: [6, 12, 20], secs: 60, ask: 'Make {n} Mikan layups in 60 seconds.' },
    solo: { move: 'wallpass', need: [25, 40, 55], secs: 60, ask: 'Make and catch {n} wall passes in 60 seconds.' } },
  { name: 'Arena', at: 24,
    hoop: { move: 'spots', need: [3, 5, 7], of: 10, ask: 'Make {n} of 10 from five spots, two shots at each.' },
    solo: { move: 'between', need: [12, 25, 40], secs: 45, ask: 'Go between the legs {n} times in 45 seconds.' } },
  { name: 'Finals', at: 30,
    hoop: { move: 'freethrow', need: [8, 12, 16], of: 20, ask: 'Make {n} of 20 free throws. This one is for the title.' },
    solo: { move: 'slides', need: [30, 45, 60], secs: 60, ask: 'Do {n} defensive slides in 60 seconds, staying low.' } },
];

const FOCUS = [
  { name: 'Legs', moves: [['squat', 'lunge', 'calf'], ['squat', 'bridge', 'wallsit']] },
  { name: 'Upper body and core', moves: [['pushup', 'plank', 'superman'], ['pushup', 'sideplank', 'superman']] },
  { name: 'Speed and jumps', moves: [['jacks', 'highknees', 'squatjump'], ['jacks', 'climber', 'squatjump']] },
  { name: 'Recovery', moves: [['catcow', 'hipflexor', 'hamstring']] },
];
const DRILLS = {
  hoop: ['form', 'pound', 'layup', 'wraps', 'freethrow', 'crossover', 'mikan', 'form', 'spots', 'slides', 'layup', 'figure8', 'freethrow', 'between', 'slides', 'wallpass'],
  solo: ['pound', 'form', 'slides', 'wraps', 'crossover', 'wallpass', 'figure8', 'form', 'between', 'pound', 'slides', 'wraps'],
};

// ---- dates: plain local YYYY-MM-DD strings ----
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const num = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export const daysBetween = (a, b) => num(b) - num(a);
export const addDays = (key, n) => new Date((num(key) + n) * 864e5).toISOString().slice(0, 10);
export const weekStart = key => addDays(key, -((num(key) + 3) % 7)); // Monday

// ---- plans ----
export function target(id, level, stage = 0) {
  const m = byId[id];
  const raw = m.base * LEVELS[level].x * (1 + 0.08 * stage);
  const step = m.unit === 'secs' ? 5 : m.base >= 20 ? 5 : m.score ? 2 : 1;
  return Math.max(step, Math.round(raw / step) * step);
}
/** Plan number `n`, counting days from the start. The basketball drill is always last. */
export function planFor(n, { level = 1, hoop = true, stage = 0 } = {}) {
  const focus = FOCUS[n % 4], set = focus.moves[Math.floor(n / 4) % focus.moves.length];
  const drills = DRILLS[hoop ? 'hoop' : 'solo'];
  return { focus: focus.name, items: [...set, drills[n % drills.length]].map(id => ({ id, sets: byId[id].sets, target: target(id, level, stage) })) };
}
/** The day plan 0 falls on. Saves from before plans changed daily have no `start`, so carry on from their last day. */
export function startOf(state, today = dayKey()) {
  if (state.start) return state.start;
  const keys = Object.keys(state.days).sort(), last = keys.pop();
  if (!last) return today;
  return addDays(last, -keys.filter(k => isDone(state.days[k])).length);
}
/** The workout for a day. It changes every day, finished or not, and is fixed once that day has begun. */
export function planOn(state, day, today = dayKey()) {
  return state.days[day]?.plan || planFor(Math.max(0, daysBetween(startOf(state, today), day)), { ...state, stage: state.gates.length });
}
export const gateFor = (i, s) => {
  const g = STAGES[i][s.hoop ? 'hoop' : 'solo'], need = g.need[s.level];
  return { ...g, need, ask: g.ask.replace('{n}', need) };
};

export const fresh = () => ({ v: 1, level: 1, hoop: true, ball: 'classic', setup: false, prizes: {}, days: {}, gates: [], tries: {} });
export const isDone = day => !!day?.plan && day.plan.items.every(it => day.done[it.id]);
/** A drill's makes, only when it was scored. Rates are compared, since targets change. */
const rate = d => d && d.of && Number.isFinite(d.score) ? d.score / d.of : null;

export const levelAt = points => {
  let n = 1; const need = k => 100 * k * (k + 1) / 2; // 100, 300, 600, 1000...
  while (points >= need(n)) n++;
  return { n, from: n === 1 ? 0 : need(n - 1), to: need(n) };
};

export function replay(state, today = dayKey()) {
  const r = { points: 0, streak: 0, best: 0, timeouts: 1, workouts: 0, makes: 0, drills: 0, camera: 0, bests: {}, records: 0, fullWeek: false, used: [], byDay: {} };
  let last = null;
  const weeks = {};
  for (const key of Object.keys(state.days).sort()) {
    const day = state.days[key], rows = [];
    const add = (label, pts) => { rows.push({ label, pts }); r.points += pts; };
    let base = 0;
    for (const it of day.plan?.items || []) {
      if (!day.done[it.id]) continue;
      const pts = byId[it.id]?.kind === 'Basketball' ? POINTS.basketball : POINTS.exercise;
      base += pts; add(byId[it.id]?.name || it.id, pts);
    }
    for (const id of Object.keys(day.extra || {}).slice(0, EXTRAS_A_DAY)) add(`Extra: ${byId[id]?.name || id}`, POINTS.extra);
    for (const [id, d] of [...Object.entries(day.done), ...Object.entries(day.extra || {})]) {
      if (byId[id]?.kind === 'Basketball') r.drills++;
      if (d.cam) r.camera++;
      const now = rate(d);
      if (now === null) continue;
      r.makes += d.score;
      if (id in r.bests && now > r.bests[id]) { r.records++; add(`New best: ${byId[id].name}`, POINTS.best); }
      r.bests[id] = Math.max(now, r.bests[id] ?? 0);
    }
    if (isDone(day)) {
      const missed = last ? daysBetween(last, key) - 1 : 0;
      if (last && missed <= r.timeouts) {
        for (let i = 1; i <= missed; i++) r.used.push(addDays(last, i));
        r.timeouts -= missed; r.streak++;
      } else r.streak = 1; // a longer gap starts over, and leaves the timeouts alone
      last = key; r.workouts++; r.best = Math.max(r.best, r.streak);
      add('Workout finished', POINTS.workout);
      const pct = Math.min(50, 5 * (r.streak - 1));
      if (pct) add(`Streak boost, ${pct}%`, Math.round(base * pct / 100));
      if (STREAK_BONUS[r.streak]) add(`${r.streak}-day streak`, STREAK_BONUS[r.streak]);
      if (r.streak % 7 === 0 && r.timeouts < MAX_TIMEOUTS) { r.timeouts++; rows.push({ label: 'Earned a timeout', pts: 0 }); }
      const w = weekStart(key), n = weeks[w] = (weeks[w] || 0) + 1;
      if (WEEK_BONUS[n]) add(`${n} days this week`, WEEK_BONUS[n]);
      if (n === 7) r.fullWeek = true;
    }
    r.byDay[key] = { rows, points: rows.reduce((t, x) => t + x.pts, 0) };
  }
  r.points += state.gates.reduce((t, _, i) => t + POINTS.gate * (i + 1), 0);

  // Is the streak still alive today?
  r.doneToday = last === today;
  r.pending = 0; // timeouts today's workout would use up
  if (last && !r.doneToday) {
    const missed = Math.max(0, daysBetween(last, today) - 1);
    if (missed > r.timeouts) r.streak = 0; else r.pending = missed;
  }
  r.week = weeks[weekStart(today)] || 0;
  r.stage = state.gates.length;
  r.gateOpen = r.stage < STAGES.length && r.workouts >= STAGES[r.stage].at;
  r.spot = r.stage < STAGES.length ? Math.min(r.workouts, STAGES[r.stage].at) : STAGES.at(-1).at;
  r.level = levelAt(r.points);
  return r;
}

/** Finish one item. Returns a new state. The first item of the day fixes that day's plan. */
export function finish(state, id, result = {}, today = dayKey()) {
  const s = structuredClone(state);
  s.start = startOf(state, today);
  const day = s.days[today] ||= { plan: planOn(s, today, today), done: {}, extra: {} };
  if (day.plan.items.some(it => it.id === id) && !day.done[id]) day.done[id] = result;
  else if (!day.done[id]) day.extra[id] = result;
  return s;
}
export function undo(state, id, today = dayKey()) {
  const s = structuredClone(state), day = s.days[today];
  if (!day) return s;
  delete day.done[id]; delete day.extra[id];
  if (!Object.keys(day.done).length && !Object.keys(day.extra).length) delete s.days[today];
  return s;
}
/** Try the open milestone challenge. The way forward stays shut until it's passed. */
export function tryGate(state, score, today = dayKey()) {
  const r = replay(state, today);
  if (!r.gateOpen) return { state, passed: false };
  const s = structuredClone(state), passed = score >= gateFor(r.stage, s).need;
  (s.tries[r.stage] ||= []).push(score);
  if (passed) s.gates.push(today);
  return { state: s, passed };
}

export const BALLS = [
  { id: 'classic', name: 'Classic', how: 'Yours from the start', ok: () => true, fill: '#f07d1a', line: '#5b2408' },
  { id: 'tricolor', name: 'Tricolor', how: '3-day streak', ok: r => r.best >= 3, fill: '#ffffff', line: '#1c3faa', panel: '#d92b2b' },
  { id: 'blacktop', name: 'Blacktop', how: 'Pass the Blacktop challenge', ok: r => r.stage >= 2, fill: '#33363f', line: '#ffb02e' },
  { id: 'ice', name: 'Ice', how: '7-day streak', ok: r => r.best >= 7, fill: '#8fdcf5', line: '#11507a' },
  { id: 'varsity', name: 'Varsity', how: 'Pass the Varsity challenge', ok: r => r.stage >= 4, fill: '#a3162d', line: '#ffe9b8' },
  { id: 'court', name: 'Home court', how: 'Reach level 8', ok: r => r.level.n >= 8, fill: '#3563e9', line: '#ffffff', panel: '#f07d1a' },
  { id: 'gold', name: 'Gold', how: '30-day streak', ok: r => r.best >= 30, fill: '#f2c230', line: '#7a4a00' },
  { id: 'champion', name: 'Champion', how: 'Win the Finals challenge', ok: r => r.stage >= 6, fill: '#f2c230', line: '#1c2f86', panel: '#ffffff' },
];
export const BADGES = [
  { name: 'Tip-off', how: 'Finish your first workout', at: 1, of: r => r.workouts },
  { name: 'Hat trick', how: '3-day streak', at: 3, of: r => r.best },
  { name: 'Week strong', how: '7-day streak', at: 7, of: r => r.best },
  { name: 'Two-week run', how: '14-day streak', at: 14, of: r => r.best },
  { name: 'Iron month', how: '30-day streak', at: 30, of: r => r.best },
  { name: 'Full week', how: 'Work out all 7 days, Monday to Sunday', at: 1, of: r => +r.fullWeek },
  { name: 'Ball handler', how: 'Finish 15 basketball drills', at: 15, of: r => r.drills },
  { name: 'Bucket getter', how: 'Make 100 shots', at: 100, of: r => r.makes },
  { name: 'New best', how: 'Beat your own shooting score', at: 1, of: r => r.records },
  { name: 'Film room', how: 'Use the camera coach 5 times', at: 5, of: r => r.camera },
  { name: 'Halfway', how: 'Pass 3 milestone challenges', at: 3, of: r => r.stage },
  { name: 'Champion', how: 'Pass all 6 milestone challenges', at: 6, of: r => r.stage },
];

/** Check a pasted backup. Returns a clean state, or null. */
export function restore(text) {
  try {
    const s = JSON.parse(text);
    if (s?.v !== 1 || typeof s.days !== 'object' || !Array.isArray(s.gates) || !LEVELS[s.level]) return null;
    const out = { ...fresh(), level: s.level, hoop: !!s.hoop, setup: true, gates: s.gates.slice(0, STAGES.length).map(String) };
    if (/^\d{4}-\d\d-\d\d$/.test(s.start)) out.start = s.start;
    if (BALLS.some(b => b.id === s.ball)) out.ball = s.ball;
    for (const [k, v] of Object.entries(s.prizes || {})) if (STREAK_BONUS[k]) out.prizes[k] = String(v).slice(0, 80);
    for (const [k, v] of Object.entries(s.tries || {})) if (STAGES[k] && Array.isArray(v)) out.tries[k] = v.map(Number).filter(Number.isFinite);
    const clean = o => Object.fromEntries(Object.entries(o || {}).filter(([id]) => byId[id]).map(([id, d]) => {
      const c = {};
      if (Number.isFinite(d?.score) && Number.isFinite(d?.of) && d.of > 0) Object.assign(c, { score: d.score, of: d.of });
      if (d?.cam) c.cam = true;
      return [id, c];
    }));
    for (const [k, d] of Object.entries(s.days)) {
      if (!/^\d{4}-\d\d-\d\d$/.test(k) || !Array.isArray(d?.plan?.items) || !d.plan.items.length) return null;
      const items = d.plan.items.filter(it => byId[it.id]).map(it => ({ id: it.id, sets: +it.sets || 1, target: +it.target || 1 }));
      if (items.length !== d.plan.items.length) return null;
      out.days[k] = { plan: { focus: String(d.plan.focus).slice(0, 40), items }, done: clean(d.done), extra: clean(d.extra) };
    }
    return out;
  } catch { return null; }
}
