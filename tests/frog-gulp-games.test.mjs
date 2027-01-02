import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../app/frog-gulp/logic.js';
import { NODES, newStory, choose, TESTS } from '../app/frog-gulp/adventure.js';
const rng = (s = 1) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };

test('every vault has exactly one answer', () => {
  const rnd = rng(3);
  for (const [n, times] of [[2, 60], [3, 60], [4, 12]]) for (let i = 0; i < times; i++) {
    const v = G.makeVault(n, rnd), fits = [];
    for (let c = 10 ** (n - 1); c < 10 ** n; c++) if (v.clues.every(x => x.ok([...String(c)].map(Number)))) fits.push(String(c));
    assert.deepEqual(fits, [v.code]); assert.ok(v.clues.length <= n + 2);
  }
});

test('subs stay on the grid and careful play finds them', () => {
  const rnd = rng(5);
  for (const level of [1, 2, 5]) { let won = 0; const N = 150;
    for (let i = 0; i < N; i++) {
      const s = G.makeSub(level, rnd); let left = [];
      for (let x = s.min; x <= s.max; x++) for (let y = s.min; y <= s.max; y++) left.push([x, y]); // possible starting points
      for (let t = 0; t < s.pings; t++) {
        const real = G.subAt(s, t); assert.ok(real.every(c => c >= s.min && c <= s.max));
        const g = left[Math.floor(left.length / 2)], shot = [g[0] + s.dx * t, g[1] + s.dy * t], d = G.steps(shot, real);
        if (!d) { won++; break; }
        left = left.filter(p => G.steps(shot, [p[0] + s.dx * t, p[1] + s.dy * t]) === d);
      }
    }
    assert.ok(won / N > .9, `level ${level}: ${won / N}`); }
});

test('market sums are exact, tips are true and good maths beats bad maths', () => {
  const play = (seed, smart) => {
    const rnd = rng(seed), m = G.newMarket(rnd);
    for (;;) {
      for (const d of m.deals) {
        assert.ok(Number.isInteger(d.cost) && d.cost > 0 && d.n > 0);
        const each = d.t.match(/^\$([\d.]+) each, (\d+)% off/), many = d.t.match(/(\d+) for \$([\d.]+)/);
        if (each) assert.equal(Math.round(each[1] * (100 - each[2])), d.cost); else { assert.equal(Math.round(many[2] * 100), d.cost); assert.equal(+many[1] + (/free/.test(d.t) ? 1 : 0), d.n); }
      }
      assert.equal(m.next[m.tip.good], m.price[m.tip.good] * (100 + m.tip.pct) / 100); assert.ok(Object.values(m.next).every(Number.isInteger));
      if (m.toll) { assert.equal(m.toll.length, 3); m.cash -= [...m.toll].sort((a, b) => a.cost - b.cost)[smart ? 0 : 2].cost; }
      for (const k in m.bag) if (m.bag[k]) G.sell(m, k);
      if (m.day === G.DAYS) return m.cash;
      const two = m.deals.filter(d => d.good === m.tip.good).sort((a, b) => a.cost / a.n - b.cost / b.n), d = two[smart ? 0 : 1];
      if (!smart || m.tip.pct > 0) while (G.buy(m, d)); G.nextNight(m, rnd); assert.ok(m.cash >= 0);
    }
  };
  let better = 0; const ends = []; for (let i = 1; i <= 200; i++) { const a = play(i, true); ends.push(a); if (a > play(i, false)) better++; }
  assert.ok(better > 180, String(better)); ends.sort((a, b) => a - b); assert.ok(ends[20] > 2500, String(ends[20])); console.log('market: middle score', ends[100] / 100);
});

test('no kind of toll is always the cheapest', () => {
  const n = { cash: 0, flat: 0, half: 0 }, rnd = rng(8);
  for (let i = 0; i < 300; i++) { const m = G.newMarket(rnd); G.nextNight(m, rnd); m.cash = 3000 + i * 17; G.nextNight(m, rnd); const c = m.toll.map(t => t.cost).sort((a, b) => a - b); assert.ok(c[0] < c[1]); n[m.toll.find(t => t.cost === c[0]).t.match(/cash|flat|half/)[0]]++; }
  for (const k in n) assert.ok(n[k] > 60, JSON.stringify(n));
});

test('word lab words come from known parts', () => {
  assert.equal(new Set(G.WORDS.map(w => w.parts.join(''))).size, G.WORDS.length);
  for (const w of G.WORDS) for (const p of w.parts) assert.ok(G.PARTS[p], p);
  for (let l = 1; l < 9; l++) for (let i = 0, r = rng(l); i < 50; i++) { const w = G.makeWord(l, [], r); assert.equal(w.tiles.length, 8); assert.ok(w.parts.every(p => w.tiles.includes(p))); }
});

test('every path through Blackwater ends, and every ending can be reached', () => {
  const ends = new Set();
  for (let i = 1; i < 3000; i++) {
    const rnd = rng(i), s = newStory(rnd); let at = 'start', hops = 0;
    for (;;) { const n = NODES[at](s); assert.ok(n.title && n.text.every(t => !/undefined/.test(t))); if (n.end) break; assert.equal(new Set(n.go.map(c => c.t)).size, n.go.length, at); at = choose(s, at, n.go[Math.floor(rnd() * n.go.length)]); assert.ok(++hops < 40); }
    ends.add(at);
  }
  assert.deepEqual([...ends].sort(), ['dark', 'end-ask', 'end-log', 'end-name']);
  const s = newStory(); let at = 'start'; while (!NODES[at](s).end) { const go = NODES[at](s).go; at = choose(s, at, go.find(c => c.ok) || go[0]); }
  assert.equal(s.right, TESTS); assert.equal(s.battery, 5);
});
