import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_SORTS, addSnapshot, bridgeOf, byLevel, dayOf, diff, gameView, isBarStool, latestPair, levelOf, parsePasted, shorten, stats } from '../app/knicks-tickets/core.js';
import { homeGames } from '../app/knicks-tickets/schedule.js';
import { matchLows, mergeLows } from '../app/knicks-tickets/lows.js';

const day = n => Date.parse(`2026-12-${n}T15:00:00Z`);
const snap = (n, listings, more = {}) => ({ gameId: '1', at: day(n), source: 'a', complete: true, listings, ...more });
const L = (section, row, qty, price, id) => ({ section, row, qty, price, ...(id && { id }) });

test('bridge seats are 310-316 and 324-328 only', () => {
  assert.equal(bridgeOf(L('310', '1', 2, 1)), 'north');
  assert.equal(bridgeOf(L('Chase Bridge 325', '1', 2, 1)), 'south');
  assert.equal(bridgeOf(L('Bridge', '1', 2, 1)), 'bridge');
  for (const s of ['210', '103', '415', 'Suite 312', '1310', '318', '320', '322', '329']) assert.equal(bridgeOf(L(s, '1', 2, 1)), null, s);
  assert.ok(isBarStool(L('311', 'BS1', 2, 1)));
  assert.ok(!isBarStool(L('311', '2', 2, 1)));
});

test('reads pasted listings', () => {
  const { listings, skipped } = parsePasted(`Utah Jazz at New York Knicks\nPrices from $40\nSection 310\nRow 2\n2 tickets together\nSave $30\n$250\n$219\nincl. fees\n
Section 211 | Row 14\n1 - 4 tickets\nUS$1,120.50 incl. fees\nSection 102\nRow 5\nSold out\nChase Bridge 325\nBar stool seating\n1 ticket\n$180`);
  assert.deepEqual(listings, [L('310', '2', 2, 219), L('211', '14', 4, 1120.5), L('Chase Bridge 325', 'BS', 1, 180)]);
  assert.equal(skipped, 1);
  assert.deepEqual(parsePasted('nothing here').listings, []);
});

test('matches by id', () => {
  const d = diff(snap(22, [L('310', '1', 4, 200, 'a'), L('311', '1', 2, 300, 'b'), L('312', '1', 2, 90, 'c')]),
    snap(23, [L('310', '1', 2, 180, 'a'), L('311', '1', 2, 330, 'b'), L('312', '1', 2, 90, 'z')]));
  assert.deepEqual(d.drops.map(l => [l.id, l.was, l.change]), [['a', 200, -20]]);
  assert.deepEqual(d.rises.map(l => l.id), ['b']);
  assert.deepEqual(d.fresh.map(l => l.id), ['z']);
  assert.deepEqual(d.gone.map(l => l.id), ['c']);
  assert.deepEqual(d.partSold.map(l => l.wasQty), [4]);
});

test('matches pasted listings by seat, each one once', () => {
  const d = diff(snap(22, [L('310', '1', 2, 200), L('310', '1', 2, 300), L('310', '2', 2, 150)]),
    snap(23, [L('310', '1', 2, 290), L('310', '1', 2, 200), L('310', '1', 2, 210)]));
  assert.deepEqual(d.drops.map(l => [l.was, l.price]), [[300, 290]]);
  assert.deepEqual(d.fresh.map(l => l.price), [210]);
  assert.deepEqual(d.gone.map(l => l.row), ['2']);
});

test('partial checks never claim new or gone listings', () => {
  const full = snap(22, [L('310', '1', 2, 200)]), part = snap(23, [L('311', '1', 2, 200)], { complete: false });
  assert.equal(diff(full, part).gone, null);
  assert.equal(diff(full, part).fresh.length, 1);
  assert.equal(diff({ ...full, complete: false }, part).fresh, null);
  assert.equal(diff(null, full).fresh, null);
});

test('history keeps the latest check per New York day', () => {
  assert.equal(dayOf('2026-12-24T03:00:00Z'), '2026-12-23');
  let h = addSnapshot([], snap(22, []));
  h = addSnapshot(h, snap(23, [], { at: day(23) }));
  h = addSnapshot(h, snap(23, [L('1', '1', 1, 5)], { at: day(23) + 36e5 }));
  h = addSnapshot(h, snap(23, [], { at: day(23) - 36e5 }));
  assert.equal(h.length, 2);
  assert.equal(h[1].listings.length, 1);
  assert.equal(latestPair(h).prev.at, day(22));
  assert.equal(latestPair([snap(22, [], { source: 'b' }), snap(23, [])]).prev, null);
});

test('stats, and games without prices sort last', () => {
  assert.deepEqual(stats([L('1', '1', 1, 10), L('1', '1', 1, 20), L('1', '1', 1, 70)]), { low: 10, median: 20, mean: 33.33, count: 3 });
  assert.deepEqual(stats([L('1', '1', 1, 10), L('1', '1', 1, 30)]), { low: 10, median: 20, mean: 20, count: 2 });
  const g = (id, opponent) => ({ id, opponent, date: Number(id) });
  const up = gameView(g('1', 'B'), [snap(22, [L('310', '1', 2, 100)]), snap(23, [L('310', '1', 2, 150)])]);
  const down = gameView(g('2', 'A'), [snap(22, [L('210', '1', 2, 100)]), snap(23, [L('210', '1', 2, 80)])]);
  const none = gameView(g('3', 'C'), []), none2 = gameView(g('4', 'D'), []);
  const order = k => [none, up, none2, down].sort(GAME_SORTS[k][1]).map(v => v.game.id).join('');
  assert.equal(order('low'), '2134'); assert.equal(order('drop'), '2134'); assert.equal(order('rise'), '1234');
  assert.equal(order('bridge')[0], '1'); assert.equal(order('opponent'), '2134');
});

test('keeps only home games at the Garden', () => {
  const ev = (id, home, venue, neutralSite = false) => ({ id, date: '2026-12-25T17:00Z', competitions: [{ neutralSite, venue: { fullName: venue },
    competitors: [{ homeAway: 'home', team: { abbreviation: home } }, { homeAway: 'away', team: { abbreviation: 'X', displayName: 'X Y', shortDisplayName: 'Y' } }] }] });
  const msg = 'Madison Square Garden';
  assert.deepEqual(homeGames({ events: [ev('1', 'NY', msg), ev('2', 'BOS', 'TD Garden'), ev('3', 'NY', 'Paris', true)] }).map(g => g.id), ['1']);
});

test("StubHub's lowest prices: matching, one a day, and next to listings", () => {
  const date = Date.parse('2026-12-28T00:00:00Z');
  const ev = (name, start_date, amount, venue = 'Madison Square Garden', currency_code = 'USD') => ({ name, start_date, min_ticket_price: { amount, currency_code }, _embedded: { venue: { name: venue } } });
  const good = ev('Brooklyn Nets at New York Knicks', '2026-12-27T19:00:00-05:00', 88);
  const found = matchLows([{ id: 'g', date }, { id: 'h', date: date + 9e8 }], [ev('Knicks Parking', good.start_date, 9), ev('New York Knicks', good.start_date, 5, 'Barclays Center'),
    ev('New York Knicks', '2026-12-25T19:00:00-05:00', 5), good], day(23));
  assert.deepEqual(Object.keys(found), ['g']);
  let lows = mergeLows({ g: [{ at: day(22), low: 100 }, { at: day(23) - 36e5, low: 95 }] }, found).g;
  assert.deepEqual(lows.map(x => x.low), [100, 88]);
  const v = gameView({ id: 'g' }, [snap(22, [L('310', '1', 2, 150)])], lows);
  assert.deepEqual([v.low, v.move, v.now.bridge.low], [88, -12, 150]);
  assert.deepEqual(v.series.map(s => [s.all.low, s.bridge.low]), [[100, 150], [88, null]]);
  assert.equal(gameView({ id: 'g' }, [], lows).low, 88);
});

test('bridge-only checks', () => {
  const full = snap(22, [L('310', '1', 2, 200), L('311', '1', 2, 210), L('210', '1', 2, 90)]);
  const bridge = snap(23, [L('310', '1', 2, 180), L('325', '1', 2, 220)], { complete: 'bridge' });
  const v = gameView({ id: '1' }, [full, bridge]);
  assert.deepEqual([v.low, v.now.bridge.low, v.bridgeMove, v.move], [null, 180, -20, null]);
  assert.deepEqual([v.changes.fresh.map(l => l.section), v.changes.gone.map(l => l.section)], [['325'], ['311']]);
  assert.deepEqual(diff(bridge, snap(24, [L('325', '1', 2, 220), L('101', '1', 2, 900)])).fresh, []);
  const same = addSnapshot([full], { ...bridge, at: day(22) + 1 });
  assert.equal(same.length, 1);
  assert.equal(same[0].complete, true);
  assert.deepEqual(same[0].listings.map(l => l.section), ['210', '310', '325']);
});

test('reads a table of listings', () => {
  const rows = [L('316', 'BS3', 2, 403), L('310', 'BS3', 3, 423), L('328', '1', 2, 1577), L('313WC', '2', 8, 659)];
  const tabs = 'Section\tRow\tTickets\tPrice\n316\tBS3\t2\t$403\n310\tBS3\t1–3\t$423\n328\t1 (seats 11–12)\t2\t$1,577\n313WC (wheelchair accessible)\t2\t1–8\t$659';
  assert.deepEqual(parsePasted(tabs), { listings: rows, skipped: 0 });
  const md = tabs.split('\n').map(s => `| ${s.replaceAll('\t', ' | ')} |`);
  md.splice(1, 0, '|---|---|---|---|');
  assert.deepEqual(parsePasted(`Here they are:\n${md.join('\n')}\nPrices include fees.`), { listings: rows, skipped: 0 });
  assert.ok(rows.every(bridgeOf));
});

test('keeps table rows whose last cells are blank', () => {
  const text = 'Section\tRow\tTickets\tPrice\tArea\tSeats\tNotes\n312\t1\t2\t$447\tBridge\t\t\n318\t2\t2\t$360\tWest Balcony\t17–18\t\n420\t\t2\t$300\t400 Level\t\tNo row listed';
  assert.deepEqual(parsePasted(text), { listings: [L('312', '1', 2, 447), L('318', '2', 2, 360), L('420', '', 2, 300)], skipped: 0 });
});

test('checks that cover some levels', () => {
  assert.deepEqual(['103WC', '212', '313WC', '418', '318', '8', '12D', 'MC66', '1310'].map(s => levelOf(L(s, '1', 2, 1))), ['100', '200', 'bridge', '400', 'other', 'other', 'other', 'other', 'other']);
  const levels = ['100', 'bridge', '400'];
  const a = snap(22, [L('101', '1', 2, 500), L('310', '1', 2, 400), L('410', '1', 2, 300)], { complete: levels });
  const b = snap(23, [L('102', '1', 2, 520), L('310', '1', 2, 390), L('411', '1', 2, 280), L('211', '1', 2, 350)], { complete: true });
  const d = diff(a, b);
  assert.deepEqual([d.fresh, d.gone].map(x => x.map(l => l.section)), [['102', '411'], ['101', '410']]);
  assert.deepEqual(diff(b, { ...a, at: day(24) }).gone.map(l => l.section), ['102', '411']);
  assert.deepEqual(byLevel(a, b).map(x => [x.level, x.low, x.move]), [['100', 520, 20], ['200', 350, null], ['bridge', 390, -10], ['400', 280, -20]]);
  const bridge = addSnapshot([a], snap(22, [L('311', '1', 2, 410)], { complete: 'bridge', at: a.at + 1 }))[0];
  assert.deepEqual([bridge.complete, bridge.listings.map(l => l.section)], [levels, ['101', '410', '311']]);
});

test('older checks are shortened to their numbers, and the app shows the same thing', () => {
  const levels = ['100', 'bridge', '400'], at = n => snap(n, [L('101', '1', 2, 500 + n), L('310', '1', 2, 400 + n), L('410', '1', 2, 300 + n)], { complete: levels });
  const full = [20, 21, 22, 23, 24].map(at), short = shorten(full);
  assert.deepEqual(short.map(s => s.listings.length), [0, 0, 3, 3, 3]);
  assert.deepEqual(shorten(short), short);
  assert.deepEqual(gameView({ id: '1' }, short), gameView({ id: '1' }, full));
  // Nothing to compare with, so it can't claim every seat is new.
  assert.equal(gameView({ id: '1' }, shorten(full, 1)).fresh, null);
  // Loading the published file never replaces a full copy on the device, but a new check replaces a shortened one.
  assert.equal(addSnapshot(full, short[0])[0].listings.length, 3);
  assert.equal(addSnapshot(short, full[0])[0].listings.length, 3);
  const fixed = addSnapshot(short, snap(20, [L('311', '1', 2, 99)], { complete: 'bridge', at: day(20) + 1 }))[0];
  assert.deepEqual([fixed.summary.all.low, fixed.summary.bridge.low], [320, 99]);
});
