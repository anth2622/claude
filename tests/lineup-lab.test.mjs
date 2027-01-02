// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, buildLineups } from '../app/lineup-lab/solver.js';
import { mergeInjuries, normStatus, project } from '../app/lineup-lab/project.js';
import { forecastTeam } from '../app/lineup-lab/model.js';
import { readNote } from '../app/lineup-lab/news.js';
import { gamesFromLog } from '../app/lineup-lab/scoring.js';
import { findByName, matchTeams, parseLines, teamOnEspn } from '../app/lineup-lab/sources.js';
import { easternTime, slateFromFile } from '../app/lineup-lab/salary-file.js';
import { gradeRecord, isDue, makeRecord, summarize, trackingProblems, waitingFor } from '../app/lineup-lab/record.js';

let seed = 7;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
const points = l => l.reduce((s, x) => s + x.points, 0);

function bruteForce(p) {
  let best = -Infinity;
  const used = new Set(), team = [], game = [];
  const walk = (i, cost, pts) => {
    if (i === p.order.length) {
      if (new Set(team).size >= p.minTeams && new Set(game).size >= p.minGames
        && p.players.every(x => !x.locked || used.has(x))) best = Math.max(best, pts);
      return;
    }
    for (const x of p.players) {
      const o = !used.has(x) && x.options.find(q => q.slot === p.order[i]);
      if (!o || cost + o.salary > p.cap) continue;
      used.add(x); team.push(x.team); game.push(x.game);
      walk(i + 1, cost + o.salary, pts + o.points);
      used.delete(x); team.pop(); game.pop();
    }
  };
  walk(0, 0, 0);
  return best;
}

function randomProblem(captain) {
  const slots = captain ? [{ name: 'CPT', count: 1 }, { name: 'UTIL', count: 3 }]
    : [{ name: 'A', count: 2 }, { name: 'B', count: 1 }, { name: 'UTIL', count: 1 }];
  const players = Array.from({ length: 12 }, (_, id) => {
    const salary = 200 * (15 + rnd(30)), pts = 5 + rnd(40);
    const slotsFor = captain ? [0, 1] : [[0, 2], [1, 2], [0, 1, 2]][rnd(3)];
    // Skewed so the best players share a team, which forces the team/game rules to matter.
    const team = pts > 25 ? 'X' : 'XYZ'[rnd(3)];
    return { id, team, game: team === 'Z' ? 2 : 1, start: '2026-01-0' + (1 + rnd(3)), locked: rnd(15) === 0,
      options: slotsFor.map(slot => { const k = captain && slot === 0 ? 1.5 : 1; return { slot, salary: salary * k, points: pts * k }; }) };
  });
  return { cap: 24000, slots, order: slots.flatMap((s, i) => Array(s.count).fill(i)), minTeams: 2 + rnd(2), minGames: 1 + rnd(2), players };
}

test('solver matches brute force and respects every rule', () => {
  let solved = 0;
  for (let i = 0; i < 300; i++) {
    const p = randomProblem(i % 2);
    const want = bruteForce(p), got = solve(p);
    if (want === -Infinity) { assert.equal(got, null); continue; }
    solved++;
    assert.ok(got, `case ${i}: a lineup exists`);
    assert.ok(Math.abs(points(got) - want) < 1e-3, `case ${i}: ${points(got)} vs ${want}`);
    assert.deepEqual(got.map(x => x.slot), p.order);
    assert.ok(got.reduce((s, x) => s + x.salary, 0) <= p.cap);
    assert.equal(new Set(got.map(x => x.player.id)).size, p.order.length);
  }
  assert.ok(solved > 100);
});

test('extra lineups are all different', () => {
  const p = { ...randomProblem(false), minTeams: 1, minGames: 1 };
  p.players.forEach(x => { x.locked = false; });
  const all = buildLineups(p, 5);
  assert.ok(all.length > 1);
  assert.equal(new Set(all.map(l => l.map(x => x.id).sort().join())).size, all.length);
});

const player = (id, name, team, extra = {}) => ({ id, name, team, opp: 'BOS', pos: 'PG', start: '2026-12-24T00:30:00Z',
  dkStatus: '', fppg: 30, salary: 6000, confirmedStart: null, options: [], ...extra });

test('statuses from both sources', () => {
  assert.deepEqual(['None', 'Q', 'DTD', 'IR', 'Injured Reserve', 'Doubtful', 'Active', '15-Day-IL'].map(normStatus),
    ['', 'Q', 'Q', 'OUT', 'OUT', 'D', '', 'OUT']);
});

test('injury merge keeps the worse status, matches odd names, and honors return dates', () => {
  const ps = [player(1, 'Luka Dončić', 'LAL'), player(2, 'Tim Hardaway Jr.', 'NYK'), player(3, 'Jalen Green', 'PHO', { dkStatus: 'OUT' }), player(4, 'Same Name', 'BOS')];
  mergeInjuries('NBA', ps, [
    { name: 'Luka Doncic', team: 'LAL', status: 'Out', returns: '2027-01-10' },
    { name: 'Tim Hardaway', team: 'NY', status: 'Out', returns: '2026-12-23' },
    { name: 'Jalen Green', team: 'PHX', status: 'Day-To-Day' },
    { name: 'Same Name', team: 'MIA', status: 'Out' }]);
  assert.deepEqual(ps.map(p => p.status), ['OUT', 'Q', 'OUT', '']);
  assert.match(ps[0].statusConflict, /ESPN: out/);
});

test('teammates gain more when a regular is newly out than when he has been out a while', () => {
  const run = starPlayed => {
    const ps = Array.from({ length: 8 }, (_, i) => player(i, `P ${i}`, 'LAL', { salary: 4000 + 500 * i }));
    ps[0].dkStatus = 'OUT';
    mergeInjuries('NBA', ps, []);
    const logs = Object.fromEntries(ps.map(p => [p.id, Array.from({ length: 12 }, (_, g) => ({ event: g, date: 100 - g, team: 'LAL', pts: 30, min: 30 }))]));
    if (!starPlayed) logs[0] = logs[0].slice(5);
    project({ sport: 'NBA', players: ps }, { logs });
    return ps;
  };
  const fresh = run(true), old = run(false);
  assert.equal(fresh[0].proj, 0);
  assert.ok(fresh[3].proj > old[3].proj + 0.5, `${fresh[3].proj} vs ${old[3].proj}`);
});

test('only one QB per team is projected, and the backup steps in when the starter is out', () => {
  const run = dkStatus => {
    const ps = [player(1, 'Star Ter', 'KC', { pos: 'QB', salary: 7000, dkStatus }), player(2, 'Back Up', 'KC', { pos: 'QB', salary: 4500, fppg: 12 })];
    mergeInjuries('NFL', ps, []);
    return project({ sport: 'NFL', players: ps }).players.map(p => p.proj > 0);
  };
  assert.deepEqual(run(''), [true, false]);
  assert.deepEqual(run('OUT'), [false, true]);
});

test('NBA log scoring: triple-double, and did-not-plays dropped', () => {
  const names = ['minutes', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'totalRebounds', 'assists', 'blocks', 'steals', 'turnovers', 'points'];
  const now = Date.parse('2026-12-22');
  const log = { names, events: { a: { gameDate: '2026-12-20' }, b: { gameDate: '2026-12-18' } }, seasonTypes: [{ displayName: '2026-27 Regular Season',
    categories: [{ type: 'event', events: [{ eventId: 'a', stats: ['35', '2-5', '10', '10', '1', '1', '2', '20'] }, { eventId: 'b', stats: ['0', '0-0', '0', '0', '0', '0', '0', '0'] }] }] }] };
  // 20 + 1 + 12.5 + 15 + 2 + 2 - 1 + 1.5 + 3
  assert.deepEqual(gamesFromLog('NBA', log, now).map(g => g.pts), [56]);
});

test('implied totals: the favorite gets more', () => {
  const l = parseLines({ events: [{ competitions: [{ odds: [{ overUnder: 217.5, spread: -9.5 }], competitors: [
    { homeAway: 'home', team: { abbreviation: 'BOS' } }, { homeAway: 'away', team: { abbreviation: 'POR' } }] }] }] });
  assert.deepEqual([l.BOS.implied, l.POR.implied], [113.5, 104]);
});

test('hockey lines use the moneyline, not the fixed 1.5 spread', () => {
  const l = parseLines({ events: [{ competitions: [{ odds: [{ overUnder: 6, spread: -1.5, moneyline: { home: { close: { odds: '-150' } }, away: { close: { odds: '+130' } } } }],
    competitors: [{ homeAway: 'home', team: { abbreviation: 'NJ' } }, { homeAway: 'away', team: { abbreviation: 'NYR' } }] }] }] }, true);
  assert.ok(l.NJ.implied > 3.1 && l.NJ.implied < 3.5, String(l.NJ.implied));
  assert.ok(Math.abs(l.NJ.implied + l.NYR.implied - 6) < 1e-9);
});

test('nickname lookup only when exactly one player fits', () => {
  assert.equal(findByName({ 'alex sarr': 1, 'bub carrington': 2 }, 'Alexandre Sarr'), 1);
  assert.equal(findByName({ 'jalen williams': 1, 'jaylin williams': 2 }, 'Jay Williams'), undefined);
});

test('salary file: captain and flex rows become one player, times are Eastern', () => {
  const head = '\uFEFFPosition,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status,Starting';
  const row = (n, t, id, spot, sal) => `PG,${n} (${id}),${n},${id},${spot},${sal},DAL@GSW 12/22/2026 10:30PM ET,${t},30,Q,`;
  const s = slateFromFile([head, row('A B', 'DAL', 1, 'CPT', 9000), row('A B', 'DAL', 2, 'UTIL', 6000)].join('\r\n'));
  assert.equal(s.players.length, 1);
  assert.deepEqual([s.sport, s.type, s.players[0].opp, s.players[0].salary, s.players[0].start], ['NBA', 'Showdown', 'GSW', 6000, '2026-12-23T03:30:00.000Z']);
  assert.deepEqual(s.players[0].options.map(o => o.draftableId), [1, 2]);
  assert.equal(easternTime('7/4/2026 01:05PM ET'), '2026-07-04T17:05:00.000Z');
  assert.throws(() => slateFromFile('a,b\n1,2'), /salary file/);
});

const HOUR = 36e5;
function sampleRecord() {
  const start = '2026-12-24T00:30:00Z';
  const p = (id, model, fppg, extra = {}) => ({ id, espnId: `e${id}`, name: `N${id}`, pos: 'PG', team: id % 2 ? 'A' : 'B', game: 'g', start, model, fppg, options: [{ slot: 0, salary: 5000 }, { slot: 1, salary: 7500 }], ...extra });
  const slate = { id: 9, sport: 'NBA', label: 'Main', type: 'Classic', start, slots: [{ mult: 1 }, { mult: 1.5 }], players: [p(1, 30, 20), p(2, 25, 28), p(3, 20, 22), p(4, 0, 40)] };
  return { slate, rec: makeRecord(slate, { model: [{ id: 1, slot: 1 }, { id: 2, slot: 0 }], average: [{ id: 2, slot: 1 }, { id: 3, slot: 0 }] }, 0) };
}

test('track record: grades lineups, counts a player who sat as zero, skips ruled-out players', () => {
  const { slate, rec } = sampleRecord(), t = Date.parse(slate.start), on = pts => [{ event: 1, date: t, pts }], finals = new Set(['1']);
  assert.ok(!isDue(rec, t + HOUR) && isDue(rec, t + 3 * HOUR));
  assert.equal(gradeRecord(rec, {}, finals, t + 9 * HOUR), null, 'waits when no results are posted');
  assert.equal(gradeRecord(rec, { e1: on(4), e2: on(1), e3: on(2) }, new Set(), t + 3 * HOUR), null, 'ignores a game still being played');
  assert.deepEqual([-1, 1, 3].map(h => waitingFor(rec, t + h * HOUR)), ['Not started', 'Games in progress', 'Waiting for final results']);
  const g = gradeRecord(rec, { e1: on(40), e2: on(10), e3: [{ event: 0, date: t - 48 * HOUR, pts: 50 }] }, finals, t + 9 * HOUR);
  assert.deepEqual(g.lineup, { expected: 70, model: 70, average: 15 });
  assert.deepEqual(g.players.map(p => p.actual), [40, 10, 0]);
  const s = summarize([g, { ...g, id: 10 }], 'NBA');
  assert.deepEqual([s.players, s.lineups, s.wins, s.verdict], [3, 2, 2, 'early']);
  assert.ok(Math.abs(s.missModel - (10 + 15 + 20) / 3) < 1e-9);
});

test('track record: a postponed game is dropped, not scored as zeros', () => {
  const { slate, rec } = sampleRecord();
  const g = gradeRecord(rec, {}, new Set(), Date.parse(slate.start) + 80 * HOUR);
  assert.equal(g.lineup, null);
  assert.equal(g.players.length, 0);
});

test('track record: a verdict needs enough nights and a consistent gap', () => {
  const nights = (n, gap) => Array.from({ length: n }, (_, i) => ({ graded: true, sport: 'NBA', players: [
    { key: `k${i}`, night: new Date(Date.UTC(2026, 0, 1 + i, 1)).toISOString(), proj: 30, avg: 30 + gap(i), actual: 30 }] }));
  assert.equal(summarize(nights(9, () => 2), 'NBA').verdict, 'early');
  assert.equal(summarize(nights(12, i => 2 + i % 3), 'NBA').verdict, 'better');
  const mixed = nights(12, i => 3); mixed.forEach((r, i) => { if (i % 2) r.players[0] = { ...r.players[0], proj: 33, avg: 30 }; });
  assert.equal(summarize(mixed, 'NBA').verdict, 'same');
});

test('track record: both lineups are built from the same available players', () => {
  const { slate } = sampleRecord();
  const p = trackingProblems({ ...slate, cap: 1, order: [], minGames: 1, minTeams: 1 }, 0);
  assert.deepEqual(p.model.players.map(x => x.id), [1, 2, 3]);
  assert.deepEqual(p.average.players.map(x => x.options[1].points), [30, 42, 33]);
});

test('injury notes: real ESPN wording', () => {
  const wed = '2026-12-24T00:30:00Z', at = '2026-12-22T21:02:00Z'; // Wednesday night game
  const read = (n, start = wed) => readNote(n, at, start).status;
  assert.equal(read("Queta (right knee contusion) is listed as probable for Wednesday's game against Portland, per Taylor Snow."), '');
  assert.equal(read("James (back) won't play in Wednesday's game against the Rockets."), 'OUT');
  assert.equal(read("Smith (knee) has been ruled out for Tuesday's game against the Suns."), null, "another day's game");
  assert.equal(read("De Larrea (knee) is probable for Tuesday's game against the Warriors."), 'Q');
  assert.equal(read("Hicks (toe) isn't expected to play on Wednesday."), 'D');
  assert.equal(read('Head coach Dan Campbell said Tuesday that Pacheco (ankle) is uncertain to be available.'), null);
  assert.equal(read("Coach X said Tuesday that Jones won't play Wednesday."), 'OUT');
  assert.ok(readNote("Jones will be on a minutes restriction Wednesday.", at, wed).limited);
  assert.ok(!readNote("Jones won't be on a minutes restriction Wednesday.", at, wed).limited);
  const thu = readNote("Nick Sirianni said Tuesday in his appearance on SportsRadio 94WIP that McKee will start at quarterback in Thursday's game versus the Texans", at, '2026-12-25T01:15:00Z');
  assert.deepEqual([thu.startsQb, thu.status], [true, null]);
});

test('a QB named the starter beats a pricier teammate', () => {
  const ps = [player(1, 'Star Ter', 'PHI', { pos: 'QB', salary: 6500, fppg: 20 }), player(2, 'Back Up', 'PHI', { pos: 'QB', salary: 4500, fppg: 3 })];
  mergeInjuries('NFL', ps, [{ name: 'Back Up', team: 'PHI', status: 'Active', updated: '2026-12-23T12:00:00Z', note: 'Up will start at quarterback in Wednesday\'s game.' }]);
  project({ sport: 'NFL', players: ps });
  assert.equal(ps[0].proj, 0);
  assert.ok(ps[1].proj > 0);
  assert.ok(ps[1].proj <= 13, 'held to what backups really score');
});

test('model: a teammate coming back lowers projections, and the parts add up', () => {
  const games = (skip = 0) => Array.from({ length: 20 }, (_, i) => ({ event: i, date: 1000 - i, team: 'X', pts: 30, min: 30 })).slice(skip);
  const run = out => forecastTeam({ sport: 'NBA', team: 'X', members: [1, 2, 3, 4, 5].map(id => ({ id, name: `A ${id}`, pos: 'G', prior: 30, games: games(id === 1 ? 8 : 0), out: id === 1 && out })) }).get(2);
  const stillOut = run(true), back = run(false);
  assert.ok(back.value < stillOut.value - 1);
  assert.ok(Math.abs(back.parts.reduce((s, x) => s + x[1], 0) - back.value) < 1e-9);
});

test('college teams match by school, never by a clashing abbreviation', () => {
  const ev = (date, ...t) => ({ date, competitions: [{ competitors: t.map(([id, abbreviation, location, name]) => ({ team: { id, abbreviation, location, name } })) }] });
  const lou = ev('2026-12-30T16:30Z', ['2', 'AUB', 'Auburn', 'Tigers'], ['97', 'LOU', 'Louisville', 'Cardinals']);
  const ull = ev('2026-12-30T16:30Z', ['309', 'UL', 'Louisiana', "Ragin' Cajuns"], ['55', 'JXST', 'Jacksonville State', 'Gamecocks']);
  const start = '2026-12-30T16:30:00Z';
  const map = matchTeams([{ start, teams: [{ abbr: 'UL', school: 'Louisville', nick: 'Cardinals' }, { abbr: 'AUB', school: 'Auburn', nick: 'Tigers' }] }], [ull, lou]);
  assert.deepEqual(map, { UL: { id: '97', abbr: 'LOU' }, AUB: { id: '2', abbr: 'AUB' } });
  // A salary file only has abbreviations: AUB settles it when nothing else fits, and a tie is left unmatched.
  const file = [{ start, teams: [{ abbr: 'UL' }, { abbr: 'AUB' }] }];
  assert.equal(matchTeams(file, [lou]).UL.id, '97');
  assert.deepEqual(matchTeams(file, [ull, lou]), {});
  assert.equal(teamOnEspn('CFB', 'UL', {}), null);
  assert.equal(teamOnEspn('NBA', 'GSW'), 'GS');
});

test('props: removes the book\'s cut, blends with the model, and leaves out started games', async () => {
  const { findEvent, loadProps, parseProps, propPoints } = await import('../app/lineup-lab/props.js');
  const market = (key, point, over, under) => ({ key, outcomes: [['Over', over], ['Under', under]].map(([name, price]) => ({ name, price, point, description: 'Luka Dončić' })) });
  const odds = { bookmakers: [{ markets: [market('player_points', 30.5, 1.9, 1.9), market('player_rebounds', 8.5, 1.9, 1.9), market('player_assists', 8.5, 1.6, 2.4)] }] };
  const [pts, reb, ast, threes] = parseProps('NBA', odds)['luka doncic'];
  assert.ok(Math.abs(pts - 30.5) < 0.01 && Math.abs(reb - 8.5) < 0.01 && ast > 8.6 && threes === null);
  const games = Array.from({ length: 4 }, () => ({ pts: 60, box: [30, 8, 8, 4] })); // 54 from the box, 6 from the rest
  assert.ok(Math.abs(propPoints('NBA', 'PG', [30, 8, 8, null], games) - 60) < 1e-9);
  assert.equal(propPoints('NBA', 'PG', [30, 8, 8, null], games.slice(0, 2)), null);
  const m = { start: '2026-12-24T01:00:00Z', teams: [{ abbr: 'LAL', nick: 'Lakers' }, { abbr: 'POR', nick: 'Trail Blazers' }] };
  const e = { id: 'x', commence_time: '2026-12-24T01:10:00Z', away_team: 'Los Angeles Lakers', home_team: 'Portland Trail Blazers' };
  assert.equal(findEvent(m, [{ ...e, home_team: 'Utah Jazz' }, e]), e);
  const real = globalThis.fetch, asked = [];
  globalThis.fetch = async u => { asked.push(u); return { ok: true, json: async () => (u.includes('/odds') ? odds : [e]) }; };
  try {
    const cache = {}, at = Date.parse(m.start) - 36e5;
    assert.ok((await loadProps('NBA', [m], 'k', cache, 6e5, at)).props.LAL['luka doncic']);
    await loadProps('NBA', [m], 'k', cache, 6e5, at + 6e4);
    assert.equal(asked.filter(u => u.includes('/odds')).length, 1, 'recent prices are reused');
    assert.deepEqual((await loadProps('NBA', [m], 'k', {}, 6e5, at + 2 * 36e5)).props, {});
  } finally { globalThis.fetch = real; }
});

test('a nickname match never borrows a teammate\'s injury or props', () => {
  const map = { 'jalen williams': 1, 'herb jones': 2 }, slate = new Set(['jalen williams', 'jaylin williams', 'herbert jones']);
  assert.equal(findByName(map, 'Jaylin Williams', slate), undefined);
  assert.equal(findByName(map, 'Jalen Williams', slate), 1);
  assert.equal(findByName(map, 'Herbert Jones', slate), 2);
});

test('football props: touchdowns, the main line per position, and who starts at QB', async () => {
  const { parseProps, propPoints } = await import('../app/lineup-lab/props.js');
  const two = (key, description, point) => ({ key, outcomes: ['Over', 'Under'].map(name => ({ name, price: 1.9, point, description })) });
  const odds = { bookmakers: [{ markets: [two('player_pass_yds', 'New Guy', 210.5), two('player_pass_tds', 'New Guy', 1.5), { key: 'player_anytime_td', outcomes: [{ name: 'Yes', price: 2, description: 'Some Back' }] }] }] };
  const got = parseProps('NFL', odds);
  assert.ok(Math.abs(got['new guy'][0] - 210.5) < 0.01);
  assert.ok(got['new guy'][1] > 1.6 && got['new guy'][1] < 1.75, 'a coin flip at 1.5 means about 1.68');
  assert.ok(Math.abs(got['some back'][5] + Math.log(1 - 0.425)) < 1e-9);
  const games = Array.from({ length: 3 }, () => ({ pts: 10, box: [0, 0, 60, 1, 10, 0] }));
  assert.equal(propPoints('NFL', 'RB', got['some back'], games), null, 'a touchdown price alone is not enough');
  const qb = (id, name, salary) => ({ id, name, team: 'A', opp: 'B', pos: 'QB', salary, fppg: 9, status: '', confirmedStart: null });
  const players = [qb(1, 'Old Star', 7000), qb(2, 'New Guy', 5000)];
  project({ sport: 'NFL', players }, { props: { A: got } });
  assert.equal(players[0].proj, 0);
  assert.ok(players[1].proj > 0);
});

test('NBA starters, minutes and the user\'s late news', async () => {
  const { startersIn } = await import('../app/lineup-lab/starters.js');
  assert.equal(startersIn({ entries: [{ playerId: 1 }] }), null);
  assert.deepEqual(startersIn({ entries: [1, 2, 3, 4, 5, 6].map(i => ({ playerId: i, starter: i < 6 })) }), ['1', '2', '3', '4', '5']);
  const logs = {};
  const make = (id, min, pts) => {
    logs[id] = Array.from({ length: 12 }, (_, i) => ({ event: `e${i}`, date: Date.now() - (i + 1) * 2 * 864e5, team: 'BOS', min, pts, box: [pts, 0, 0, 0] }));
    return { id, espnId: String(id), name: `P ${id}`, team: 'BOS', opp: 'NY', pos: 'PG', salary: 5000 + pts * 50, fppg: pts, status: '', confirmedStart: null };
  };
  const run = (options = {}, status = '') => {
    const players = [make(1, 34, 40), make(2, 20, 20), make(3, 30, 30)];
    players[1].status = status;
    project({ sport: 'NBA', players }, { logs, starters: { tonight: { BOS: { starters: null } }, usual: { 1: 1, 2: 0, 3: 1 } }, ...options });
    return players;
  };
  const base = run()[1];
  assert.ok(Math.abs(base.minutes - 20) < 1.5);
  const five = { tonight: { BOS: { starters: new Set(['1', '2', '7', '8', '9']) } }, usual: { 1: 1, 2: 0, 3: 1 } };
  const confirmed = run({ starters: five }, 'Q');
  assert.ok(confirmed[1].proj > base.proj + 4 && confirmed[1].minutes > base.minutes + 5, 'named starter: up, and no longer questionable');
  assert.ok(confirmed[2].proj < run()[2].proj, 'moved to the bench');
  assert.equal(run({ manual: { 2: { role: 'start' } } })[1].proj, confirmed[1].proj);
  const out = run({ manual: { 1: { sits: 'out' } } });
  assert.equal(out[0].proj, 0);
  assert.ok(out[1].proj > base.proj + 1 && out[1].minutes > base.minutes + 1, 'teammates pick up the slack');
  // With props the same news moves teammates just as much: the books may not have it yet.
  const props = { BOS: { 'p 2': [20, 0, 0, 0] } };
  const gain = run({ props, manual: { 1: { sits: 'out' } } })[1].proj - run({ props })[1].proj;
  assert.ok(Math.abs(gain - (out[1].proj - base.proj)) < 0.11);
  assert.ok(Math.abs(run({ manual: { 2: { min: 10 } } })[1].proj - base.proj * 10 / base.minutes) < 0.2);
  assert.equal(run({ manual: { 2: { sits: 'in' } } }, 'Q')[1].proj, base.proj);
});

test('ownership adds up, favors better values, and the tournament setting leans away from it', async () => {
  const { estimateOwnership, tournamentPoints } = await import('../app/lineup-lab/ownership.js');
  const players = Array.from({ length: 24 }, (_, i) => ({
    id: i, team: `T${i % 6}`, game: `G${i % 3}`, proj: 20 + (i % 8), fppg: 20 + (i % 8), options: [{ slot: i % 2, salary: 5000 + (i % 8) * 300 }, { slot: 2, salary: 5000 + (i % 8) * 300 }],
  }));
  players[0].proj = players[0].fppg = 30; // cheap and good
  players[1].proj = 0; // out
  const slate = { sport: 'NBA', players, cap: 30000, minGames: 2, minTeams: 1, order: [0, 0, 1, 1, 2], slots: [0, 1, 2].map(() => ({ mult: 1 })) };
  estimateOwnership(slate);
  const own = players.map(p => p.own);
  assert.ok(Math.abs(own.reduce((a, b) => a + b, 0) - 5) < 1e-6, 'every spot in every lineup is counted once');
  assert.ok(own.every(v => v >= 0 && v <= 1) && own[1] === 0);
  assert.equal(Math.max(...own), own[0]);
  estimateOwnership(slate);
  assert.deepEqual(players.map(p => p.own), own, 'same slate, same answer');
  assert.ok(tournamentPoints(40, 0.5) < 40 && tournamentPoints(40, 0.5) > 33 && tournamentPoints(40, null) === 40);
  estimateOwnership({ ...slate, cap: 1000 });
  assert.equal(players[0].own, null);
});

test('the version shown in the app matches the one being cached, and every file is cached', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../app/lineup-lab/', import.meta.url), read = f => readFileSync(new URL(f, dir), 'utf8');
  assert.equal(/lineup-lab-v(\d+)/.exec(read('sw.js'))[1], /const VERSION = (\d+)/.exec(read('app.js'))[1]);
  for (const f of readdirSync(dir).filter(x => x.endsWith('.js') && x !== 'sw.js')) assert.ok(read('sw.js').includes(`'${f}'`), f);
});

test('stacks: the best lineup that has one, matching brute force', () => {
  let n = 5;
  const rand = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const slots = [{ name: 'QB', count: 1 }, { name: 'RB', count: 1 }, { name: 'WR', count: 2 }, { name: 'FLEX', count: 1 }];
  const opponent = { A: 'B', B: 'A', C: 'D', D: 'C' };
  const has = (ps, stack) => {
    const qb = ps.find(p => p.pos === 'QB');
    return [['own', qb.team], ['opp', qb.opp]].every(([side, t]) => Object.entries(stack[side] || {}).every(([pos, k]) => ps.filter(p => p.team === t && pos.split('/').includes(p.pos)).length >= k));
  };
  for (let round = 0; round < 40; round++) {
    const players = Object.keys(opponent).flatMap(team => ['QB', 'RB', 'RB', 'WR', 'WR', 'TE'].map((pos, i) => {
      const salary = 3000 + Math.floor(rand() * 60) * 100, points = 3 + rand() * 25;
      return { id: `${team}${i}`, team, opp: opponent[team], pos, game: team < 'C' ? 1 : 2, start: 't', options: (pos === 'QB' ? [0] : pos === 'RB' ? [1, 3] : [2, 3]).map(slot => ({ slot, salary, points })) };
    }));
    const stack = [{ own: { 'WR/TE': 1 }, opp: { 'WR/TE': 1 } }, { own: { 'WR/TE': 2 }, opp: { 'WR/TE': 1 } }, { own: { RB: 1, 'WR/TE': 1 }, opp: { 'WR/TE': 1 } }, { own: { 'WR/TE': 1 } }, { own: { 'WR/TE': 2 } }, { own: { RB: 1, 'WR/TE': 1 } }][round % 6];
    const problem = { cap: 26000, slots, order: [0, 1, 2, 2, 3], minGames: round % 2 + 1, minTeams: 1, players, stack };
    if (round % 5 === 0) players[7].locked = true;
    let want = -Infinity;
    const by = pos => players.filter(p => p.pos === pos || (pos === 'WR' && p.pos === 'TE')), all = [...by('RB'), ...by('WR')];
    for (const q of by('QB')) for (const r of by('RB')) for (const [i, w] of by('WR').entries()) for (const w2 of by('WR').slice(i + 1)) for (const f of all) {
      const ps = [q, r, w, w2, f];
      if (f === r || f === w || f === w2 || ps.reduce((t, p) => t + p.options[0].salary, 0) > problem.cap) continue;
      if (new Set(ps.map(p => p.game)).size < problem.minGames || !has(ps, stack) || (players[7].locked && !ps.includes(players[7]))) continue;
      want = Math.max(want, ps.reduce((t, p) => t + p.options[0].points, 0));
    }
    const got = solve(problem);
    if (want === -Infinity) { assert.equal(got, null); continue; }
    assert.ok(Math.abs(got.reduce((t, x) => t + x.points, 0) - want) < 1e-3, `round ${round}`);
    assert.ok(has(got.map(x => x.player), stack));
  }
});

test('says who changed since the last check, and why', async () => {
  const { compare, snapshot } = await import('../app/lineup-lab/changes.js');
  const make = (id, proj, more = {}) => ({ id, name: `P${id}`, proj, fppg: 20, status: '', games: [{}, {}], implied: 24, propsSay: null, why: [{ label: 'Form over 2 games', value: proj }], ...more });
  const pick = ids => ids.map(id => ({ id, slot: 0 }));
  const slate = (...players) => ({ players });
  const before = snapshot(slate(make(1, 30), make(2, 20), make(3, 25), make(4, 18)), pick([1, 3]), 'cash');
  const now = slate(
    make(1, 0, { status: 'OUT' }),
    make(2, 26, { why: [{ label: 'Form over 2 games', value: 20 }, { label: 'P1 out, compared with recent games', value: 6 }] }),
    make(3, 25),
    make(4, 21, { propsSay: 22.4, implied: 27, why: [{ label: 'Form over 2 games', value: 18 }, { label: 'Team expected to score 27.0', value: 1 }, { label: 'Sportsbook props point to 22.4', value: 2 }] }),
  );
  const live = new Map(now.players.map(p => [String(p.id), p]));
  const c = compare(JSON.parse(JSON.stringify(before)), snapshot(now, pick([2, 3]), 'cash'), live);
  assert.deepEqual(c.out, [{ name: 'P1', from: 30, to: 0, why: ['ruled out'] }]);
  assert.deepEqual(c.in, [{ name: 'P2', from: 20, to: 26, why: ['P1 out'] }]);
  const props = compare(before, snapshot(now, pick([4, 3]), 'gpp'), live);
  assert.deepEqual(props.in[0].why, ['sportsbook props posted, pointing to 22.4', "team's expected score moved from 24.0 to 27.0"]);
  assert.equal(props.settings, true);
  const same = slate(make(1, 30), make(2, 20.1), make(3, 25), make(4, 18));
  assert.equal(compare(before, snapshot(same, pick([2, 3]), 'cash')).close, true);
  assert.deepEqual(compare(before, snapshot(same, pick([2, 3]), 'cash', { 2: { proj: 40 } })).in[0].why, ['you changed this player']);
});

test('ceiling: rewards linked players, keeps the rules, and never lowers the ceiling', async () => {
  const { lineupCeiling, playerCeiling, solveCeiling } = await import('../app/lineup-lab/ceiling.js');
  let n = 11;
  const rand = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const of = (pos, team, proj, game = 1) => ({ p: { pos, team, proj, game }, mult: 1 });
  assert.ok(lineupCeiling('NFL', [of('QB', 'A', 20), of('WR', 'A', 15)]) > lineupCeiling('NFL', [of('QB', 'A', 20), of('WR', 'C', 15, 2)]) + 1);
  assert.ok(playerCeiling('NFL', { pos: 'WR', proj: 15 }) > 25);
  const slots = [{ name: 'QB', count: 1 }, { name: 'RB', count: 1 }, { name: 'WR', count: 2 }, { name: 'FLEX', count: 1 }].map(s => ({ ...s, mult: 1 }));
  const opponent = { A: 'B', B: 'A', C: 'D', D: 'C' };
  let higher = 0;
  for (let round = 0; round < 25; round++) {
    const players = Object.keys(opponent).flatMap(team => ['QB', 'RB', 'RB', 'WR', 'WR', 'TE'].map((pos, i) => {
      const salary = 3000 + Math.floor(rand() * 60) * 100, points = 5 + salary / 500 + rand() * 6;
      return { id: `${team}${i}`, team, opp: opponent[team], pos, proj: points, game: team < 'C' ? 1 : 2, start: 't', options: (pos === 'QB' ? [0] : pos === 'RB' ? [1, 3] : [2, 3]).map(slot => ({ slot, salary, points })) };
    }));
    const problem = { sport: 'NFL', cap: 27000, slots, order: [0, 1, 2, 2, 3], minGames: 2, minTeams: 1, players };
    if (round % 4 === 0) players[4].locked = true;
    const plain = solve(problem), got = solveCeiling(problem);
    const top = l => lineupCeiling('NFL', l.map(x => ({ p: x.player, mult: 1 })));
    assert.ok(top(got) >= top(plain) - 1e-6);
    if (top(got) > top(plain) + 0.1) higher++;
    assert.ok(got.reduce((s, x) => s + x.salary, 0) <= problem.cap && new Set(got.map(x => x.player.id)).size === 5 && new Set(got.map(x => x.player.game)).size === 2);
    if (players[4].locked) assert.ok(got.some(x => x.player.id === 'A4'));
    // Against every legal lineup: within 1% of the true highest ceiling.
    let best = 0;
    const by = (...pos) => players.filter(p => pos.includes(p.pos));
    for (const q of by('QB')) for (const r of by('RB')) for (const [i, w] of by('WR', 'TE').entries()) for (const w2 of by('WR', 'TE').slice(i + 1)) for (const f of by('RB', 'WR', 'TE')) {
      const ps = [q, r, w, w2, f];
      if (f === r || f === w || f === w2 || ps.reduce((t, p) => t + p.options[0].salary, 0) > problem.cap || new Set(ps.map(p => p.game)).size < 2 || (players[4].locked && !ps.includes(players[4]))) continue;
      best = Math.max(best, lineupCeiling('NFL', ps.map(p => ({ p, mult: 1 }))));
    }
    assert.ok(top(got) > best * 0.99, `round ${round}: ${top(got)} of ${best}`);
  }
  assert.ok(higher > 5);
});

test('past slates: kept through lock, recovered from older data, compared with real ownership', async () => {
  const P = await import('../app/lineup-lab/past.js');
  const player = (id, name, own) => ({ id, name, pos: 'WR', team: 'A', proj: 10.04, own });
  const slate = { id: 7, sport: 'CFB', label: 'Main', type: 'Classic', start: '2026-12-23T19:00:00Z', slots: [{ name: 'WR', mult: 1 }], players: [player(1, 'Al One Jr.', 0.4), player(2, 'Bo Two', 0.101), { ...player(3, 'Cy Three', null), proj: 0 }] };
  const past = P.makePast(slate, [[{ id: 1, slot: 0 }]], { entered: [[2, 0]] });
  assert.deepEqual(past.players.map(p => [p.id, p.own]), [[1, 40], [2, 10.1]]);
  assert.deepEqual([past.lineups, past.entered], [[[[1, 0]]], [[2, 0]]]);
  const csv = '\uFEFFRank,EntryId,EntryName,TimeRemaining,Points,Lineup,,Player,Roster Position,%Drafted,FPTS\r\n1,9,"some, user (1/3)",0,99,WR Al One Jr. WR Bo Two,,Al One Jr.,CPT,10.5%,30\r\n2,8,other,0,98,WR Bo Two,,Al One Jr.,FLEX,25.00%,20\r\n3,7,third,0,9,x\r\n';
  const real = P.parseStandings(csv);
  assert.deepEqual(real, { 'al one': { own: 35.5, pts: 20 } });
  const done = P.addStandings(past, { id: 'a', entries: 3, real });
  assert.equal(P.realFor(done, past.players[1]).own, 0);
  assert.deepEqual([P.ownershipMiss(done).n, Math.round(P.ownershipMiss(done).miss * 100)], [2, 730]);
  assert.equal(P.ownershipMiss(past), null);
  assert.throws(() => P.addStandings(past, { id: 'b', entries: 1, real: { 'zed nobody': { own: 50, pts: 1 } } }), /match this slate/);
  assert.throws(() => P.parseStandings('a,b\n1,2'), /standings file/);
  const record = { id: 7, sport: 'CFB', label: 'Main', type: 'Classic', start: slate.start, savedAt: 5, players: [{ id: 1, name: 'Al One Jr.', pos: 'WR', proj: 10, own: 40 }] };
  const seen = { at: 4, lineup: [{ id: 1, slot: 0 }, { id: 2, slot: 0 }], players: { 1: { name: 'Al One Jr.', proj: 10 }, 2: { name: 'Bo Two', proj: 9 } } };
  const old = P.recoverPast(record, undefined, seen);
  assert.deepEqual([old.players.length, old.players[0].own, old.lineups[0].length, old.entered], [2, 40, 2, null]);
  assert.equal(P.recoverPast({ ...record, graded: true }), null);
  assert.equal(Object.keys(P.trimPast(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, { id: i, start: String(i + 10) }])))).length, P.MAX_PAST);
});

test('late swap: never suggests a lower projected score, keeps started players, replaces anyone out', async () => {
  const { lateSwap, MIN_GAIN } = await import('../app/lineup-lab/solver.js');
  const { solveCeiling, solvedCeiling } = await import('../app/lineup-lab/ceiling.js');
  let n = 5;
  const rand = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const slots = [{ name: 'G', count: 2, mult: 1 }, { name: 'F', count: 2, mult: 1 }, { name: 'UTIL', count: 1, mult: 1 }];
  let kept = 0, swapped = 0, wouldDrop = 0;
  for (let round = 0; round < 60; round++) {
    const make = () => Array.from({ length: 24 }, (_, i) => {
      const salary = 3500 + Math.floor(rand() * 70) * 100, proj = salary / 230 + rand() * 6, own = rand() * 0.6;
      return { id: i, team: `T${i % 6}`, opp: '', pos: i % 2 ? 'G' : 'F', game: i % 3, start: `t${i % 3}`, proj, options: [i % 2 ? 0 : 1, 2].map(slot => ({ slot, salary, points: proj * (1 - 0.3 * own) })) };
    });
    const problem = { sport: 'NBA', cap: 32000, slots, order: [0, 0, 1, 1, 2], minGames: 2, minTeams: 2, players: make() };
    const plain = { ...problem, players: problem.players.map(p => ({ ...p, options: p.options.map(o => ({ ...o, points: p.proj * (0.94 + rand() * 0.1) })) })) };
    const entered = solve(plain).map(x => ({ id: x.player.id, slot: x.slot }));
    const slot = new Map(entered.map(x => [x.id, x.slot]));
    // Game 0 has started: entered players in it are fixed, everyone else in it is gone.
    problem.players = problem.players.filter(p => p.game !== 0 || slot.has(p.id)).map(p => (p.game === 0 ? { ...p, locked: true, options: p.options.filter(o => o.slot === slot.get(p.id)) } : p));
    const out = round % 3 === 0 ? entered.find(x => x.id % 3 !== 0)?.id : undefined;
    problem.players = problem.players.filter(p => p.id !== out);
    const proj = new Map(problem.players.map(p => [p.id, p.proj])), sum = l => l.reduce((s, x) => s + (proj.get(x.id) || 0), 0);
    for (const opts of [{}, { solveOne: solveCeiling, value: l => solvedCeiling(problem, l) }]) {
      const got = lateSwap(problem, entered, opts);
      assert.ok(got && got.length === 5 && new Set(got.map(x => x.id)).size === 5 && got.reduce((s, x) => s + x.salary, 0) <= problem.cap);
      for (const x of entered) if (x.id % 3 === 0) assert.ok(got.some(y => y.id === x.id && y.slot === x.slot));
      if (got.every(x => slot.get(x.id) === x.slot)) { kept++; assert.equal(out, undefined); } else { swapped++; assert.ok(sum(got) >= sum(entered) + (out === undefined ? MIN_GAIN : 0) - 1e-6); }
    }
    if (sum(solve(problem).map(x => ({ id: x.player.id }))) < sum(entered) - 0.01) wouldDrop++;
  }
  assert.ok(kept > 5 && swapped > 5 && wouldDrop > 3, `${kept} ${swapped} ${wouldDrop}`);
});

test('contest standings open zipped or not', async () => {
  const { standingsText } = await import('../app/lineup-lab/past.js');
  const { deflateRawSync } = await import('node:zlib');
  const text = 'Rank,Player\n'.repeat(500), name = Buffer.from('contest-standings-1.csv');
  const buffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  for (const method of [8, 0]) {
    const data = method ? deflateRawSync(text) : Buffer.from(text);
    const local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt16LE(name.length, 26);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(method, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(name.length, 28);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + data.length, 16);
    assert.equal(await standingsText(buffer(Buffer.concat([local, name, data, dir, name, end]))), text);
  }
  assert.equal(await standingsText(buffer(Buffer.from('plain,csv\n1,2,3,4,5,6,7,8,9'))), 'plain,csv\n1,2,3,4,5,6,7,8,9');
  await assert.rejects(standingsText(buffer(Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(40)]))), /Unzip it/);
});

test('contest files find their own slate, and only when the points prove it', async () => {
  const P = await import('../app/lineup-lab/past.js');
  const slate = (id, type, teams) => ({ id, type, players: teams.flatMap(t => [0, 1, 2].map(i => ({ id: `${t}${i}`, name: `${t} man${'abc'[i]}`, team: t, own: 10 }))) });
  const graded = (id, shift) => ({ id, graded: true, players: ['a', 'b', 'c', 'd'].flatMap(t => [0, 1].map(i => ({ name: `${t} man${'abc'[i]}`, actual: 20 + i + shift }))) });
  const file = (teams, slot = 'UTIL') => `Rank,EntryId,EntryName,TimeRemaining,Points,Lineup,,Player,Roster Position,%Drafted,FPTS\n${teams.flatMap(t => [0, 1, 2].map(i => `1,99,x,0,1,l,,${t} man${'abc'[i]},${slot},20%,${20 + i}`)).join('\n')}`;
  const all = ['a', 'b', 'c', 'd'], main = P.readContest('contest-standings-198964095.zip', file(all));
  assert.deepEqual([main.id, main.entries, main.showdown], ['198964095', 12, false]);
  const tonight = slate(1, 'Classic', all), lastWeek = slate(2, 'Classic', all), early = slate(3, 'Classic', ['a', 'b']), one = slate(4, 'Showdown', ['a', 'b']);
  const pasts = [lastWeek, early, one, tonight], records = [graded(1, 0), graded(2, 9)];
  assert.deepEqual(P.matchContest(main, pasts, records), { id: 1, sure: true, options: [1] });
  // Not scored yet: offer both nights, decide nothing.
  const unsure = P.matchContest(main, pasts, []);
  assert.deepEqual([unsure.sure, unsure.options.sort()], [false, [1, 2]]);
  const small = P.readContest('x.csv', file(['a', 'b']));
  assert.deepEqual([P.matchContest(small, pasts, [graded(1, 0), graded(2, 9), graded(3, 0)]).id, P.matchContest(small, pasts, [graded(1, 0), graded(2, 9), graded(3, 0)]).sure], [3, true]);
  assert.equal(P.matchContest(small, [tonight], [graded(1, 0)]).sure, false); // the early slate itself wasn't saved
  assert.deepEqual(P.matchContest(P.readContest('x.csv', file(['a', 'b'], 'CPT')), pasts, []).options, [4]);
  assert.equal(P.matchContest(P.readContest('x.csv', file(['y', 'z'])), pasts, records).id, null);
  // Two contests on one slate are weighted by entries; the same file twice changes nothing.
  const mk = (id, entries, own) => ({ id, entries, real: Object.fromEntries(tonight.players.map(p => [p.name, { own, pts: 5 }])) });
  let past = P.addStandings(tonight, mk('1', 100, 10));
  past = P.addStandings(P.addStandings(past, mk('2', 300, 30)), mk('2', 300, 30));
  assert.deepEqual([past.contests.length, P.realFor(past, tonight.players[0])], [2, { own: 25, pts: 5 }]);
});

test('ownership summary: every contest side by side, nothing personal', async () => {
  const P = await import('../app/lineup-lab/past.js');
  const slate = { id: 9, sport: 'NFL', label: 'Main', type: 'Classic', start: '2026-12-27T18:00:00.000Z', entered: [[1, 0]], lineups: [[[1, 0]]], players: [{ id: 1, name: 'Al One Jr.', pos: 'WR', team: 'A', proj: 12.5, own: 20 }, { id: 2, name: 'Bo Two', pos: 'RB', team: 'B', proj: 9, own: 0.4 }] };
  assert.equal(P.ownershipReport([slate], 19), null);
  const file = (own, n) => P.readContest(`contest-standings-${n}.csv`, `Rank,EntryId,EntryName,TimeRemaining,Points,Lineup,,Player,Roster Position,%Drafted,FPTS\n1,99,secretuser,0,1,l,,Al One Jr.,WR,${own}%,17.5`);
  const text = P.ownershipReport([P.addStandings(P.addStandings(slate, file(40, 1111111)), file(30, 2222222))], 19);
  assert.match(text, /slate 9 \| typical miss 15\.0 over 1/);
  assert.match(text, /1111111 \(1 entries\), 2222222/);
  assert.match(text, /\nAl One Jr\.\|WR\|A\|12\.5\|\|17\.5\|20\|40\|30$/);
  assert.doesNotMatch(text, /secretuser|Bo Two/);
  assert.match(P.ownershipReport([{ ...slate, real: { 'al one': { own: 33, pts: 3 } } }], 19), /unknown[^]*\nAl One Jr\.\|WR\|A\|12\.5\|\|3\|20\|33$/);
});

test('the latest slates are kept by when they were seen, not by slate number', async () => {
  const { keepLatest } = await import('../app/lineup-lab/changes.js');
  let all = {};
  // A weekly football slate has a lower number than the daily ones opened around it.
  for (const [id, at] of [[50, 1], [90, 2], [91, 3], [10, 4], [92, 5], [93, 6]]) all = JSON.parse(JSON.stringify(keepLatest(all, id, { at }, 4)));
  assert.deepEqual(Object.keys(all), ['10', '91', '92', '93']);
  assert.deepEqual(Object.keys(keepLatest(all, 10, null, 4)), ['91', '92', '93']);
  assert.deepEqual(Object.keys(keepLatest({ 5: 'a', 6: 'b', 7: 'c' }, 8, 'd', 2, (_, k) => ({ 5: 9, 6: 1, 7: 2 })[k])), ['5', '8']);
});

test('past lineups are scored: captain counts, sitting is 0, unposted games wait, DraftKings points win', async () => {
  const P = await import('../app/lineup-lab/past.js');
  const start = '2027-01-02T00:00:00Z', later = '2027-01-02T03:00:00Z', at = Date.parse(start), H = 36e5;
  const pl = (id, game, s, pos = 'PG') => ({ id, name: `P ${'abcdefg'[id]}`, pos, team: `T${id}`, game, start: s, proj: 10, own: 1 });
  const past = { id: 1, sport: 'NBA', type: 'Showdown', start, slots: [['CPT', 1.5], ['UTIL', 1]], entered: [[1, 0], [2, 1], [3, 1], [4, 1]], lineups: [], players: [pl(1, 'x', start), pl(2, 'x', start), pl(3, 'y', later), pl(4, 'x', start, 'DST'), pl(5, 'x', start)] };
  assert.equal(P.unscored(past, at + 4 * H).length, 0); // late game not over
  assert.deepEqual(P.unscored(past, at + 6 * H).map(p => p.id), [1, 2, 3]);
  const logs = { 1: [{ event: 7, date: at, pts: 20 }], 2: [{ event: 3, date: at - 48 * H, pts: 99 }], 3: [{ event: 8, date: at + 3 * H, pts: 50 }] };
  let done = P.scorePast(past, logs, new Set(['7', '3'])); // event 8 still being played
  assert.deepEqual(done.actual, { 1: 20, 2: 0 });
  assert.deepEqual(P.lineupScore(done, past.entered), { projected: 45, scored: 30, missing: ['P d', 'P e'] });
  done = P.scorePast(done, { 3: logs[3] }, new Set(['8']));
  assert.equal(P.lineupScore(done, past.entered).scored, 80);
  done.real = { 'p b': { own: 5, pts: 22 }, 'p e': { own: 5, pts: 4 } };
  assert.deepEqual(P.lineupScore(done, past.entered), { projected: 45, scored: 33 + 0 + 50 + 4, missing: [] });
  assert.match(P.ownershipReport([done], 22), /entered lineup total: projected 45\.0, scored 87\.0/);
});
