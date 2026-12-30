// Rules for the other games, with no screen code, so tests can play thousands of rounds.
import { shuffle, pick } from './skills.js';
const int = (a, b, rnd) => a + Math.floor(rnd() * (b - a + 1));

/* ---------- Vault: work out the code from clues. Every vault has exactly one answer. ---------- */
const NTH = ['1st', '2nd', '3rd', '4th'];
const CLUES = [
  c => { const s = c.reduce((a, b) => a + b); return [`The digits add up to ${s}`, d => d.reduce((a, b) => a + b) === s]; },
  (c, r) => { const i = int(0, c.length - 1, r), odd = c[i] % 2; return [`The ${NTH[i]} digit is ${odd ? 'odd' : 'even'}`, d => d[i] % 2 === odd]; },
  (c, r) => { const i = int(0, c.length - 1, r), P = [2, 3, 5, 7]; return P.includes(c[i]) && [`The ${NTH[i]} digit is prime`, d => P.includes(d[i])]; },
  (c, r) => { const i = int(0, c.length - 1, r), Q = [1, 4, 9]; return Q.includes(c[i]) && [`The ${NTH[i]} digit is 1, 4 or 9: a square number`, d => Q.includes(d[i])]; },
  (c, r) => { const [i, j] = shuffle([...c.keys()], r), k = c[i] - c[j]; return k > 0 && [`The ${NTH[i]} digit is ${k} more than the ${NTH[j]}`, d => d[i] - d[j] === k]; },
  (c, r) => { const [i, j] = shuffle([...c.keys()], r); return c[j] > 0 && c[i] === 2 * c[j] && [`The ${NTH[i]} digit is double the ${NTH[j]}`, d => d[i] === 2 * d[j]]; },
  (c, r) => { const [i, j] = shuffle([...c.keys()], r).slice(0, 2).sort(), p = c[i] * c[j]; return p > 0 && [`The ${NTH[i]} digit times the ${NTH[j]} is ${p}`, d => d[i] * d[j] === p]; },
  (c, r) => { const k = pick([3, 4, 6, 7, 9, 11, 25], r), v = +c.join(''); return v > 0 && v % k === 0 && [`The whole code is a multiple of ${k}`, d => +d.join('') % k === 0]; },
  c => new Set(c).size === c.length && ['No digit is used twice', d => new Set(d).size === d.length],
  (c, r) => { const v = +c.join(''), size = 10 ** (c.length - 1), n = Math.ceil(v / size) * size; return v < n && n < size * 10 && r() < .5 && [`The code is less than ${n}`, d => +d.join('') < n]; },
];
export function makeVault(n, rnd = Math.random) {
  for (;;) {
    const code = Array.from({ length: n }, (_, i) => int(i ? 0 : 1, 9, rnd)); let left = Array.from({ length: 9 * 10 ** (n - 1) }, (_, i) => [...String(i + 10 ** (n - 1))].map(Number)), clues = [];
    for (let i = 0; i < 80 && left.length > 1; i++) {
      const made = pick(CLUES, rnd)(code, rnd); if (!made || clues.some(c => c.t === made[0])) continue;
      const next = left.filter(made[1]); if (next.length < left.length) { left = next; clues.push({ t: made[0], ok: made[1] }); }
    }
    if (left.length > 1) continue;
    // drop clues the others already cover
    const all = Array.from({ length: 9 * 10 ** (n - 1) }, (_, i) => [...String(i + 10 ** (n - 1))].map(Number));
    for (const c of [...clues]) { const rest = clues.filter(x => x !== c); if (all.filter(d => rest.every(x => x.ok(d))).length === 1) clues = rest; }
    if (clues.length <= n + 2) return { code: code.join(''), clues: shuffle(clues, rnd) };
  }
}

/* ---------- Sonar: find the sub on a coordinate grid from distances ---------- */
export function makeSub(level, rnd = Math.random) {
  const min = level === 1 ? 0 : -6, max = level === 1 ? 7 : 6, moves = level >= 4, pings = level === 1 ? 6 : moves ? 8 : 7;
  let dx = 0, dy = 0; while (moves && !dx && !dy) { dx = int(-1, 1, rnd); dy = int(-1, 1, rnd); }
  const start = d => int(min + (d < 0 ? pings - 1 : 0), max - (d > 0 ? pings - 1 : 0), rnd); // stays on the grid for every ping
  return { min, max, pings, dx, dy, x: start(dx), y: start(dy) };
}
export const subAt = (s, turn) => [s.x + s.dx * turn, s.y + s.dy * turn];
export const steps = ([a, b], [c, d]) => Math.abs(a - c) + Math.abs(b - d);

/* ---------- Night Market: ten nights of trading. All money is in cents. ---------- */
export const GOODS = { cassette: ['cassettes', 400], comic: ['comics', 250], lantern: ['lanterns', 800], battery: ['batteries', 120] };
export const DAYS = 10;
export const money = c => `$${(c / 100).toFixed(2)}`;
const KEYS = Object.keys(GOODS);
function makeDeal(good, price, stall, rnd) {
  const unit = Math.max(40, price * (.78 + rnd() * .3)), kind = int(0, 2, rnd), round = (v, to) => Math.max(to, Math.round(v / to) * to);
  if (kind === 0) { const n = pick([3, 4, 5, 6, 8], rnd), cost = round(unit * n, 25); return { good, stall, n, cost, t: `${n} for ${money(cost)}` }; }
  if (kind === 1) { const off = pick([10, 20, 25, 50], rnd), list = round(unit / (1 - off / 100), 20); return { good, stall, n: 1, cost: list * (100 - off) / 100, t: `${money(list)} each, ${off}% off` }; }
  const n = pick([2, 3, 4], rnd), cost = round(unit * (n + 1), 25); return { good, stall, n: n + 1, cost, t: `Buy ${n} for ${money(cost)}, get 1 free` };
}
function openMarket(m, rnd) {
  const tip = pick(KEYS, rnd), now = m.price[tip], base = GOODS[tip][1];
  const pct = pick([50, 40, 30, 25, 20, 75, 100, -20, -25, -50].filter(p => { const v = now * (1 + p / 100); return Number.isInteger(v) && v >= base * .5 && v <= base * 2.4; }), rnd) ?? 0;
  m.tip = { good: tip, pct }; m.next = Object.fromEntries(KEYS.map(k => [k, k === tip ? now * (100 + pct) / 100 : Math.round(GOODS[k][1] * (.7 + rnd() * .7) / 20) * 20]));
  m.deals = [tip, pick(KEYS.filter(k => k !== tip), rnd)].flatMap(k => { let a, b; do { a = makeDeal(k, m.price[k], 'Left stall', rnd); b = makeDeal(k, m.price[k], 'Right stall', rnd); } while (Math.abs(a.cost / a.n - b.cost / b.n) < 6 || a.t === b.t); return [a, b]; });
  // the ferry toll: three prices for the same trip, and only one is cheapest
  m.toll = null;
  if (m.day % 3 === 0 && m.cash >= 1000) {
    const p = pick([10, 20, 25], rnd), c = Math.round(m.cash * p / 100), [a, b, d] = shuffle([.75, 1, 1.3], rnd), near = v => Math.max(25, Math.round(v / 25) * 25), flat = near(c * b / a), list = near(2 * c * d / a);
    m.toll = shuffle([{ t: `${p}% of your cash`, cost: c }, { t: `A flat ${money(flat)}`, cost: flat }, { t: `${money(list)}, half price tonight`, cost: Math.round(list / 2) }], rnd);
  }
  return m;
}
export const newMarket = (rnd = Math.random) => openMarket({ day: 1, cash: 2000, room: 12, bag: Object.fromEntries(KEYS.map(k => [k, 0])), price: Object.fromEntries(KEYS.map(k => [k, GOODS[k][1]])) }, rnd);
export const carried = m => Object.values(m.bag).reduce((a, b) => a + b);
export const canBuy = (m, d) => m.cash >= d.cost && carried(m) + d.n <= m.room;
export const buy = (m, d) => { if (!canBuy(m, d)) return false; m.cash -= d.cost; m.bag[d.good] += d.n; return true; };
export const sell = (m, k, n = m.bag[k]) => { n = Math.min(n, m.bag[k]); m.bag[k] -= n; m.cash += n * m.price[k]; return n * m.price[k]; };
export const nextNight = (m, rnd = Math.random) => { m.price = m.next; m.day++; return openMarket(m, rnd); };

/* ---------- Word Lab: build a word from its parts ---------- */
export const PARTS = { un: 'not', re: 'again', trans: 'across', port: 'carry', able: 'can be done', ible: 'can be done', ex: 'out', im: 'in', in: 'not, or into', spect: 'look', vis: 'see', ator: 'one who', pre: 'before', dict: 'say', contra: 'against', auto: 'self', graph: 'write', bio: 'life', logy: 'study of', geo: 'earth', tele: 'far', scope: 'tool for looking', micro: 'tiny', phone: 'sound', photo: 'light', y: 'makes a noun', sub: 'under', marine: 'sea', inter: 'between', rupt: 'break', e: 'out', dis: 'apart', con: 'together', de: 'down', struct: 'build', ion: 'act of', ure: 'result of', mis: 'wrongly', lead: 'guide', ing: 'doing', anti: 'against', uni: 'one', form: 'shape', tri: 'three', bi: 'two', cycle: 'wheel', astro: 'star', naut: 'sailor', thermo: 'heat', meter: 'measure', aud: 'hear', manu: 'hand', script: 'write', break: 'smash', non: 'not', fiction: 'made-up story', chrono: 'time', log: 'word, reason', ical: 'having to do with', circum: 'around', navigate: 'steer a ship' };
export const WORDS = [['port able', 'Easy to carry around', 1], ['un break able', 'Impossible to smash', 1], ['tri cycle', 'It rolls on three wheels', 1], ['bi cycle', 'It rolls on two wheels', 1], ['sub marine', 'A vessel that travels under the sea', 1], ['pre dict', 'To say what will happen before it does', 1], ['micro scope', 'A tool for looking at tiny things', 1], ['tele scope', 'A tool for looking at things far away', 1], ['non fiction', 'Writing that is about real things', 1], ['mis lead ing', 'Giving people the wrong idea', 1], ['uni form', 'Clothes that make a whole team look the same', 1],
  ['trans port', 'To carry something from one place to another', 2], ['ex port', 'To send goods out of a country', 2], ['im port', 'To bring goods into a country', 2], ['spect ator', 'Someone who watches an event', 2], ['bio logy', 'The study of living things', 2], ['geo logy', 'The study of rocks and the earth', 2], ['auto graph', 'A person’s own name, written by that person', 2], ['photo graph', 'A picture made with light', 2], ['thermo meter', 'A tool that measures heat', 2], ['astro naut', 'A person who travels in space', 2], ['trans form', 'To change completely in shape', 2], ['in vis ible', 'Impossible to see', 2], ['struct ure', 'Something that has been built', 2],
  ['contra dict', 'To say the opposite of what someone said', 3], ['e rupt', 'To burst out, like a volcano', 3], ['inter rupt', 'To break into a conversation', 3], ['dis rupt', 'To throw an event into disorder', 3], ['con struct ion', 'The act of putting up a building', 3], ['de struct ion', 'The act of tearing something down completely', 3], ['bio graph y', 'The written story of someone else’s life', 3], ['auto bio graph y', 'The story of your life, written by you', 3], ['in aud ible', 'Too quiet to hear', 3], ['manu script', 'A book as first written, once done by hand', 3], ['chrono log ical', 'In the order that things happened', 3], ['circum navigate', 'To sail all the way around', 3]].map(([p, clue, level]) => ({ parts: p.split(' '), clue, level }));
export function makeWord(level, used = [], rnd = Math.random) {
  const top = Math.min(3, 1 + Math.floor((level - 1) / 2)), open = WORDS.filter(w => w.level <= top && w.level >= top - 1), left = open.filter(w => !used.includes(w.parts.join('')));
  const w = pick(left.length ? left : open, rnd), decoys = shuffle(Object.keys(PARTS).filter(p => !w.parts.includes(p) && p.length > 1), rnd).slice(0, 8 - w.parts.length);
  return { ...w, word: w.parts.join(''), tiles: shuffle([...w.parts, ...decoys], rnd) };
}
