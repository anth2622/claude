import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DRILL_LIBRARY } from '../app/full-court/drills.js';
import { MOVES, byId, SPORTS, skillsFor } from '../app/full-court/moves.js';
import * as G from '../app/full-court/game.js';
import { createCoach, RULES } from '../app/full-court/coach.js';
import { POSES, poseAt, solve } from '../app/full-court/figure.js';

const D0 = '2026-03-02'; // a Monday, and the US clocks change that week
function workout(s, day, score) {
  for (const it of G.planOn(s, day, day).items) s = G.finish(s, it.id, byId[it.id].score && score !== undefined ? { score, of: 20 } : {}, day);
  return s;
}
const days = (...offsets) => offsets.reduce((s, n) => workout(s, G.addDays(D0, n)), G.fresh());

test('every move is complete', () => {
  assert.equal(new Set(MOVES.map(m => m.id)).size, MOVES.length);
  for (const m of MOVES) {
    assert.equal(m.videos.length, 2, m.id); assert.ok(m.videos.every(v => /^[\w-]{11}$/.test(v)));
    assert.ok(POSES[m.id], m.id); assert.equal(m.steps.length, 4); assert.equal(!!m.coach, !!RULES[m.id], m.id);
    if (m.coach) assert.ok(m.side, m.id);
  }
});
test('every plan ends with one basketball drill, and needs no hoop when there is none', () => {
  for (const hoop of [true, false]) for (let n = 0; n < 60; n++) {
    const { items } = G.planFor(n, { hoop });
    assert.deepEqual(items.map(i => byId[i.id].kind === 'Basketball'), [...items.slice(1).map(() => false), true]);
    if (!hoop) assert.ok(!byId[items.at(-1).id].hoop);
  }
  for (const s of G.STAGES) { assert.ok(!byId[s.solo.move].hoop); for (const g of [s.hoop, s.solo]) if (g.of) assert.ok(g.need[2] <= g.of); }
});
test('the drill library leaves the workouts and milestones alone', () => {
  const plans = []; for (const hoop of [true, false]) for (const level of [0, 1, 2]) for (let n = 0; n < 60; n++) plans.push(G.planFor(n, { hoop, level, stage: n % 7 }));
  assert.equal(createHash('sha256').update(JSON.stringify([plans, G.STAGES])).digest('hex'), '8a51793432f7af299abda9dc1d6d4ac43bd5fbd20b01e0539a5b2051401867a8'); // taken from the release before the library
  const extra = new Set(DRILL_LIBRARY.map(d => d.id));
  assert.ok(plans.every(p => p.items.every(i => !extra.has(i.id))));
});
test('every sport and skill filter finds drills', () => {
  assert.ok(MOVES.every(m => SPORTS.includes(m.sport) && m.skill));
  assert.equal(new Set(MOVES.flatMap(m => m.videos)).size, MOVES.length * 2);
  for (const s of SPORTS) for (const k of skillsFor(s)) assert.ok(MOVES.some(m => m.sport === s && m.skill === k), s + k);
  for (const k of ['Shooting', 'Passing', 'Dribbling']) assert.ok(MOVES.filter(m => m.sport === 'Basketball' && m.skill === k).length >= 3, k);
  assert.ok(MOVES.some(m => m.sport === 'Football' && m.skill === 'Passing')); assert.ok(!skillsFor('Football').includes('Dribbling'));
});
test('a football drill earns extra points and leaves the streak alone', () => {
  const r = G.replay(G.finish(G.fresh(), 'throw', {}, D0), D0);
  assert.equal(r.points, 10); assert.equal(r.streak, 0); assert.equal(r.drills, 0);
});
test('a day only counts when the basketball drill is done too', () => {
  let s = G.fresh(); const items = G.planFor(0, s).items;
  for (const it of items.slice(0, -1)) s = G.finish(s, it.id, {}, D0);
  assert.equal(G.replay(s, D0).streak, 0);
  s = G.finish(s, items.at(-1).id, {}, D0);
  const r = G.replay(s, D0);
  assert.equal(r.streak, 1); assert.equal(r.points, 3 * 20 + 40 + 50);
  assert.equal(G.replay(G.undo(s, items[0].id, D0), D0).streak, 0);
});
test('every day brings a new workout, finished or not', () => {
  const ids = (s, d) => G.planOn(s, d, d).items.map(i => i.id).join(), at = n => G.addDays(D0, n);
  let s = { ...G.fresh(), start: D0 };
  for (let n = 0; n < 40; n++) assert.notEqual(ids(s, at(n)), ids(s, at(n + 1)), n); // nothing done at all
  const first = G.planOn(s, D0, D0).items[0].id;
  s = G.finish(s, first, {}, D0); // one exercise, then the day is left unfinished
  assert.notEqual(ids(s, D0), ids(s, at(1)));
  assert.equal(ids(s, at(1)), G.planFor(1, s).items.map(i => i.id).join());
  assert.equal(G.restore(JSON.stringify(s)).start, D0);
  // Saves from the last release have no start: carry on from the last day, never repeat it.
  for (const old of [days(0), days(0, 1, 2), days(0, 4), days(0, 1, 5), s]) {
    const { start, ...was } = old, last = Object.keys(was.days).sort().at(-1), next = G.addDays(last, 1);
    const plan = G.planOn(was, next, next).items.map(i => i.id).join();
    assert.notEqual(plan, was.days[last].plan.items.map(i => i.id).join());
    const kept = { ...was, start: G.startOf(was, next) };
    assert.equal(ids(kept, next), plan); assert.notEqual(ids(kept, next), ids(kept, G.addDays(next, 1)));
  }
});
test('streaks boost points and pay bonuses once', () => {
  const r = G.replay(days(0, 1, 2), G.addDays(D0, 2));
  assert.equal(r.streak, 3);
  assert.equal(r.points, 3 * 150 + 5 + 10 + 100 + 75); // boosts 5% and 10% of 100, 3-day streak, 3 days this week
  const seven = G.replay(days(0, 1, 2, 3, 4, 5, 6), G.addDays(D0, 6));
  assert.equal(seven.streak, 7); assert.equal(seven.timeouts, 2); assert.ok(seven.fullWeek);
});
test('three separate days in a week earn the week bonus without a streak', () => {
  const s = days(0, 3, 6), r = G.replay(s, G.addDays(D0, 6));
  assert.equal(r.streak, 1); assert.equal(r.week, 3); assert.ok(r.byDay[G.addDays(D0, 6)].rows.some(x => x.label === '3 days this week'));
});
test('a timeout covers one missed day, then the streak ends', () => {
  const s = days(0, 1);
  assert.equal(G.replay(s, G.addDays(D0, 2)).pending, 0);
  const oneMissed = G.replay(s, G.addDays(D0, 3)); assert.equal(oneMissed.streak, 2); assert.equal(oneMissed.pending, 1);
  assert.equal(G.replay(s, G.addDays(D0, 4)).streak, 0);
  const back = G.replay(days(0, 1, 3), G.addDays(D0, 3)); assert.equal(back.streak, 3); assert.equal(back.timeouts, 0); assert.deepEqual(back.used, [G.addDays(D0, 2)]);
  assert.equal(G.replay(days(0, 1, 3, 5), G.addDays(D0, 5)).streak, 1);
});
test('milestones stay shut until the basketball challenge is passed', () => {
  let s = days(0, 1, 2, 3, 4, 5, 6, 7), t = G.addDays(D0, 7), r = G.replay(s, t);
  assert.ok(r.gateOpen); assert.equal(r.spot, 3);
  let res = G.tryGate(s, 4, t); assert.equal(res.passed, false); assert.equal(G.replay(res.state, t).stage, 0);
  res = G.tryGate(res.state, 5, t); assert.ok(res.passed); r = G.replay(res.state, t);
  assert.equal(r.stage, 1); assert.ok(r.gateOpen); assert.equal(r.spot, 7);
  assert.equal(G.tryGate(days(0), 99, D0).passed, false);
});
test('a whole season can be won', () => {
  let s = G.fresh();
  for (let i = 0; i < 30; i++) { const d = G.addDays(D0, i); s = workout(s, d, 10); if (G.replay(s, d).gateOpen) s = G.tryGate(s, 99, d).state; }
  const r = G.replay(s, G.addDays(D0, 29));
  assert.equal(r.stage, 6); assert.equal(r.streak, 30); assert.ok(G.BALLS.every(b => b.ok(r) || b.id === 'court')); assert.ok(r.level.n >= 8);
  assert.equal(G.replay(workout(s, G.addDays(D0, 30)), G.addDays(D0, 30)).stage, 6);
});
test('extras are capped, and beating your own shooting pays', () => {
  let s = G.fresh(); for (const id of ['bridge', 'plank', 'catcow', 'wraps']) s = G.finish(s, id, {}, D0);
  assert.equal(G.replay(s, D0).points, 30);
  s = G.finish(G.fresh(), 'freethrow', { score: 5, of: 10 }, D0); s = G.finish(s, 'freethrow', { score: 7, of: 10 }, G.addDays(D0, 1));
  assert.equal(G.replay(s, G.addDays(D0, 1)).records, 1);
});
test('backups come back the same, and junk is refused', () => {
  const s = { ...days(0, 1, 3), setup: true }; s.prizes[3] = '<b>socks</b>';
  assert.deepEqual(G.replay(G.restore(JSON.stringify(s)), D0), G.replay(s, D0));
  for (const x of ['', 'null', '{}', '[]', '{"v":1,"level":9,"days":{},"gates":[]}', '{"v":1,"level":1,"gates":[],"days":{"2026-03-02":{"plan":{"items":[{"id":"<img>"}]}}}}']) assert.equal(G.restore(x), null, x);
});

// Turn the demo figure into body landmarks, so the coach can watch the same moves the app teaches.
function landmarks(p) {
  const s = solve(p), lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const put = (i, [x, y], v = 0.9) => { lm[i] = { x: (x + 50) / 300, y: (y + 50) / 300, visibility: v }; };
  put(0, s.hd);
  [['a', 'f'], ['b', 'g']].forEach(([arm, leg], i) => { put(11 + i, p.n); put(13 + i, s[arm].k); put(15 + i, s[arm].end); put(23 + i, p.h); put(25 + i, s[leg].k); put(27 + i, s[leg].end); });
  return lm;
}
function watch(id, cycles, change = p => p) {
  const c = createCoach(id), n = POSES[id].length, cues = new Set(); let out;
  for (let f = 0; f <= cycles * n * 24; f++) { out = c.push(landmarks(change(poseAt(id, f / 24))), f * 42); if (out.cue) cues.add(out.cue); }
  return { ...out, cues: [...cues] };
}
test('the coach counts clean reps', () => {
  for (const id of ['squat', 'lunge', 'pushup', 'jacks', 'squatjump', 'form', 'freethrow']) { const r = watch(id, 5); assert.equal(r.count, 5, id + ' ' + r.cues); }
  assert.equal(watch('highknees', 5).count, 11); // it starts and ends with a knee up
  assert.ok([4, 5].includes(watch('bridge', 5).count));
});
test('the coach counts the library drills', () => {
  const kind = k => DRILL_LIBRARY.filter(d => RULES[d.id].kind === k).map(d => d.id);
  assert.deepEqual([kind('reps').length, kind('hold').length, kind('tips').length], [21, 4, 11]);
  const off = [];
  for (const id of kind('reps')) { const r = watch(id, 5); if (r.count < 4 || r.count > 6) off.push(`${id} ${r.count} ${r.cues}`); }
  for (const id of kind('hold')) { const r = watch(id, 12); if (r.seconds < 6) off.push(`${id} ${r.seconds}s ${r.cues}`); }
  for (const id of kind('tips')) { const r = watch(id, 12); if (r.cues.length || r.count) off.push(`${id} ${r.count} ${r.cues}`); }
  assert.deepEqual(off, []);
});
test('standing, walking and jogging never count as a library drill', () => {
  const off = [];
  const idle = { still: ['calf'], jog: ['ladder'], squat: ['squat'] };
  for (const d of DRILL_LIBRARY.filter(x => RULES[x.id].kind === 'reps')) for (const [name, [pose]] of Object.entries(idle)) {
    const c = createCoach(d.id); let out;
    for (let f = 0; f < 300; f++) out = c.push(landmarks(poseAt(pose, f / 24)), f * 42);
    if (name === 'squat' && ['hands', 'wallball', 'overshoulder'].includes(d.id)) continue; // arms straight out in front really do look like a catch
    if (out.count) off.push(`${d.id} ${name} ${out.count}`);
  }
  assert.deepEqual(off, []);
});
test('the coach spots common mistakes in the library drills', () => {
  const tall = p => ({ ...p, h: [100, 100.6], n: [100, 54.6], f: [103, 176], g: [97, 176] });
  assert.deepEqual(watch('spider', 6, tall).cues, ['Get lower']); assert.equal(watch('spider', 6, tall).seconds, 0);
  assert.deepEqual(watch('behind', 6, tall).cues, ['Stay low']);
  assert.deepEqual(watch('proagility', 8, tall).cues, ['Get lower on your turns']);
  assert.ok(watch('carry', 6, p => ({ ...p, a: [p.n[0] + 30, p.n[1] + 44], b: [p.n[0] - 30, p.n[1] + 44] })).cues.includes('Tuck the ball high and tight'));
  assert.deepEqual(watch('ladder', 9, () => POSES.calf[0]).cues, ['Keep your feet moving']);
  assert.equal(watch('closeout', 4, p => ({ ...p, h: [100, 100.6], n: [100, 54.6], f: [103, 176], g: [97, 176] })).count, 0);
});
test('the coach times holds only in good form', () => {
  assert.ok(watch('plank', 3).seconds >= 5); assert.ok(watch('wallsit', 3).seconds >= 5);
  const sag = watch('plank', 3, p => ({ ...p, h: [p.h[0], p.h[1] + 22] })); assert.equal(sag.seconds, 0); assert.deepEqual(sag.cues, ['Lift your hips into line']);
});
test('the coach does not count half squats, and says why', () => {
  const half = watch('squat', 5, p => ({ ...p, h: [100 - (p.h[1] - 100.6) * 0.16, 100.6 + (p.h[1] - 100.6) * 0.2], n: [100, 54.6 + (p.h[1] - 100.6) * 0.2] }));
  assert.equal(half.count, 0); assert.ok(half.cues.includes('Go a little lower'), String(half.cues));
});
test('the coach asks to see the whole body, and never counts an empty room', () => {
  const c = createCoach('squat'); let out; for (let t = 0; t < 3000; t += 40) out = c.push(undefined, t);
  assert.equal(out.count, 0); assert.match(out.cue, /Step back/);
});
