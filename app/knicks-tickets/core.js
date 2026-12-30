// The ticket logic: which seats are on the bridge, reading pasted listings, and what changed between two checks.
//
// A check ("snapshot") is { gameId, at, source, complete, listings: [{ id?, section, row, qty, price }] }.
// `complete` says what the check covers in full: true for the whole arena, 'bridge' for the bridge alone, or a list of
// levels such as ['100', 'bridge', '400']. It holds nothing outside those. When false, a missing listing proves nothing.
// An older check may be shortened (see `shorten`): its listings are gone and `summary` holds their numbers.

const NY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' });
export const dayOf = t => NY.format(new Date(t)); // 2026-12-23, New York time

// ---------- seats ----------

// The Chase Bridges: north is sections 310-316, south is 324-328. The 300-level sections between (318, 320, 322) are
// the West Balcony, not the bridge.
export function bridgeOf(l) {
  const s = String(l.section);
  if (/suite|lounge|club/i.test(s)) return null;
  const n = Number(s.match(/(?<!\d)3\d\d(?!\d)/)?.[0]);
  if (n) return n >= 310 && n <= 316 ? 'north' : n >= 324 && n <= 328 ? 'south' : null;
  if (/bridge/i.test(s)) return /north/i.test(s) ? 'north' : /south/i.test(s) ? 'south' : 'bridge';
  return null;
}
export const LEVELS = { 100: '100 level', 200: '200 level', bridge: 'Bridge', 400: '400 level' };
export const LEVEL_ORDER = ['100', '200', 'bridge', '400']; // object keys would put the numbers first
export const levelOf = l => bridgeOf(l) ? 'bridge' : String(l.section).match(/^\s*([124])\d\d(?!\d)/)?.[1].concat('00') ?? 'other';
export const levelsOf = snap => Array.isArray(snap.complete) ? snap.complete : snap.complete === 'bridge' ? ['bridge'] : null;
const covers = (snap, l) => snap.complete === true || !!levelsOf(snap)?.includes(levelOf(l));
export const isBarStool = l => /^(bs|bar)/i.test(String(l.row).trim()) || /bar ?stool/i.test(`${l.section} ${l.row}`);

// ---------- reading listings ----------

const priceIn = s => {
  const m = s.match(/(?:US)?\$\s?(\d[\d,]*(?:\.\d\d)?)/);
  return m ? Number(m[1].replace(/,/g, '')) : null;
};
const NOT_THE_PRICE = /\b(save|off|was|originally|face value|per order|under|over)\b/i;

// A table with a header: section, row, tickets, price, split by tabs or |. This is how Claude lists them.
function parseTable(lines) {
  const cells = s => (s.includes('\t') ? s.split('\t') : s.replace(/^\||\|$/g, '').split('|')).map(c => c.replace(/\*\*/g, '').trim());
  const at = lines.findIndex(s => { const c = cells(s).map(x => x.toLowerCase()); return c.some(x => x.startsWith('section')) && c.some(x => x.startsWith('price')); });
  if (at < 0) return null;
  const head = cells(lines[at]).map(x => x.toLowerCase()), col = re => head.findIndex(h => re.test(h));
  const [s, r, q, p] = [col(/^section/), col(/^row/), col(/^(tickets|qty|quantity)/), col(/^price/)];
  const listings = [];
  let skipped = 0;
  for (const line of lines.slice(at + 1)) {
    const c = cells(line); // may be short: blank cells at the end of a line get trimmed
    if (c.length <= Math.max(s, p) || c.every(x => /^:?-+:?$/.test(x))) continue;
    const price = priceIn(c[p]), section = c[s].replace(/^section\s+/i, '').replace(/\s*\(.*\)$/, '');
    if (!price || !section) { skipped++; continue; }
    listings.push({ section, row: (c[r] || '').split(/[\s(]/)[0].toUpperCase(), qty: Number((c[q] || '').match(/\d+/g)?.at(-1)) || 1, price });
  }
  return { listings, skipped };
}

// Text copied from a StubHub event page, or a table. Each listing starts at its section; row, quantity and price follow.
export function parsePasted(text) {
  const lines = String(text).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const table = parseTable(lines);
  if (table) return table;
  const blocks = [];
  for (const line of lines) {
    const m = line.match(/^(?:section|sec\.?)\s*:?\s*([A-Za-z0-9][\w -]*?)(?=\s*(?:[,|·•]|\brow\b|$))/i)
      || line.match(/^((?:chase |north |south )*bridge\s+\w+)(?=\s*(?:[,|·•]|\brow\b|$))/i);
    if (m) blocks.push({ section: m[1].trim(), lines: [line] });
    else if (blocks.length) blocks.at(-1).lines.push(line);
  }
  const listings = [];
  let skipped = 0;
  for (const b of blocks) {
    let row = '', qty = null, price = null, sure = false;
    for (let i = 0; i < b.lines.length; i++) {
      const line = b.lines[i];
      row ||= line.match(/\brow\s*:?\s*([A-Za-z0-9]+)/i)?.[1] || (/bar ?stool/i.test(line) ? 'BS' : '');
      // "2 tickets", "1 - 4 tickets", "1 or 2 tickets": keep the most you could buy
      const q = line.match(/(?:\d+\s*(?:-|–|to|or)\s*)?(\d+)\s*tickets?\b/i);
      if (q && qty == null) qty = Number(q[1]);
      const p = NOT_THE_PRICE.test(line) ? null : priceIn(line);
      if (p == null || sure) continue;
      // A price marked "incl. fees" is the real one. Otherwise the lowest, since a crossed-out price is higher.
      sure = /fees/i.test(line) || /^\W*(incl|including|with)\b.*fees/i.test(b.lines[i + 1] || '');
      price = sure || price == null ? p : Math.min(price, p);
    }
    if (price) listings.push({ section: b.section, row: row.toUpperCase(), qty: qty ?? 1, price });
    else skipped++;
  }
  return { listings, skipped };
}

// ---------- numbers ----------

export function stats(listings) {
  if (!listings.length) return { low: null, median: null, mean: null, count: 0 };
  const p = listings.map(l => l.price).sort((a, b) => a - b), m = p.length >> 1;
  return { low: p[0], median: p.length % 2 ? p[m] : (p[m - 1] + p[m]) / 2,
    mean: Math.round(p.reduce((a, b) => a + b) / p.length * 100) / 100, count: p.length };
}

const numbers = snap => snap.summary
  || { all: snap.complete === 'bridge' ? stats([]) : stats(snap.listings), bridge: stats(snap.listings.filter(bridgeOf)) };
export const summarize = snap => ({ at: snap.at, day: dayOf(snap.at), ...numbers(snap) });

// Keeps the last few checks in full and only the numbers of earlier ones, so the published file stays small.
export const FULL_DAYS = 3;
export const shorten = (history, keep = FULL_DAYS) => history.map((s, i) =>
  i >= history.length - keep || s.summary ? s : { ...s, listings: [], summary: numbers(s) });

// One check per day per source is kept: the latest. A bridge-only check updates just the bridge seats of a fuller one.
export function addSnapshot(history, snap) {
  const same = s => s.source === snap.source && dayOf(s.at) === dayOf(snap.at);
  const old = history.find(same);
  if (old && (old.at > snap.at || (old.at === snap.at && snap.summary && !old.summary))) return history;
  if (snap.complete === 'bridge' && old && old.complete !== 'bridge') {
    snap = old.summary ? { ...old, at: snap.at, summary: { ...old.summary, bridge: numbers(snap).bridge } }
      : { ...snap, complete: old.complete, listings: [...old.listings.filter(l => !bridgeOf(l)), ...snap.listings] };
  }
  return [...history.filter(s => !same(s)), snap].sort((a, b) => a.at - b.at);
}

// The latest check and the one to compare it with: the last from an earlier day, same source.
export function latestPair(history) {
  const next = history.at(-1) || null;
  const prev = next && history.findLast(s => s.source === next.source && dayOf(s.at) < dayOf(next.at));
  return { prev: prev && !prev.summary ? prev : null, next }; // a shortened check has no listings to compare
}

const seatKey = l => `${String(l.section).toLowerCase()}|${String(l.row).toLowerCase()}`;

// What changed. Listings with StubHub ids are matched by id. Pasted ones have none, so they're matched by section and
// row: same quantity first, then closest price. `fresh` or `gone` is null when the checks can't show it.
export function diff(prev, next) {
  if (!prev || !next) return { fresh: null, gone: null, drops: [], rises: [], partSold: [] };
  const left = new Set(prev.listings), pairs = [], unmatched = [];
  const byId = new Map(prev.listings.filter(l => l.id).map(l => [String(l.id), l]));
  const waiting = new Map();
  for (const l of next.listings) {
    const old = l.id && byId.get(String(l.id));
    if (old) { pairs.push([old, l]); left.delete(old); }
    else if (l.id) unmatched.push(l);
    else waiting.set(seatKey(l), [...(waiting.get(seatKey(l)) || []), l]);
  }
  const olds = new Map();
  for (const l of left) if (!l.id) olds.set(seatKey(l), [...(olds.get(seatKey(l)) || []), l]);
  for (const [key, ls] of waiting) {
    const options = [];
    for (const a of olds.get(key) || []) for (const b of ls) options.push([a, b, (a.qty !== b.qty) * 1e7 + Math.abs(a.price - b.price)]);
    const used = new Set();
    for (const [a, b] of options.sort((x, y) => x[2] - y[2])) {
      if (used.has(a) || used.has(b)) continue;
      used.add(a).add(b); left.delete(a); pairs.push([a, b]);
    }
    unmatched.push(...ls.filter(l => !used.has(l)));
  }
  const moved = pairs.map(([a, b]) => ({ ...b, was: a.price, change: b.price - a.price, pct: (b.price - a.price) / a.price }));
  // A seat is new only if the earlier check covered its level, and gone only if the later one does.
  return {
    fresh: prev.complete ? unmatched.filter(l => covers(prev, l)) : null,
    gone: next.complete ? [...left].filter(l => covers(next, l)) : null,
    drops: moved.filter(l => l.change <= -1).sort((a, b) => a.pct - b.pct),
    rises: moved.filter(l => l.change >= 1).sort((a, b) => b.pct - a.pct),
    partSold: pairs.filter(([a, b]) => b.id && b.qty < a.qty).map(([a, b]) => ({ ...b, wasQty: a.qty })),
  };
}

// Cheapest seat, change and count for each level in the latest check.
export function byLevel(prev, next) {
  return LEVEL_ORDER.map(level => {
    const at = snap => stats(snap ? snap.listings.filter(l => levelOf(l) === level) : []), now = at(next), was = at(prev);
    return { level, ...now, move: now.low != null && was.low != null ? now.low - was.low : null };
  }).filter(x => x.count);
}

// Everything a screen needs to know about one game. `lows` is StubHub's own lowest price by day, when the helper
// records it. It then drives the cheapest-seat numbers, and the listings drive the rest.
export function gameView(game, history, lows = []) {
  const { prev, next } = latestPair(history);
  const now = next && summarize(next), before = prev && summarize(prev);
  const change = k => now?.[k].low != null && before?.[k].low != null ? now[k].low - before[k].low : null;
  const changes = diff(prev, next);
  const series = history.filter(s => s.source === next?.source).map(summarize);
  const none = { low: null, median: null, mean: null, count: null };
  const official = lows.at(-1), earlier = official && lows.findLast(x => dayOf(x.at) < dayOf(official.at));
  if (official) {
    const byDay = new Map(series.map(s => [s.day, { ...s, all: { ...s.all, low: null } }]));
    for (const x of lows) {
      const day = dayOf(x.at), s = byDay.get(day) || { at: x.at, day, all: none, bridge: none };
      byDay.set(day, { ...s, all: { ...s.all, low: x.low } });
    }
    series.splice(0, Infinity, ...[...byDay.values()].sort((a, b) => a.day < b.day ? -1 : 1));
  }
  return {
    game, prev, next, now, before, changes, url: official?.url,
    low: official ? official.low : now?.all.low ?? null, lowAt: official?.at ?? now?.at ?? null,
    move: official ? (earlier ? official.low - earlier.low : null) : change('all'), moveSince: official ? earlier?.at : prev?.at,
    bridgeMove: change('bridge'),
    fresh: changes.fresh?.length ?? null,
    series,
  };
}

const BIG = 1e12, last = v => v ?? BIG; // games without prices go last
export const GAME_SORTS = {
  date: ['Game date', (a, b) => a.game.date - b.game.date],
  low: ['Cheapest seat', (a, b) => last(a.low) - last(b.low)],
  bridge: ['Cheapest bridge seat', (a, b) => last(a.now?.bridge.low) - last(b.now?.bridge.low)],
  drop: ['Biggest drop', (a, b) => last(a.move) - last(b.move)],
  rise: ['Biggest rise', (a, b) => (b.move ?? -BIG) - (a.move ?? -BIG)],
  fresh: ['Most new listings', (a, b) => (b.fresh ?? -1) - (a.fresh ?? -1)],
  opponent: ['Opponent', (a, b) => a.game.opponent.localeCompare(b.game.opponent)],
};
