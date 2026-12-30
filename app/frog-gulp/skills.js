// Every skill, in teaching order. Each makes two things:
//   pond(rnd) -> { rule, good: [pads], bad: [pads] }   the hopping game. A pad is { t, why } plus dots or pic
//   ask(rnd, { voice }) -> question                    the recall check, which is what decides progress
// A question is plain data: { q, say, type: 'num' | 'pick' | 'spell', a, opts, why, key }.

export const shuffle = (list, rnd = Math.random) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
export const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const num = (q, a, why, more = {}) => ({ type: 'num', q, a: String(a), why, key: q, ...more });
const choose = (q, a, wrong, why, rnd, more = {}) => ({ type: 'pick', q, a, opts: shuffle([a, ...shuffle(wrong, rnd).slice(0, 3)], rnd), why, key: `${q}|${a}`, ...more });

/* ---------- maths ---------- */

const facts = (as, bs, op, f, keep = () => true) => as.flatMap(a => bs.map(b => ({ a, b, v: f(a, b), t: `${a} ${op} ${b}` }))).filter(x => keep(x));
const add = (as, bs, keep) => facts(as, bs, '+', (a, b) => a + b, keep);
const sub = (as, bs, keep) => facts(as, bs, '−', (a, b) => a - b, x => x.v >= 0 && (!keep || keep(x)));
const mul = (as, bs) => { const s = facts(as, bs, '×', (a, b) => a * b); return [...s, ...facts(bs, as, '×', (a, b) => a * b).filter(x => !s.some(y => y.t === x.t))]; };
const askFact = list => rnd => { const f = pick(list, rnd); return num(`${f.t} = ?`, f.v, `${f.t} = ${f.v}`); };

// "Gulp everything that equals 8"
const equals = list => ({
  pond(rnd) {
    const by = Map.groupBy ? Map.groupBy(list, f => f.v) : list.reduce((m, f) => m.set(f.v, [...(m.get(f.v) || []), f]), new Map());
    const target = pick([...by].filter(([, fs]) => fs.length >= 4).map(([v]) => v), rnd);
    const pad = f => ({ t: f.t, why: `${f.t} = ${f.v}` });
    const near = list.filter(f => f.v !== target && Math.abs(f.v - target) <= 4);
    return { rule: `Gulp everything that equals ${target}`, good: by.get(target).map(pad), bad: (near.length >= 8 ? near : list.filter(f => f.v !== target)).map(pad) };
  },
  ask: askFact(list),
});
// "Gulp every true number sentence", for facts where few share an answer
const minus = v => String(v).replace('-', '−');
const truths = (list, more = {}) => ({
  pond(rnd) {
    const some = shuffle(list, rnd).slice(0, 24);
    return {
      rule: 'Gulp the number sentences that are true',
      good: some.slice(0, 10).map(f => ({ t: `${f.t} = ${minus(f.v)}`, why: `${f.t} = ${minus(f.v)} is true` })),
      bad: some.slice(10).map(f => {
        const wrong = pick([f.v + 1, f.v - 1, f.v + 10, f.v - 10, f.v + 2].filter(v => v >= 0 || more.neg), rnd);
        return { t: `${f.t} = ${minus(wrong)}`, why: `${f.t} is ${minus(f.v)}, not ${minus(wrong)}` };
      }),
    };
  },
  ask: rnd => { const f = pick(list, rnd); return num(`${f.t} = ?`, f.v, `${f.t} = ${minus(f.v)}`, more); },
});
const sort = (rule, all, test, why) => ({ rule, good: all.filter(test).map(n => ({ t: String(n), why: why(n) })), bad: all.filter(n => !test(n)).map(n => ({ t: String(n), why: why(n) })) });
const factorsOf = n => range(1, n).filter(d => n % d === 0);
const isPrime = n => n > 1 && factorsOf(n).length === 2;
const whyPrime = n => isPrime(n) ? `${n} is prime: only 1 and ${n} divide it` : n === 1 ? '1 is not prime: it has only one factor' : `${n} is not prime: ${factorsOf(n)[1]} × ${n / factorsOf(n)[1]} = ${n}`;
const HALVES = [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5]];
const tenth = n => (n / 10).toFixed(1);

const math = [
  { id: 'm-count', grade: 0, name: 'Count to 10',
    pond(rnd) { const n = pick(range(3, 9), rnd), pad = k => ({ t: '', dots: k, why: `That square has ${k}` });
      return { rule: `Gulp every square with ${n} bugs`, good: Array(8).fill(pad(n)), bad: range(1, 10).filter(k => k !== n).map(pad) }; },
    ask(rnd) { const n = pick(range(1, 10), rnd); return num('How many bugs?', n, `There are ${n}`, { dots: n, key: `count ${n}` }); } },
  { id: 'm-bigger', grade: 0, name: 'Bigger numbers to 20',
    pond(rnd) { const n = pick(range(6, 14), rnd); return sort(`Gulp numbers bigger than ${n}`, range(0, 20), k => k > n, k => k === n ? `${k} is the same as ${n}` : `${k} is ${k > n ? 'bigger' : 'smaller'} than ${n}`); },
    ask(rnd) { const s = shuffle(range(0, 20), rnd).slice(0, 4), top = Math.max(...s); return choose('Which number is biggest?', String(top), s.filter(x => x !== top).map(String), `${top} is the biggest`, rnd, { key: `big ${[...s].sort()}` }); } },
  { id: 'm-add5', grade: 0, name: 'Add up to 5', ...equals(add(range(0, 5), range(0, 5), f => f.v <= 5)) },
  { id: 'm-add10', grade: 1, name: 'Add up to 10', ...equals(add(range(0, 10), range(0, 10), f => f.v <= 10 && f.v > 2)) },
  { id: 'm-sub10', grade: 1, name: 'Take away within 10', ...equals(sub(range(1, 10), range(0, 10))) },
  { id: 'm-add20', grade: 1, name: 'Add up to 20', ...equals(add(range(2, 10), range(2, 10), f => f.v > 9)) },
  { id: 'm-sub20', grade: 1, name: 'Take away within 20', ...equals(sub(range(11, 18), range(2, 9), f => f.v <= 10)) },
  { id: 'm-place', grade: 2, name: 'Tens and ones',
    pond(rnd) { const t = pick(range(2, 9), rnd); const all = [...range(0, 9).map(o => t * 10 + o), ...range(1, 9).filter(x => x !== t).flatMap(x => [x * 10 + t, x * 10 + (t + 3) % 10])];
      return sort(`Gulp numbers with ${t} tens`, all, n => Math.floor(n / 10) === t, n => `${n} is ${Math.floor(n / 10)} tens and ${n % 10} ones`); },
    ask(rnd) { const t = pick(range(1, 9), rnd), o = pick(range(0, 9), rnd), n = t * 10 + o, why = `${n} is ${t} tens and ${o} ones`;
      return pick([num(`${t} tens and ${o} ones = ?`, n, why), num(`${o} ones and ${t} tens = ?`, n, why), num(`How many tens in ${n}?`, t, why)], rnd); } },
  { id: 'm-even', grade: 2, name: 'Even and odd',
    pond(rnd) { const even = rnd() < .5; return sort(`Gulp the ${even ? 'even' : 'odd'} numbers`, shuffle(range(1, 60), rnd).slice(0, 30), n => (n % 2 === 0) === even, n => `${n} is ${n % 2 ? 'odd' : 'even'}`); },
    ask(rnd) { const even = rnd() < .5, s = shuffle(range(10, 99), rnd), is = n => (n % 2 === 0) === even, a = s.find(is);
      return choose(`Which number is ${even ? 'even' : 'odd'}?`, String(a), s.filter(n => !is(n)).slice(0, 3).map(String), `${a} is ${even ? 'even' : 'odd'}: look at the last digit`, rnd); } },
  { id: 'm-add100', grade: 2, name: 'Add up to 100', ...truths(add(range(12, 78), range(11, 78), f => f.v <= 100 && f.a % 10 && f.b % 10)) },
  { id: 'm-sub100', grade: 2, name: 'Take away within 100', ...truths(sub(range(31, 99), range(12, 88), f => f.v >= 6 && f.b % 10)) },
  { id: 'm-mul-a', grade: 3, name: 'Times 2, 5 and 10', ...truths(mul([2, 5, 10], range(1, 10))) },
  { id: 'm-mul-b', grade: 3, name: 'Times 3 and 4', ...truths(mul([3, 4], range(2, 10))) },
  { id: 'm-mul-c', grade: 3, name: 'Times 6, 7, 8 and 9', ...truths(mul([6, 7, 8, 9], range(3, 9))) },
  { id: 'm-div', grade: 3, name: 'Divide', ...truths(range(2, 9).flatMap(b => range(2, 9).map(v => ({ v, t: `${b * v} ÷ ${b}` })))) },
  { id: 'm-frac', grade: 3, name: 'Equal fractions',
    pond(rnd) { const [n, d] = pick(HALVES, rnd), pad = ([a, b]) => ({ t: `${a}/${b}`, why: a * d === b * n ? `${a}/${b} is the same as ${n}/${d}` : `${a}/${b} is not the same as ${n}/${d}` });
      return { rule: `Gulp fractions equal to ${n}/${d}`, good: range(2, 9).map(k => pad([n * k, d * k])), bad: range(2, 9).flatMap(k => [[n * k + 1, d * k], [n * k, d * k + 1]]).filter(([a, b]) => a * d !== b * n).map(pad) }; },
    ask(rnd) { const [n, d] = pick(HALVES, rnd), k = pick(range(2, 6), rnd); return num(`${n}/${d} = ?/${d * k}`, n * k, `${n}/${d} = ${n * k}/${d * k}: multiply top and bottom by ${k}`); } },
  { id: 'm-multiples', grade: 4, name: 'Multiples',
    pond(rnd) { const n = pick(range(3, 9), rnd); return sort(`Gulp the multiples of ${n}`, range(n, n * 12), k => k % n === 0, k => k % n ? `${k} is not in the ${n} times table` : `${n} × ${k / n} = ${k}`); },
    ask(rnd) { const n = pick(range(3, 9), rnd), a = n * pick(range(4, 12), rnd), wrong = shuffle(range(a - 9, a + 9).filter(k => k > 0 && k % n), rnd);
      return choose(`Which is a multiple of ${n}?`, String(a), wrong.slice(0, 3).map(String), `${n} × ${a / n} = ${a}`, rnd); } },
  { id: 'm-factors', grade: 4, name: 'Factors',
    pond(rnd) { const n = pick([24, 30, 36, 40, 42, 48, 60], rnd); return sort(`Gulp the factors of ${n}`, range(1, 30), k => n % k === 0, k => n % k ? `${k} does not divide ${n} evenly` : `${k} × ${n / k} = ${n}`); },
    ask(rnd) { const a = pick(range(3, 12), rnd), b = pick(range(3, 12), rnd); return num(`${a} × ? = ${a * b}`, b, `${a} × ${b} = ${a * b}`); } },
  { id: 'm-prime', grade: 4, name: 'Prime numbers',
    pond(rnd) { return sort('Gulp the prime numbers', shuffle(range(1, 50), rnd), isPrime, whyPrime); },
    ask(rnd) { const a = pick(range(2, 60).filter(isPrime), rnd), wrong = shuffle([9, 15, 21, 25, 27, 33, 35, 39, 45, 49, 51, 55, 57, 22, 14], rnd);
      return choose('Which number is prime?', String(a), wrong.slice(0, 3).map(String), whyPrime(a), rnd); } },
  { id: 'm-mul-d', grade: 4, name: 'Multiply bigger numbers', ...truths(facts(range(12, 49), range(3, 9), '×', (a, b) => a * b, f => f.a % 10)) },
  { id: 'm-order', grade: 5, name: 'Order of operations', ...truths(range(2, 9).flatMap(a => range(2, 6).flatMap(b => range(2, 6).flatMap(c => [
      { t: `${a} + ${b} × ${c}`, v: a + b * c }, { t: `(${a} + ${b}) × ${c}`, v: (a + b) * c }, { t: `${a * b + c} − ${b} × ${c}`, v: a * b + c - b * c }])))
      .filter((f, i, all) => f.v >= 0 && all.findIndex(g => g.t === f.t) === i)) },
  { id: 'm-fracof', grade: 5, name: 'Fractions of a number', ...truths([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5], [5, 6]].flatMap(([n, d]) => range(2, 9).map(k => ({ t: `${n}/${d} of ${d * k}`, v: n * k })))) },
  { id: 'm-decimal', grade: 5, name: 'Add decimals',
    pond(rnd) { const n = pick(range(8, 16), rnd), pad = (a, b) => ({ t: `${tenth(a)} + ${tenth(b)}`, why: `${tenth(a)} + ${tenth(b)} = ${tenth(a + b)}` });
      return { rule: `Gulp everything that equals ${tenth(n)}`, good: range(1, n - 1).map(a => pad(a, n - a)), bad: range(1, n - 1).flatMap(a => [pad(a, n - a + 1), pad(a, n - a + 10)]) }; },
    ask(rnd) { const a = pick(range(2, 48), rnd), b = pick(range(2, 48), rnd); return num(`${tenth(a)} + ${tenth(b)} = ?`, +tenth(a + b), `${tenth(a)} + ${tenth(b)} = ${tenth(a + b)}`, { dec: true }); } },
  { id: 'm-ratio', grade: 6, name: 'Equal ratios',
    pond(rnd) { const [n, d] = pick([[1, 3], [2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6]], rnd), pad = ([a, b]) => ({ t: `${a} : ${b}`, why: `${a} : ${b} is ${a * d === b * n ? '' : 'not '}the same as ${n} : ${d}` });
      return { rule: `Gulp ratios equal to ${n} : ${d}`, good: range(2, 11).map(k => pad([n * k, d * k])), bad: range(2, 9).flatMap(k => [[n * k + 1, d * k], [n * k, d * k + 2], [n + k, d + k]]).filter(([a, b]) => a * d !== b * n).map(pad) }; },
    ask(rnd) { const [n, d] = pick([[1, 3], [2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [5, 6]], rnd), k = pick(range(2, 9), rnd); return num(`${n} : ${d} = ? : ${d * k}`, n * k, `${n} : ${d} = ${n * k} : ${d * k}. Both sides times ${k}`); } },
  { id: 'm-percent', grade: 6, name: 'Percents', ...truths([5, 10, 20, 25, 30, 50, 75].flatMap(p => range(1, 20).map(k => k * 20).filter(n => n * p % 100 === 0 && n <= 240).map(n => ({ t: `${p}% of ${n}`, v: n * p / 100 })))) },
  { id: 'm-negative', grade: 6, name: 'Negative numbers', ...truths(range(-9, 9).flatMap(a => range(1, 9).flatMap(b => [{ t: `${minus(a)} + ${b}`, v: a + b }, { t: `${minus(a)} − ${b}`, v: a - b }, { t: `${minus(a)} + (−${b})`, v: a - b }])).filter(f => f.v < 0 || f.t.startsWith('−')), { neg: true }) },
  { id: 'm-powers', grade: 6, name: 'Powers', ...truths([...range(2, 12).map(a => ({ t: `${a}²`, v: a * a })), ...range(2, 5).map(a => ({ t: `${a}³`, v: a ** 3 })), ...range(2, 6).flatMap(a => range(2, 5).filter(b => b !== a).map(b => ({ t: `${a}² + ${b}²`, v: a * a + b * b })))]) },
  { id: 'm-equation', grade: 6, name: 'Solve for x',
    pond(rnd) { const x = pick(range(2, 9), rnd), make = v => { const a = pick(range(2, 6), rnd), b = pick(range(1, 9), rnd); return pick([{ t: `${a}x = ${a * v}` }, { t: `${a}x + ${b} = ${a * v + b}` }, { t: `x + ${b} = ${v + b}` }, { t: `${a + b}x = ${(a + b) * v}` }].map(p => ({ ...p, why: `In ${p.t}, x is ${v}` })), rnd); };
      const uniq = l => [...new Map(l.map(p => [p.t, p])).values()];
      return { rule: `Gulp equations where x = ${x}`, good: uniq(range(1, 30).map(() => make(x))), bad: uniq(range(1, 40).map(() => make(pick(range(1, 10).filter(v => v !== x), rnd)))) }; },
    ask(rnd) { const x = pick(range(2, 9), rnd), a = pick(range(2, 7), rnd), b = pick(range(1, 12), rnd), sub = rnd() < .5 && a * x > b, t = `${a}x ${sub ? '−' : '+'} ${b} = ${sub ? a * x - b : a * x + b}`; return num(`${t}. What is x?`, x, `${sub ? 'Add' : 'Take away'} ${b}, then divide by ${a}: x = ${x}`); } },
];

/* ---------- reading ---------- */

const w = s => s.split(' ');
// sets: [cue, good words, extra wrong words]. Words from the other sets are wrong answers too, unless they are also in this one.
const wordSkill = ({ sets, rule, q, yes, no, spell = false, cross = true, show = x => x }) => {
  const wrongs = i => [...new Set([...(sets[i][2] || []), ...(cross ? sets.flatMap((s, j) => j === i ? [] : s[1]) : [])])].filter(x => !sets[i][1].includes(x) && x !== sets[i][0]);
  const pads = (list, cue, why) => list.map(x => ({ ...show(x) === x ? { t: x } : show(x), why: why(show(x).t || x, cue) }));
  return {
    pond(rnd) { const i = Math.floor(rnd() * sets.length), [cue, good] = sets[i];
      // the hand-picked look-alikes come first: they are the ones worth telling apart
      const close = shuffle(sets[i][2] || [], rnd).slice(0, 8), rest = shuffle(wrongs(i).filter(x => !close.includes(x)), rnd).slice(0, 14 - close.length);
      return { rule: rule(cue), good: pads(good, cue, yes), bad: pads([...close, ...rest], cue, no) }; },
    ask(rnd, { voice } = {}) {
      const i = Math.floor(rnd() * sets.length), [cue, good] = sets[i], a = pick(good, rnd);
      if (spell && voice && rnd() < .5) return { type: 'spell', q: 'Spell the word you hear', say: `Spell ${a}. ${a}.`, a, why: `The word is ${a}`, key: `spell ${a}` };
      const label = x => { const s = show(x); return s === x ? x : `${s.pic} ${s.t}`; };
      const wrong = [...shuffle(sets[i][2] || [], rnd).slice(0, 2), ...shuffle(wrongs(i), rnd)].filter((x, k, all) => all.indexOf(x) === k).slice(0, 3);
      return choose((q || (c => `Which word ${rule(c).replace(/^Gulp words that /, '').replace(/^(\w+)/, v => ({ rhyme: 'rhymes', start: 'starts', have: 'has', mean: 'means' })[v] || v)}?`))(cue), label(a), wrong.map(label), yes(show(a).t || a, cue), rnd);
    },
  };
};
const PICS = { sock: '🧦', soap: '🧼', star: '⭐', snail: '🐌', sandwich: '🥪', spider: '🕷️', bear: '🐻', bee: '🐝', book: '📖', banana: '🍌', bus: '🚌', bike: '🚲', fish: '🐟', fox: '🦊', fire: '🔥', foot: '🦶', fries: '🍟', flower: '🌼',
  moon: '🌙', monkey: '🐵', mouse: '🐭', mushroom: '🍄', milk: '🥛', map: '🗺️', cow: '🐮', car: '🚗', carrot: '🥕', corn: '🌽', cake: '🎂', key: '🔑', dog: '🐶', duck: '🦆', door: '🚪', drum: '🥁', donut: '🍩', dice: '🎲',
  pig: '🐷', pizza: '🍕', pear: '🍐', penguin: '🐧', pencil: '✏️', pumpkin: '🎃', hat: '🎩', horse: '🐴', house: '🏠', heart: '❤️', hand: '✋', hammer: '🔨' };
const LOOK = { a: 'oeq', b: 'dpq', d: 'bpq', e: 'acf', f: 'tjl', g: 'qjy', h: 'nbu', i: 'jlt', j: 'igy', l: 'itk', m: 'nwu', n: 'mhu', p: 'qbd', q: 'pgd', r: 'nvt', t: 'fli', u: 'nvw', w: 'mvu', y: 'vgj' };
const CLOZE = ['The dog ___ big.|is as us if', 'I like ___ play.|to go so no', 'Look at ___ red car.|the they then these', '___ are my friends.|They The Then That', 'Can you ___ my hat?|see she say saw',
  'We ___ to the park.|went want wet when', 'She ___ a new book.|has his is hat', 'Come here ___ sit down.|and an any end', 'What ___ you want?|do to so of', 'He ___ the ball to me.|gave have five gone', 'I ___ a little hungry.|am an are at',
  'Where ___ my shoes?|are or our and', 'The cat is ___ the box.|in it an is', 'This gift is ___ you.|for far fur four'].map(s => { const [q, o] = s.split('|'); return [q, w(o)]; });
const SIGHT = [['the', w('they then them this he tea')], ['was', w('saw as want has way wash')], ['said', w('sad say sand sail and side')], ['they', w('the then them there day key')], ['what', w('want that hat when who wait')], ['here', w('her hear there where hare were')], ['come', w('came some cone home came can')], ['you', w('your yes out us your yet')]];
const PAIRS = [w('hot cold warm'), w('up down over'), w('early late soon'), w('empty full open'), w('brave afraid bold'), w('loud quiet noisy'), w('rough smooth bumpy'), w('win lose play'), w('begin finish start'), w('light heavy bright'), w('push pull shove'), w('above below near'), w('strong weak tough'), w('wide narrow large'), w('ancient modern old')];
const SAME = [['blue', 'blew', 'blow', 'The wind ___ hard.'], ['see', 'sea', 'say', 'Whales swim in the ___.'], ['two', 'too', 'toe', 'I want to come, ___.'], ['know', 'no', 'now', 'There is ___ milk left.'], ['right', 'write', 'white', 'Please ___ your name.'], ['hear', 'here', 'her', 'Put the box over ___.'], ['one', 'won', 'own', 'Our team ___ the game.'], ['ate', 'eight', 'at', 'A spider has ___ legs.'], ['flour', 'flower', 'floor', 'A bee sat on the ___.'], ['son', 'sun', 'soon', 'The ___ sets in the west.'], ['pair', 'pear', 'peer', 'I ate a juicy ___.'], ['night', 'knight', 'neat', 'The ___ wore armor.']];
const allCloze = SAME.flatMap(([a, b, c, s]) => [[s, b, [a, c]]]);

const reading = [
  { id: 'r-letters', grade: 0, name: 'Big and small letters',
    pond(rnd) { const l = pick(Object.keys(LOOK), rnd), pad = x => ({ t: x, why: `That is the letter ${x.toUpperCase()}` });
      return { rule: `Gulp the letters ${l.toUpperCase()} and ${l}`, good: [l, l.toUpperCase(), l, l.toUpperCase(), l, l.toUpperCase(), l, l.toUpperCase()].map(pad), bad: [...LOOK[l], ...LOOK[l].toUpperCase(), ...shuffle(Object.keys(LOOK).filter(x => x !== l), rnd).slice(0, 6)].map(pad) }; },
    ask(rnd) { const l = pick(Object.keys(LOOK), rnd), L = l.toUpperCase(); return choose(`Which is the small letter for ${L}?`, l, [...LOOK[l]], `Big ${L}, small ${l}`, rnd); } },
  { id: 'r-first', grade: 0, name: 'First sounds', ...wordSkill({
    sets: [['sun', w('sock soap star snail sandwich spider')], ['ball', w('bear bee book banana bus bike')], ['fan', w('fish fox fire foot fries flower')], ['mop', w('moon monkey mouse mushroom milk map')], ['cat', w('cow car carrot corn cake key')], ['dad', w('dog duck door drum donut dice')], ['pan', w('pig pizza pear penguin pencil pumpkin')], ['hen', w('hat horse house heart hand hammer')]],
    show: x => ({ t: x, pic: PICS[x] }), rule: c => `Gulp things that start like ${c}`, q: c => `Which one starts like ${c}?`, yes: (x, c) => `${x} starts like ${c}`, no: (x, c) => `${x} does not start like ${c}` }) },
  { id: 'r-rhyme', grade: 0, name: 'Rhymes', ...wordSkill({ spell: true,
    sets: [['cat', w('hat bat sat rat mat pat'), w('can cap cut')], ['pig', w('big dig wig jig fig twig'), w('pin pit bag')], ['bug', w('hug rug mug jug tug dug'), w('bus but bag')], ['hen', w('pen ten men den then when'), w('hem net pin')], ['sun', w('fun run bun spun'), w('sub sit fan')], ['top', w('hop mop pop stop drop shop'), w('tap tip hot')]],
    rule: c => `Gulp words that rhyme with ${c}`, yes: (x, c) => `${x} rhymes with ${c}`, no: (x, c) => `${x} does not rhyme with ${c}` }) },
  { id: 'r-short', grade: 1, name: 'Short vowel sounds', ...wordSkill({ spell: true,
    sets: [['cat', w('map bag jam hand flat black')], ['bed', w('red leg wet nest step desk')], ['pig', w('sit lip fish milk swim gift')], ['fox', w('hot box rock sock pond clock')], ['cup', w('sun mud duck jump truck lunch')]],
    rule: c => `Gulp words with the vowel sound in ${c}`, q: c => `Which word has the vowel sound in ${c}?`, yes: (x, c) => `${x} has the vowel sound in ${c}`, no: (x, c) => `${x} has a different vowel sound from ${c}` }) },
  { id: 'r-sight', grade: 1, name: 'Words to know by sight',
    pond(rnd) { const [t, bad] = pick(SIGHT, rnd); return { rule: `Gulp the word: ${t}`, good: Array(8).fill({ t, why: `That says ${t}` }), bad: bad.map(x => ({ t: x, why: `That says ${x}, not ${t}` })) }; },
    ask(rnd) { const [q, [a, ...wrong]] = pick(CLOZE, rnd); return choose(q, a, wrong, q.replace('___', a), rnd, { say: q.replace('___', 'blank') }); } },
  { id: 'r-digraph', grade: 1, name: 'sh, ch and th', ...wordSkill({ spell: true,
    sets: [['sh', w('ship fish shop wish brush shell'), w('sip sun last')], ['ch', w('chin lunch chip much chair peach'), w('cat cup school')], ['th', w('thin bath thumb tooth think math'), w('tin bat tent')]],
    rule: c => `Gulp words with the ${c} sound in ${({ sh: 'shoe', ch: 'cheese', th: 'three' })[c]}`, q: c => `Which word has the sound that starts ${({ sh: 'shoe', ch: 'cheese', th: 'three' })[c]}?`, yes: (x, c) => `${x} has the ${c} sound`, no: (x, c) => `${x} does not have the ${c} sound` }) },
  { id: 'r-magic', grade: 1, name: 'Silent e', ...wordSkill({ spell: true,
    sets: [['cake', w('game tape lake name plate snake'), w('cap tap plan')], ['bike', w('kite nine time slide smile white'), w('kit bit slid')], ['bone', w('home rope nose stone joke globe'), w('hop not come')]],
    rule: c => `Gulp words with the vowel sound in ${c}`, q: c => `Which word has the vowel sound in ${c}?`, yes: (x, c) => `${x} has the vowel sound in ${c}`, no: (x, c) => `${x} has a different vowel sound from ${c}` }) },
  { id: 'r-teams', grade: 2, name: 'Vowel teams', ...wordSkill({ spell: false,
    sets: [['tree', w('leaf key team sleep beach queen'), w('bread head great')], ['boat', w('snow toe road coat soap window'), w('cow book shout')], ['moon', w('food blue juice glue spoon chew'), w('foot good wood')], ['cow', w('house cloud town mouth brown loud'), w('snow show touch')], ['rain', w('play train they eight paint day'), w('said plaid key')]],
    rule: c => `Gulp words with the vowel sound in ${c}`, q: c => `Which word has the vowel sound in ${c}?`, yes: (x, c) => `${x} has the vowel sound in ${c}`, no: (x, c) => `${x} has a different vowel sound from ${c}` }) },
  { id: 'r-compound', grade: 2, name: 'Two words in one', ...wordSkill({ cross: false,
    sets: [['', w('sunshine cupcake rainbow football toothbrush backpack starfish snowman bedroom popcorn'), w('happy pencil turtle yellow garden purple river summer lemon candle rabbit elephant')]],
    rule: () => 'Gulp words made of two smaller words', q: () => 'Which word is made of two smaller words?', yes: x => `${x} is two words joined together`, no: x => `${x} is just one word` }) },
  { id: 'r-verbs', grade: 2, name: 'Naming words and action words', ...wordSkill({
    sets: [['action', w('sing eat bring carry write choose listen grow')], ['naming', w('sister apple teacher river window kitchen elephant village')]],
    rule: c => `Gulp the ${c} words`, q: c => c === 'action' ? 'Which word is something you do?' : 'Which word names a person, place or thing?', yes: (x, c) => `${x} is ${c === 'action' ? 'an action word' : 'a naming word'}`, no: (x, c) => `${x} is ${c === 'action' ? 'a naming word' : 'an action word'}` }) },
  { id: 'r-parts', grade: 3, name: 'Word beginnings and endings', ...wordSkill({ cross: false,
    sets: [['not', w('unhappy unfair unkind unsafe untrue unwell'), w('uncle under until unit union useful')], ['again', w('reread rebuild refill repaint replay retell'), w('red ready reach real rest reason')], ['before', w('preheat preschool preview prepay precook pregame'), w('press pretty price prize prince print')], ['without', w('fearless careless spotless painless sleepless sugarless'), w('unless bless lesson careful painful fearful')]],
    rule: c => `Gulp words with a part that means “${c}”`, q: c => `Which word has a part that means “${c}”?`, yes: (x, c) => `${x} has a part that means “${c}”`, no: (x, c) => `Nothing in ${x} means “${c}”` }) },
  { id: 'r-synonym', grade: 3, name: 'Words that mean the same', ...wordSkill({
    sets: [['big', w('large huge giant enormous gigantic massive'), w('tiny little')], ['happy', w('glad joyful cheerful merry delighted pleased'), w('sad gloomy')], ['fast', w('quick speedy swift rapid'), w('slow still')], ['smart', w('clever brainy wise intelligent'), w('silly small')], ['scared', w('afraid frightened terrified fearful'), w('brave sleepy')], ['angry', w('mad furious cross enraged'), w('calm hungry')]],
    rule: c => `Gulp words that mean almost the same as ${c}`, q: c => `Which word means almost the same as ${c}?`, yes: (x, c) => `${x} means almost the same as ${c}`, no: (x, c) => `${x} does not mean ${c}` }) },
  { id: 'r-opposite', grade: 3, name: 'Opposites',
    pond() { return { rule: 'Gulp the pairs that are opposites', good: PAIRS.map(([a, b]) => ({ t: `${a} – ${b}`, why: `${a} and ${b} are opposites` })), bad: PAIRS.map(([a, , c]) => ({ t: `${a} – ${c}`, why: `${a} and ${c} are not opposites` })) }; },
    ask(rnd) { const [a, b, c] = pick(PAIRS, rnd), others = shuffle(PAIRS.filter(p => p[0] !== a), rnd).slice(0, 2).map(p => p[2]); return choose(`What is the opposite of ${a}?`, b, [c, ...others], `${a} and ${b} are opposites`, rnd); } },
  { id: 'r-homophone', grade: 3, name: 'Sound the same, spelled differently',
    pond() { return { rule: 'Gulp the pairs that sound the same', good: SAME.map(([a, b]) => ({ t: `${a} – ${b}`, why: `${a} and ${b} sound the same` })), bad: SAME.map(([a, , c]) => ({ t: `${a} – ${c}`, why: `${a} and ${c} sound different` })) }; },
    ask(rnd) { const [q, a, wrong] = pick(allCloze, rnd); return choose(q, a, wrong, q.replace('___', a), rnd, { say: `Which spelling fits? ${q.replace('___', a)}` }); } },
  { id: 'r-rich', grade: 4, name: 'Stronger words', ...wordSkill({
    sets: [['brave', w('bold courageous daring heroic valiant')], ['old', w('ancient elderly aged antique')], ['difficult', w('challenging tough demanding strenuous')], ['tired', w('weary exhausted drowsy fatigued')], ['strange', w('peculiar odd unusual bizarre')], ['important', w('vital essential crucial significant')]],
    rule: c => `Gulp words that mean almost the same as ${c}`, q: c => `Which word means almost the same as ${c}?`, yes: (x, c) => `${x} means almost the same as ${c}`, no: (x, c) => `${x} does not mean ${c}` }) },
  { id: 'r-roots', grade: 5, name: 'Greek and Latin roots', ...wordSkill({
    sets: [['seeing', w('vision visible spectator visual spectacles'), w('village vitamin')], ['water', w('aquarium hydrant hydrate aquatic dehydrated'), w('quarter hybrid')], ['writing', w('scribble autograph manuscript describe inscription'), w('screen graph')], ['carrying', w('portable transport import export porter'), w('popular portion')], ['light', w('photograph photon telephoto photosynthesis'), w('phone phantom')]],
    rule: c => `Gulp words with a root about ${c}`, q: c => `Which word has a root about ${c}?`, yes: (x, c) => `${x} has a root about ${c}`, no: (x, c) => `${x} does not have a root about ${c}` }) },
  { id: 'r-tone', grade: 5, name: 'The feel of a word', ...wordSkill({
    sets: [['good', w('thrifty curious confident determined slender youthful honest frank')], ['bad', w('stingy nosy arrogant pigheaded scrawny childish sneaky smug')]],
    rule: c => c === 'good' ? 'Gulp words that make someone sound good' : 'Gulp words that make someone sound bad', q: c => `Which word would you use to make someone sound ${c}?`, yes: (x, c) => `${x} has a ${c} feel`, no: (x, c) => `${x} has a ${c === 'good' ? 'bad' : 'good'} feel` }) },
  { id: 'r-academic', grade: 6, name: 'Textbook words', ...wordSkill({
    sets: [['show', w('demonstrate illustrate reveal display')], ['change', w('alter modify transform convert')], ['limit', w('restrict confine curb constrain')], ['enough', w('sufficient ample adequate')], ['support', w('reinforce bolster sustain uphold')], ['short', w('concise brief terse succinct')]],
    rule: c => `Gulp words that mean almost the same as ${c}`, q: c => `Which word means almost the same as ${c}?`, yes: (x, c) => `${x} means almost the same as ${c}`, no: (x, c) => `${x} does not mean ${c}` }) },
];
// “photograph” and “graph” also carry the writing root, so they are never offered as wrong answers for it.
const roots = reading.find(s => s.id === 'r-roots');
{
  const clash = p => p.t !== 'graph' && p.t !== 'photograph', pond = roots.pond, ask = roots.ask;
  roots.pond = rnd => { const p = pond(rnd); return p.rule.endsWith('writing') ? { ...p, bad: p.bad.filter(clash) } : p; };
  roots.ask = (rnd, o) => { let q; do q = ask(rnd, o); while (q.q.includes('writing') && q.opts.some(t => !clash({ t }))); return q; };
}

export const SUBJECTS = { math, reading };
export const ALL = Object.fromEntries([...math.map(s => ({ ...s, subject: 'math' })), ...reading.map(s => ({ ...s, subject: 'reading' }))].map(s => [s.id, s]));
export const GRADES = ['Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];
export const spoken = s => s.replace(/²/g, ' squared').replace(/³/g, ' cubed').replace(/−(?=\d)/g, ' negative ').replace(/×/g, 'times').replace(/−/g, 'minus').replace(/÷/g, 'divided by').replace(/\+/g, 'plus').replace(/=/g, 'equals').replace(/(\d)\/(\d)/g, '$1 over $2').replace(/ \?$/, ' what?').replace(/[“”]/g, '').replace(/___/g, 'blank');
