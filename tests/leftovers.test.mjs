import test from 'node:test';
import assert from 'node:assert/strict';
import { LEAGUES, parseEvent, facts, rank, dayKey, loadDay } from '../app/leftovers/feed.js';
import { bigPlay, describe } from '../app/leftovers/plays.js';
import { needed } from '../server/check-leftovers.mjs';
import { CLASSICS, classicSegment, classicLines } from '../app/leftovers/classics.js';
import { writeEdition, keptLines, arrange, allLines, clipId } from '../app/leftovers/script.js';

const L = id => LEAGUES.find(l => l.id === id) || { ncaam: { id: 'ncaam', name: 'College hoops', sport: 'basketball', weight: 10 }, nhl: { id: 'nhl', name: 'NHL', sport: 'hockey' }, mlb: { id: 'mlb', name: 'MLB', sport: 'baseball' } }[id];
const team = (homeAway, id, name, score, lines, extra = {}) => ({
  homeAway, score: String(score), linescores: lines.map(value => ({ value })),
  team: { id, name, location: 'City', displayName: `City ${name}`, abbreviation: name.slice(0, 3).toUpperCase(), color: '112233' }, ...extra,
});
const pts = (n, v, name = 'points') => ({ leaders: [{ name, leaders: [{ value: v, athlete: { displayName: n } }] }] });
const event = (id, home, away, type = {}, comp = {}) => ({
  id, date: '2026-12-26T23:00Z', status: { type: { completed: true, state: 'post', name: 'STATUS_FINAL', shortDetail: 'Final', ...type } },
  competitions: [{ competitors: [home, away], ...comp }],
});
const nba = parseEvent(event('1', team('home', '1', 'Owls', 100, [20, 20, 30, 30], pts('Ann Ace', 31)), team('away', '2', 'Foxes', 97, [30, 25, 22, 20], pts('Bo Bee', 1))), L('nba'));
const writeShow = (games, { lead = 5 } = {}) => arrange(writeEdition(games, '2026-12-26'), games, lead);
const text = show => show.flatMap(s => s.beats).map(b => b.text).join('\n');

test('works out the comeback and best period from the line score', () => {
  const f = facts(nba);
  assert.equal(f.win.short, 'Owls');
  assert.deepEqual(f.comeback, { down: 15, after: 2 });
  assert.equal(f.big.period, 4);
  assert.ok(f.close);
});

test('spoken facts match the game', () => {
  const t = text(writeShow([nba]));
  assert.match(t, /edge the Foxes, 100 to 97/);
  assert.match(t, /losing by 15 after the second quarter/);
  assert.match(t, /Ann Ace led the way with 31 points! Bo Bee had 1 point for the Foxes/);
});

test('a line score that does not add up is not used', () => {
  const g = parseEvent(event('2', team('home', '1', 'Owls', 99, [1, 1, 1, 1]), team('away', '2', 'Foxes', 80, [9, 9, 9, 9])), L('nba'));
  assert.equal(facts(g).comeback, null);
  assert.equal(facts(g).big, null);
});

test('shootouts are not called overtime, and ties have no winner', () => {
  const so = parseEvent(event('3', team('home', '1', 'Owls', 3, [1, 1, 0, 0, 1]), team('away', '2', 'Foxes', 2, [1, 1, 0, 0, 0]), { shortDetail: 'Final/SO' }), L('nhl'));
    assert.equal(facts(so).ot, false);
  const tie = parseEvent(event('4', team('home', '1', 'Owls', 20, [5, 5, 5, 5]), team('away', '2', 'Foxes', 20, [5, 5, 5, 5])), L('nfl'));
  assert.match(text(writeShow([tie])), /ends in a tie, 20 to 20/);
});

test('unfinished and postponed games stay off the air', () => {
  const a = team('home', '1', 'Owls', 3, []), b = team('away', '2', 'Foxes', 2, []);
  assert.equal(parseEvent(event('5', a, b, { completed: false, state: 'in' }), L('nba')), null);
  assert.equal(parseEvent(event('6', a, b, { name: 'STATUS_POSTPONED' }), L('mlb')), null);
});

test('favorites lead, and every game is covered once', () => {
  const dull = parseEvent(event('7', team('home', '8', 'Newts', 90, [20, 20, 20, 30]), team('away', '9', 'Yaks', 80, [20, 20, 20, 20])), L('nba'));
  assert.equal(rank([nba, dull])[0], nba);
  assert.equal(rank([nba, dull], ['nba:8'])[0], dull);
  const t = text(writeShow([nba, dull], { lead: 1 }));
  assert.match(t, /Zoomies time![\s\S]*The Newts 90, the Yaks 80\./);
});

test('one failing league does not lose the others', async () => {
  const r = await loadDay('2026-12-26', ['nba', 'nfl'], async u => {
    if (u.includes('football')) throw new Error('down');
    return { ok: true, json: async () => ({ events: [event('1', team('home', '1', 'Owls', 5, []), team('away', '2', 'Foxes', 4, []))] }) };
  });
  assert.equal(r.games.length, 1);
  assert.deepEqual(r.failed, ['NFL']);
});

test('last night crosses month and year ends', () => assert.equal(dayKey(1, new Date(2027, 0, 1, 7)), '2026-12-31'));

test('any viewer order only uses lines that were recorded', () => {
  const games = [1, 2, 3, 4, 5, 6, 7].map(i => ({ ...nba, id: `nba:${i}` }));
  const e = writeEdition(games, '2026-12-26'), have = new Set(allLines(e).map(b => clipId(b.who, b.text)));
  for (const lead of [3, 5, 12]) for (const b of arrange(e, [...games].reverse(), lead).flatMap(s => s.beats)) assert.ok(b.tape || have.has(clipId(b.who, b.text)));
});

test('the highlight clip rolls before the score is given away', () => {
  const beats = writeShow([{ ...nba, videoId: '5' }])[1].beats;
  assert.ok(beats.findIndex(b => b.tape) < beats.findIndex(b => /100 to 97/.test(b.text)));
  assert.ok(!writeShow([nba])[1].beats.some(b => b.tape));
});

const shot = (text, homeScore, awayScore, id, number, displayValue, scoreValue = 2) => ({ text, homeScore, awayScore, scoringPlay: true, scoreValue, team: { id }, period: { number }, clock: { displayValue } });
test('the big play is the one that put the winner ahead for good', () => {
  const plays = [shot('Bo Bee makes layup', 95, 97, '2', 4, '1:10'), shot('Ann Ace makes 26-foot three point jumper (Cy Dee assists)', 98, 97, '1', 4, '18.9', 3), shot('Ann Ace makes free throw 1 of 2', 100, 97, '1', 4, '2.0', 1)];
  const play = bigPlay({ plays }, nba);
  assert.deepEqual(play, { who: 'Ann Ace', what: 'hit a three-pointer from 26 feet', when: 'With 18 seconds left in the fourth quarter', lead: true });
  assert.match(text(writeShow([{ ...nba, play }])), /Ann Ace hit a three-pointer from 26 feet! That put the Owls ahead for good!/);
  assert.equal(bigPlay({ plays: plays.slice(0, 2) }, nba), null, 'log that stops short of the final is ignored');
});

test('plays are described only when understood', () => {
  assert.equal(describe({ text: 'Al Fox 14 Yd pass from Vi Oak (Ed Elm Kick)' }, 'football').what, 'caught a 14-yard touchdown pass from Vi Oak');
  assert.equal(describe({ text: 'Al Fox 37 Yd Field Goal  ' }, 'football').what, 'kicked a 37-yard field goal');
  assert.equal(describe({ text: 'Team Safety' }, 'football'), null);
});

test('only the NBA and NFL are covered', () => assert.deepEqual(LEAGUES.map(l => l.id).sort(), ['nba', 'nfl']));

test('every classic has a story, a clip and a recorded joke', () => {
  const have = new Set(classicLines().map(b => clipId(b.who, b.text))), ids = new Set();
  for (const [team, t] of Object.entries(CLASSICS)) for (const c of t.clips) {
    assert.match(c.yt, /^[\w-]{11}$/); assert.ok(!ids.has(c.yt)); ids.add(c.yt);
    const beats = classicSegment(team, c).beats;
    assert.ok(beats[1].tape); for (const b of [beats[0], beats[2]]) assert.ok(have.has(clipId(b.who, b.text)));
  }
});

test('the morning job records a new night once, and again only when more clips arrive', () => {
  const day = '2026-12-27', a = { ...nba, videoId: '1' }, b = { ...nba, id: 'nba:2', videoId: null };
  const now = games => ({ games, failed: [], pending: 0 }), live = games => ({ day, games, clips: ['x'] });
  assert.equal(needed(null, day, now([a])), true);
  assert.equal(needed({ ...live([a]), day: '2026-12-26' }, day, now([a])), true);
  assert.equal(needed(live([a, b]), day, now([a, b])), false);
  assert.equal(needed(live([a, b]), day, now([a, { ...b, videoId: '2' }])), true);
  assert.equal(needed(null, day, { ...now([a]), pending: 1 }), false);
});

test('reusable lines cover the fixed parts of any show, and never name a player', () => {
  const kept = new Set(keptLines().map(b => clipId(b.who, b.text)));
  const e = writeEdition([], 'any night');
  for (const b of [...e.open.beats, e.rapidOpen, ...e.quips, ...e.close.beats]) assert.ok(kept.has(clipId(b.who, b.text)));
  for (const b of keptLines()) assert.doesNotMatch(b.text, /undefined|\u0000/);
});
