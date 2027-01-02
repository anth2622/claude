import test from 'node:test';
import assert from 'node:assert/strict';
import { SUBJECTS, ALL, spoken } from '../app/frog-gulp/skills.js';
import * as E from '../app/frog-gulp/engine.js';
import { STORIES } from '../app/frog-gulp/stories.js';

const rng = (s = 1) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const T = '2026-03-01';
const answerAll = (kid, subject, day, ok = () => true) => E.finishRound(kid, E.makeRound(kid, subject, day, { rnd: rng(7) }).map((q, i) => ({ q, ok: ok(q, i) })), day);
const value = t => { // works out a maths pad independently of the app
  const of = t.match(/^(\d+)\/(\d+) of (\d+)$/); if (of) return of[3] / of[2] * of[1];
  return Function(`return ${t.replace(/(\d+)% of (\d+)/, '$1 * $2 / 100').replace(/²/g, '**2').replace(/³/g, '**3').replace(/×/g, '*').replace(/−/g, '-').replace(/÷/g, '/')}`)();
};

test('every skill makes full ponds and sound questions', () => {
  for (const id in ALL) {
    const rnd = rng(id.length * 31 + id.charCodeAt(3));
    for (let i = 0; i < 150; i++) {
      const p = E.makePond(id, rnd), good = new Set(p.pads.filter(x => x.ok).map(x => x.t + (x.dots || '')));
      assert.equal(p.pads.length, 24, id); assert.equal(p.spare.length, 8, id);
      for (const x of p.spare) assert.ok(p.pads.every(y => y.t + (y.dots || '') !== x.t + (x.dots || '') || y.ok === x.ok), id);
      assert.ok(p.rule && p.pads.every(x => (x.t || x.dots) && x.why), id);
      for (const x of p.pads) if (!x.ok) assert.ok(!good.has(x.t + (x.dots || '')), `${id}: ${x.t} is both right and wrong`);
      const q = ALL[id].ask(rnd, { voice: i % 2 === 0 });
      assert.ok(q.q && q.a !== '' && q.why && q.key, id);
      assert.ok(!/undefined|NaN/.test(JSON.stringify([q, p])), `${id} ${JSON.stringify(q)}`);
      if (q.type === 'pick') { assert.ok(q.opts.includes(q.a), id); assert.equal(new Set(q.opts).size, q.opts.length, `${id} ${q.opts}`); assert.ok(q.opts.length >= 3, id); }
    }
  }
});

test('maths answers are right, checked independently', () => {
  for (const s of SUBJECTS.math) for (let i = 0, rnd = rng(9); i < 300; i++) {
    const q = s.ask(rnd), m = q.q.match(/^([\d.(−].*) = \?$/);
    if (m && !/tens|ones/.test(q.q)) assert.ok(Math.abs(value(m[1]) - +q.a) < 1e-9, `${q.q} ${q.a}`);
    const p = E.makePond(s.id, rnd), target = p.rule.match(/equals ([\d.]+)$/)?.[1];
    for (const x of p.pads) {
      if (target) assert.equal(Math.abs(value(x.t) - target) < 1e-9, x.ok, `${p.rule}: ${x.t}`);
      const eq = p.rule.match(/where x = (\d+)/); if (eq) { const [l, r] = x.t.replace(/(\d)x/, '$1*x').split(' = '); assert.equal(Function('x', `return ${l}`)(+eq[1]) === +r, x.ok, x.t); }
      if (p.rule.includes('true')) { const [l, r] = x.t.split(' = '); assert.equal(Math.abs(value(l) - value(r)) < 1e-9, x.ok, x.t); }
    }
  }
});

test('placement finds the level', () => {
  for (const subject of ['math', 'reading']) for (let level = 0; level <= SUBJECTS[subject].length; level++) for (const grade of [0, 3, 5]) {
    const p = E.placement(subject, grade); let n = 0;
    while (!p.done) { p.answer(SUBJECTS[subject].findIndex(s => s.id === p.skill) < level); assert.ok(++n < 16); }
    assert.equal(p.level, level);
  }
});

test('a skill needs 9 of the last 10, then holds up over days to lock in', () => {
  const kid = E.newKid('Bo', 0); E.applyPlacement(kid, 'math', 0, T);
  answerAll(kid, 'math', T, (q, i) => i > 1);
  assert.equal(E.current(kid, 'math'), 'm-count');
  assert.equal(kid.miss['m-count'].length > 0, true);
  assert.deepEqual(answerAll(kid, 'math', T).map(e => e.type), ['passed']);
  assert.equal(E.current(kid, 'math'), 'm-bigger');
  const s = kid.skills['m-count']; let d = T;
  for (const gap of [1, 3, 7]) { assert.equal(s.due, E.addDays(d, gap)); assert.ok(!E.isLocked(s)); d = s.due; answerAll(kid, 'math', d); }
  assert.ok(E.isLocked(s));
});

test('a failed check brings a skill back', () => {
  const kid = E.newKid('Bo', 1); E.applyPlacement(kid, 'math', 1, T);
  const d = E.addDays(T, 1);
  assert.deepEqual(answerAll(kid, 'math', d, q => !q.review).map(e => e.type), ['back']);
  assert.equal(E.current(kid, 'math'), 'm-count');
  kid.skills['m-count'] = { st: 'passed', box: 2, due: d, win: [], n: 0, right: 0 };
  assert.ok(answerAll(kid, 'math', d, q => !q.review).some(e => e.type === 'soon'));
  assert.equal(kid.skills['m-count'].st, 'passed');
});

test('a kid who has passed everything still gets a round', () => {
  const kid = E.newKid('Bo', 5); E.applyPlacement(kid, 'reading', SUBJECTS.reading.length, T);
  assert.equal(E.makeRound(kid, 'reading', T).length, 10); answerAll(kid, 'reading', T);
  assert.equal(E.current(kid, 'reading'), null);
});

test('spelling is only asked when the device can speak', () => {
  const kid = E.newKid('Bo', 0); E.applyPlacement(kid, 'reading', 2, T);
  let heard = 0;
  for (let i = 0; i < 30; i++) { assert.ok(E.makeRound(kid, 'reading', T).every(q => q.type !== 'spell')); heard += E.makeRound(kid, 'reading', T, { voice: true }).filter(q => q.type === 'spell').length; }
  assert.ok(heard > 0);
});

test('backups survive a round trip and drop junk', () => {
  const kid = E.newKid('Bo', 2); E.applyPlacement(kid, 'math', 4, T); answerAll(kid, 'math', T, (q, i) => i > 3); E.day(kid, T).sec = 90; kid.stories.s1 = 3;
  const back = E.cleanKid(JSON.parse(JSON.stringify(kid)));
  assert.deepEqual(back, JSON.parse(JSON.stringify(kid)));
  const bad = E.cleanKid({ name: 'x'.repeat(99), skin: '"><b>', skills: { nope: {}, 'm-count': { st: 'evil', box: 99 } }, days: { '<b>': {} } });
  assert.equal(bad.name.length, 20); assert.equal(bad.skin, 'green'); assert.deepEqual(bad.days, {}); assert.equal(bad.skills['m-count'].st, 'new');
  assert.throws(() => E.cleanKid({}));
  assert.deepEqual(E.cleanScores([{ name: 'A', score: 5, level: 1 }, null, { name: 'B', score: '9', level: 2, x: 1 }]), [{ name: 'B', score: 9, level: 2, game: 'gulp' }, { name: 'A', score: 5, level: 1, game: 'gulp' }]);
  assert.deepEqual(E.cleanScores('junk'), []);
});

test('stories are complete and days add up across months', () => {
  assert.equal(new Set(STORIES.map(s => s.id)).size, STORIES.length);
  for (const s of STORIES) { assert.ok(s.qs.length >= 3); for (const [, ...o] of s.qs) assert.equal(new Set(o).size, 3); }
  assert.equal(E.addDays('2026-02-27', 3), '2026-03-02');
  assert.equal(spoken('7 × 8 = ?'), '7 times 8 equals what?');
});
