// The learning side of Coin Cove: every question, its answer and the level rules. No graphics here, so it can be tested.
// Money is always whole cents. Plank lengths are whole numbers of 1/d.

export const FRUIT = {
  apple: { name: 'apple', many: 'apples', price: 75, color: 0xe5383b },
  banana: { name: 'banana', many: 'bananas', price: 50, color: 0xffd60a },
  mango: { name: 'mango', many: 'mangoes', price: 180, color: 0xff8c1a },
  coconut: { name: 'coconut', many: 'coconuts', price: 225, color: 0x7f4f24 },
  berry: { name: 'snowberry', many: 'snowberries', price: 125, color: 0x7b4fd6 },
  pineapple: { name: 'pineapple', many: 'pineapples', price: 325, color: 0xe0a800 },
};
export const SKILLS = {
  shop: { name: 'Totals and change', where: 'Fruit stall' },
  crates: { name: 'Best deal (price for one)', where: 'Crate dock' },
  bridge: { name: 'Adding fractions and decimals', where: 'Bridges' },
  lemon: { name: 'Profit', where: 'Lemonade lab' },
  tower: { name: 'Quick math: times, fractions, percents', where: 'Crown tower' },
  ice: { name: 'Volume', where: 'Ice yard' },
  dig: { name: 'Coordinates', where: 'Treasure dig' },
  path: { name: 'Multiples, factors and primes', where: 'Temple path' },
  boss: { name: 'Number pairs', where: 'King Gloop' },
};
export const CASH = [1000, 500, 100, 25, 10, 5, 1];
export const MAX_LEVEL = 5, START_LEVEL = 2; // level 1 is there for anyone who finds the start too hard

export const money = c => `${c < 0 ? '−' : ''}$${(Math.abs(c) / 100).toFixed(2)}`;
export const parseMoney = t => {
  const s = String(t).replace(/[$,\s]/g, '');
  return /^\d*\.?\d{0,2}$/.test(s) && /\d/.test(s) ? Math.round(Number(s) * 100) : null;
};
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, a) => a[Math.floor(r() * a.length)];
export const shuffle = (r, a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = int(r, 0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// ---- Levels: three clean answers in a row move a skill up, two misses in a row move it down.
export const newSkill = () => ({ level: START_LEVEL, up: 0, down: 0, tries: 0, first: 0 });
export function record(s, clean) {
  s.tries++;
  if (clean) { s.first++; s.up++; s.down = 0; } else { s.down++; s.up = 0; }
  if (s.up >= 3 && s.level < MAX_LEVEL) { s.level++; s.up = 0; return 1; }
  if (s.down >= 2) { s.down = 0; if (s.level > 1) { s.level--; return -1; } }
  return 0;
}

// ---- Fruit stall: work out the total, then count out the change.
export function makeOrder(level, stock, r = Math.random) {
  const kinds = shuffle(r, Object.keys(FRUIT).filter(k => stock[k] > 0));
  if (!kinds.length) return null;
  const step = [100, 25, 5, 5, 5][level - 1];
  const pct = level === 5 ? pick(r, [10, 20, 25, 50]) : 0;
  for (let go = 0; go < 200; go++) {
    const lines = kinds.slice(0, level === 1 ? 1 : level < 4 ? 2 : 3).map(k => {
      const each = Math.max(step, Math.round((FRUIT[k].price + (level > 2 ? int(r, -4, 4) * 5 : 0)) / step) * step);
      return { kind: k, qty: int(r, Math.min(2, stock[k]), Math.min(stock[k], level === 1 ? 4 : 5)), each };
    });
    const before = lines.reduce((n, l) => n + l.qty * l.each, 0), off = before * pct / 100;
    if (!Number.isInteger(off) || off % 5 && go < 150) continue;
    const total = before - off;
    const paid = [500, 1000, 2000, 5000].find(b => b > total);
    if (paid) return { lines, before, pct, off, total, paid, change: paid - total };
  }
  const k = kinds[0], total = FRUIT[k].price; // always a fair fallback
  return { lines: [{ kind: k, qty: 1, each: total }], before: total, pct: 0, off: 0, total, paid: 500, change: 500 - total };
}
// Counting up from the total to what was paid, the way a shopkeeper does it.
export function countUp(total, paid) {
  const out = []; let at = total;
  const go = to => { if (to > at && to <= paid) { out.push({ add: to - at, to }); at = to; } };
  go(Math.ceil(at / 25) * 25); go(Math.ceil(at / 100) * 100); go(Math.ceil(at / 500) * 500); go(paid);
  return out;
}

// ---- Crate dock: which deal costs least for one fruit?
export function makeCrates(level, kinds, r = Math.random) {
  const kind = pick(r, kinds), base = FRUIT[kind].price * 0.4;
  const count = level === 1 ? 2 : 3;
  const step = level < 3 ? 5 : 1;
  for (;;) {
    const units = new Set(); let guard = 0;
    while (units.size < count && guard++ < 50) units.add(Math.max(step * 2, Math.round(base * (0.65 + r() * 0.8) / step) * step));
    if (units.size < count) continue;
    const sizes = shuffle(r, level === 1 ? [2, 4, 5, 10] : level < 4 ? [4, 5, 6, 8, 10] : [6, 8, 12, 15, 16]).slice(0, count);
    const offers = [...units].map((each, i) => ({ n: sizes[i], each, was: each * sizes[i], price: each * sizes[i], pct: 0 }));
    if (level === 5) { // one crate has a sale sticker
      const o = offers[int(r, 0, count - 1)]; o.pct = pick(r, [10, 20, 25, 50]); o.price = o.was * (100 - o.pct) / 100; o.each = o.price / o.n;
    }
    if (offers.some(o => !Number.isInteger(o.price) || !Number.isInteger(o.each))) continue;
    const by = [...offers].sort((a, b) => a.each - b.each);
    if (by[1].each - by[0].each < Math.max(2, by[0].each * 0.08)) continue;
    // The cheapest tag must not always be the best deal, or no math is needed.
    if (r() < 0.6 && by[0].price === Math.min(...offers.map(o => o.price))) continue;
    return { kind, offers, best: offers.indexOf(by[0]) };
  }
}

// ---- Bridges: choose planks that add up to the gap exactly.
export function lengthText(n, d) {
  if (d === 10 || d === 100) return (n / d).toFixed(d === 10 ? 1 : 2);
  const w = Math.floor(n / d), p = n % d; if (!p) return String(w);
  const g = gcd(p, d); return `${w ? w + ' ' : ''}${p / g}/${d / g}`;
}
export function subsets(list, target) {
  const out = [];
  for (let m = 1; m < 1 << list.length; m++) { const ix = list.map((_, i) => i).filter(i => m >> i & 1); if (ix.reduce((n, i) => n + list[i], 0) === target) out.push(ix); }
  return out;
}
export function makeBridge(level, r = Math.random) {
  const d = [2, 4, 10, 8, 100][level - 1];
  const len = () => level === 5 ? int(r, 12, 70) * 5 : int(r, Math.ceil(d * 0.5), Math.floor(d * (level === 4 ? 3 : 3.5)));
  for (;;) {
    const use = level === 1 ? 2 : 3, right = Array.from({ length: use }, len), gap = right.reduce((a, b) => a + b, 0);
    if (gap % d === 0 && r() < 0.8 || gap < 3 * d) continue;
    if (right.every(n => n % d === 0)) continue;
    const planks = shuffle(r, [...right, ...Array.from({ length: 6 - use }, len)]);
    if (new Set(planks).size < 5) continue;
    const ways = subsets(planks, gap);
    if (ways.some(w => w.length < 2) || ways.length > 3) continue;
    return { d, gap, planks, ways };
  }
}

// ---- Lemonade lab: five days to find the price that earns the most profit.
export function makeWeek(level, r = Math.random) {
  const step = 25;
  for (;;) {
    const cost = level === 1 ? 50 : level === 2 ? pick(r, [25, 50, 75]) : level < 5 ? int(r, 4, 14) * 5 : int(r, 21, 69);
    const w = { cost, people: int(r, 5, 10) * 4, most: int(r, 9, 15) * step, days: [], step };
    const b = bestPrice(w); if (b.price > cost + 25 && b.price < w.most - 50 && b.profit > 800 && b.profit < 5000) return w;
  }
}
export const sold = (w, price) => Math.max(0, Math.min(w.people, Math.round(w.people * (1.15 - price / w.most * 1.15))));
export const profit = (w, price) => sold(w, price) * (price - w.cost);
export function bestPrice(w) {
  let best = { price: 0, profit: -Infinity };
  for (let p = w.step; p <= w.most + w.step; p += w.step) if (profit(w, p) > best.profit) best = { price: p, profit: profit(w, p) };
  return best;
}

// ---- Crown tower: three pads, one is right. Wrong pads are the mistakes people really make.
const frac = (n, d) => { const g = gcd(n, d); return d / g === 1 ? String(n / g) : `${n / g}/${d / g}`; };
export function makePads(level, r = Math.random) {
  const num = v => String(Math.round(v * 100) / 100);
  for (;;) {
    let q, a, wrong, t = int(r, 0, 2);
    if (level === 1) {
      const x = int(r, 3, 9), y = int(r, 4, 9);
      if (t < 2) { q = `${x} × ${y}`; a = x * y; wrong = [a + x, a - y, a + 10, a - 2]; } else { q = `${x * y} ÷ ${x}`; a = y; wrong = [y + 1, y - 1, x + y]; }
    } else if (level === 2) {
      if (t === 0) { const x = int(r, 12, 39), y = int(r, 3, 8); q = `${x} × ${y}`; a = x * y; wrong = [a - 10, a + 10, Math.floor(x / 10) * y * 10 + x % 10]; }
      else { const d = pick(r, [2, 3, 4, 5, 6]), k = int(r, 3, 12); q = `1/${d} of ${d * k}`; a = k; wrong = [d * k - d, k + 1, k * 2]; }
    } else if (level === 3) {
      if (t === 0) { const p = pick(r, [10, 50]), n = int(r, 2, 14) * 10; q = `${p}% of ${n}`; a = n * p / 100; wrong = [n - p, p, a * 2, a + 5]; }
      else { const [n, d] = pick(r, [[2, 3], [3, 4], [2, 5], [3, 5], [5, 6]]), k = int(r, 2, 9); q = `${n}/${d} of ${d * k}`; a = n * k; wrong = [k, d * k - n, a + k]; }
    } else if (level === 4) {
      if (t === 0) { const x = int(r, 2, 9), n = int(r, 2, 9) * 10; q = `0.${x} × ${n}`; a = x * n / 10; wrong = [a * 10, a / 10, a + 1]; }
      else if (t === 1) { const p = pick(r, [20, 25, 75]), n = int(r, 2, 10) * 20; q = `${p}% of ${n}`; a = n * p / 100; wrong = [p, a / 2, n - p, a + 10]; }
      else { const x = int(r, 11, 39) / 10, y = int(r, 5, 19) * 25 / 100; if (Number.isInteger(y * 10)) continue; q = `${x} + ${y}`; a = x + y; wrong = [a + 1, a - 0.1, a + 0.9]; }
    } else {
      if (t === 0) { const p = pick(r, [5, 15, 30, 60]), n = int(r, 2, 10) * 20; q = `${p}% of ${n}`; a = n * p / 100; wrong = [a * 2, a + 5, p, a / 2]; }
      else if (t === 1) { const [b, d] = pick(r, [[2, 4], [2, 6], [3, 6], [4, 8], [5, 10], [3, 12]]), x = int(r, 1, b - 1), y = int(r, 1, d - 1), n = x * d / b + y; if (n >= d || gcd(y, d) > 1) continue; q = `${x}/${b} + ${y}/${d}`; a = frac(n, d); wrong = [frac(x + y, b + d), frac(x + y, d), frac(n + 1, d)]; }
      else { const x = int(r, 3, 9), y = int(r, 2, 9), z = int(r, 2, 6); q = `${x} + ${y} × ${z}`; a = x + y * z; wrong = [(x + y) * z, x * y + z, a + z]; }
    }
    if (typeof a === 'number') { a = num(a); wrong = wrong.filter(v => v > 0).map(num); }
    const w = [...new Set(wrong)].filter(v => v !== a); if (w.length < 2) continue;
    const options = shuffle(r, [a, ...shuffle(r, w).slice(0, 2)]);
    return { q, a, options, right: options.indexOf(a) };
  }
}

// ---- Ice yard: how many blocks? Each box is [long, deep, high].
export function makeIce(level, r = Math.random) {
  const vol = b => b[0] * b[1] * b[2];
  if (level === 1) { const b = [int(r, 3, 9), 1, int(r, 3, 6)]; return { boxes: [b], a: vol(b), text: `An ice wall is ${b[0]} blocks long, 1 deep and ${b[2]} high. How many blocks is that?`, how: `${b[0]} × ${b[2]} = ${vol(b)}` }; }
  if (level === 4) { const b = [int(r, 3, 8), int(r, 2, 5), int(r, 2, 7)], base = b[0] * b[1]; return { boxes: [[b[0], b[1], 1]], build: b, a: b[2], text: `You have ${vol(b)} blocks. The tower's bottom layer is ${b[0]} long and ${b[1]} deep. How many blocks high will it be?`, how: `One layer is ${b[0]} × ${b[1]} = ${base} blocks.<br>${vol(b)} ÷ ${base} = ${b[2]} layers` }; }
  if (level === 5) { const b = [int(r, 3, 7), int(r, 2, 4), int(r, 2, 5)], c = [int(r, 2, 5), int(r, 2, 4), int(r, 2, 6)]; return { boxes: [b, c], a: vol(b) + vol(c), text: `A fort has two parts: ${b.join(' × ')} and ${c.join(' × ')}. How many blocks in all?`, how: `${b.join(' × ')} = ${vol(b)}<br>${c.join(' × ')} = ${vol(c)}<br>${vol(b)} + ${vol(c)} = ${vol(b) + vol(c)}` }; }
  const b = level === 2 ? [int(r, 2, 5), int(r, 2, 4), int(r, 2, 4)] : [int(r, 4, 10), int(r, 3, 6), int(r, 3, 6)];
  return { boxes: [b], a: vol(b), text: `An ice fort is ${b[0]} blocks long, ${b[1]} deep and ${b[2]} high. How many blocks is that?`, how: `One layer is ${b[0]} × ${b[1]} = ${b[0] * b[1]} blocks.<br>${b[2]} layers: ${b[0] * b[1]} × ${b[2]} = ${vol(b)}` };
}

// ---- Treasure dig: a point on a grid that runs from 0 to 10 both ways.
export function makeDig(level, r = Math.random) {
  for (;;) {
    const x = int(r, 1, 10), y = int(r, 1, 10); if (x === y) continue;
    if (level === 1) return { x, y, text: `Dig at (${x}, ${y})` };
    if (level === 2) { const a = int(r, 0, 10), b = int(r, 0, 10), dx = x - a, dy = y - b; if (!dx || !dy) continue; return { x, y, text: `Start at (${a}, ${b}). Go ${Math.abs(dx)} ${dx > 0 ? 'right' : 'left'} and ${Math.abs(dy)} ${dy > 0 ? 'up' : 'down'}` }; }
    if (level === 3) { const k = int(r, 3, 9), m = int(r, 2, 9); return { x, y, text: `Dig at (${x * k} ÷ ${k}, ${y + m} − ${m})` }; }
    if (level === 4) { const dx = int(r, 1, 4), dy = int(r, 1, 4) * (r() < .5 ? 1 : -1), p = [x - dx, y - dy, x + dx, y + dy]; if (p.some(v => v < 0 || v > 10)) continue; return { x, y, text: `Halfway between (${p[0]}, ${p[1]}) and (${p[2]}, ${p[3]})` }; }
    const d = pick(r, [3, 4, 5]), k = y - x; if (Math.abs(k) > 5) continue; return { x, y, text: `x is 1/${d} of ${d * x}. y is ${Math.abs(k)} ${k > 0 ? 'more' : 'less'} than x` };
  }
}

// ---- Temple path: seven rows of three stones. Only one stone in each row fits the rule.
export const PATH_ROWS = 7;
export function makePath(level, r = Math.random) {
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i), prime = n => n > 1 && range(2, Math.floor(Math.sqrt(n))).every(d => n % d);
  let rule, good, bad;
  if (level < 3) { const n = level === 1 ? int(r, 3, 5) : int(r, 6, 9); rule = `Multiples of ${n}`; good = range(2, 12).map(k => k * n); bad = range(n + 1, 12 * n).filter(v => v % n); }
  else if (level === 3) { const n = pick(r, [24, 36, 48, 60]); rule = `Factors of ${n}`; good = range(2, n).filter(v => n % v === 0); bad = range(5, n - 1).filter(v => n % v); }
  else if (level === 4) { rule = 'Prime numbers'; good = range(2, 60).filter(prime); bad = range(4, 60).filter(v => !prime(v) && (v % 2 || r() < .3)); }
  else { const [a, b] = pick(r, [[1, 2], [2, 3], [3, 4], [2, 5]]); rule = `Fractions equal to ${a}/${b}`; good = range(2, 10).map(k => `${a * k}/${b * k}`); bad = range(2, 10).flatMap(k => [`${a * k + 1}/${b * k}`, `${a * k}/${b * k + 1}`]); }
  good = shuffle(r, good); bad = shuffle(r, bad);
  return { rule, rows: range(0, PATH_ROWS - 1).map(i => { const a = String(good[i % good.length]), options = shuffle(r, [a, String(bad[i * 2]), String(bad[i * 2 + 1])]); return { a, options, right: options.indexOf(a) }; }) };
}

// ---- King Gloop: six numbers float around him, and exactly one pair makes the number on his shield.
export function makeBoss(level, r = Math.random) {
  const add = level === 1 || level === 4 && r() < .5, d = level === 4 && add ? 10 : 1; // level 4 mixes in decimals
  for (;;) {
    const one = () => add ? int(r, 2, level === 1 ? 20 : 49) : level === 2 ? int(r, 2, 9) : level === 3 ? int(r, 3, 12) : int(r, 2, 20);
    const nums = [...new Set(Array.from({ length: 6 }, one))]; if (nums.length < 6) continue;
    const f = (a, b) => add ? a + b : a * b, target = f(nums[0], nums[1]);
    if (d === 10 && nums.some(n => n % 10 === 0) || level === 3 && target < 24 || level === 5 && target < 60) continue;
    let ways = 0; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (f(nums[i], nums[j]) === target) ways++;
    if (ways !== 1) continue;
    const t = n => d === 1 ? String(n) : (n / d).toFixed(1), mix = shuffle(r, nums);
    return { sign: add ? '+' : '×', verb: add ? 'add up to' : 'multiply to', target: t(target), nums: mix.map(t), isPair: (i, j) => f(mix[i], mix[j]) === target, says: (i, j) => `${t(mix[i])} ${add ? '+' : '×'} ${t(mix[j])} = ${t(f(mix[i], mix[j]))}` };
  }
}
