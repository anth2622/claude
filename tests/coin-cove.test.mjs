import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../app/coin-cove/logic.js';

const rng = (s = 1) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const many = (fn, n = 400) => { for (let l = 1; l <= 5; l++) { const r = rng(l * 77); for (let i = 0; i < n; i++) fn(l, r); } };

test('money reads and prints', () => {
  assert.equal(L.money(425), '$4.25');
  for (const [t, c] of [['4.25', 425], ['$4.5', 450], ['4', 400], ['.75', 75], ['', null], ['.', null], ['abc', null], ['1.234', null]]) assert.equal(L.parseMoney(t), c, t);
});

test('orders add up, stay in stock and can be changed', () => {
  many((l, r) => {
    const stock = { apple: 1 + Math.floor(r() * 9), banana: Math.floor(r() * 4), mango: Math.floor(r() * 4), coconut: Math.floor(r() * 4) };
    const o = L.makeOrder(l, stock, r);
    assert.equal(o.before, o.lines.reduce((n, x) => n + x.qty * x.each, 0));
    assert.equal(o.total, o.before * (100 - o.pct) / 100);
    assert.ok(Number.isInteger(o.total) && o.total > 0 && o.change > 0);
    assert.equal(o.paid, o.total + o.change);
    for (const x of o.lines) assert.ok(x.qty >= 1 && x.qty <= stock[x.kind]);
    const steps = L.countUp(o.total, o.paid);
    assert.equal(steps.reduce((n, s) => n + s.add, 0), o.change);
    assert.equal(steps.at(-1).to, o.paid);
  });
  assert.equal(L.makeOrder(1, { apple: 0 }), null);
});

test('crates have one best deal, and it is not always the cheapest tag', () => {
  let tag = 0, all = 0;
  many((l, r) => {
    const c = L.makeCrates(l, ['apple', 'banana', 'mango', 'coconut'], r), unit = c.offers.map(o => o.price / o.n);
    assert.equal(unit.filter(u => u === Math.min(...unit)).length, 1);
    assert.equal(unit[c.best], Math.min(...unit));
    for (const o of c.offers) { assert.ok(Number.isInteger(o.price)); assert.equal(o.each * o.n, o.price); assert.ok(o.each < L.FRUIT[c.kind].price, 'a crate can be resold for more'); }
    all++; if (c.offers[c.best].price === Math.min(...c.offers.map(o => o.price))) tag++;
  });
  assert.ok(tag / all < 0.6, `${tag}/${all}`);
});

test('bridges can be built, but never with one plank', () => {
  many((l, r) => {
    const b = L.makeBridge(l, r);
    assert.equal(b.planks.length, 6); assert.ok(b.ways.length);
    assert.ok(!b.planks.includes(b.gap));
    for (const w of b.ways) assert.equal(w.reduce((n, i) => n + b.planks[i], 0), b.gap);
  }, 150);
  assert.equal(L.lengthText(10, 4), '2 1/2'); assert.equal(L.lengthText(3, 8), '3/8'); assert.equal(L.lengthText(24, 10), '2.4'); assert.equal(L.lengthText(8, 4), '2');
});

test('lemonade: a middle price wins', () => {
  many((l, r) => {
    const w = L.makeWeek(l, r), b = L.bestPrice(w);
    assert.ok(L.profit(w, w.cost) <= 0 || w.cost % 25); assert.ok(b.profit > L.profit(w, w.most)); assert.ok(b.price > w.cost);
    for (let p = 25; p < 400; p += 25) assert.ok(L.sold(w, p) >= L.sold(w, p + 25));
  }, 100);
});

test('tower pads: the right pad is right and the others are not', () => {
  const v = t => Function(`return ${t.replace(/(\S+) of (\d+)/, '($1)*$2').replace(/%/g, '/100').replace(/×/g, '*').replace(/÷/g, '/')}`)();
  many((l, r) => {
    const p = L.makePads(l, r);
    assert.equal(p.options.length, 3); assert.equal(new Set(p.options).size, 3);
    p.options.forEach((o, i) => assert.equal(Math.abs(v(o) - v(p.q)) < 1e-9, i === p.right, `${p.q}: ${p.options}`));
  });
});

test('levels go up after three clean answers and down after two misses', () => {
  const s = L.newSkill(); assert.equal(s.level, L.START_LEVEL); s.level = 1;
  assert.deepEqual([1, 1, 1].map(() => L.record(s, true)), [0, 0, 1]); assert.equal(s.level, 2);
  L.record(s, false); assert.equal(L.record(s, false), -1); assert.equal(s.level, 1);
  L.record(s, false); L.record(s, false); assert.equal(s.level, 1);
  for (let i = 0; i < 40; i++) L.record(s, true); assert.equal(s.level, 5);
});

test('ice jobs: the count matches the boxes', () => {
  many((l, r) => {
    const q = L.makeIce(l, r), v = q.boxes.reduce((n, b) => n + b[0] * b[1] * b[2], 0); assert.ok(Number.isInteger(q.a) && q.a > 1);
    if (l === 4) assert.equal(q.a * v, Number(q.text.match(/have (\d+)/)[1])); else assert.equal(q.a, v);
  });
});

test('dig clues lead to the treasure, inside the grid', () => {
  many((l, r) => {
    const q = L.makeDig(l, r), n = q.text.match(/\d+/g).map(Number); assert.ok(q.x >= 0 && q.x <= 10 && q.y >= 0 && q.y <= 10);
    const at = l === 1 ? n : l === 2 ? [n[0] + n[2] * (/right/.test(q.text) ? 1 : -1), n[1] + n[3] * (/up/.test(q.text) ? 1 : -1)] : l === 3 ? [n[0] / n[1], n[2] - n[3]] : l === 4 ? [(n[0] + n[2]) / 2, (n[1] + n[3]) / 2] : [n[2] / n[1], n[2] / n[1] + n[3] * (/more/.test(q.text) ? 1 : -1)];
    assert.deepEqual(at, [q.x, q.y], q.text);
  });
});

test('temple path: one stone in each row fits the rule', () => {
  const fits = (rule, t) => {
    const n = Number(rule.match(/\d+/)?.[0]), v = Number(t);
    if (/Mult/.test(rule)) return v % n === 0; if (/Fact/.test(rule)) return n % v === 0;
    if (/Prime/.test(rule)) return v > 1 && !Array.from({ length: v }, (_, i) => i).some(d => d > 1 && v % d === 0);
    const [a, b] = rule.match(/\d+/g), [c, d] = t.split('/'); return a * d === b * c;
  };
  many((l, r) => { const p = L.makePath(l, r); assert.equal(p.rows.length, L.PATH_ROWS); for (const w of p.rows) { assert.equal(new Set(w.options).size, 3); w.options.forEach((o, i) => assert.equal(fits(p.rule, o), i === w.right, `${p.rule}: ${w.options}`)); } });
});

test('King Gloop: exactly one pair breaks the shield', () => {
  many((l, r) => {
    const q = L.makeBoss(l, r), n = q.nums.map(Number); assert.equal(new Set(n).size, 6); let ways = 0;
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const v = q.sign === '+' ? n[i] + n[j] : n[i] * n[j], hit = Math.abs(v - Number(q.target)) < 1e-9; assert.equal(q.isPair(i, j), hit, q.says(i, j)); ways += hit; }
    assert.equal(ways, 1);
  });
});
