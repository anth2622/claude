// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { solve, buildLineups } from '../app/lineup-lab/solver.js';
import { mergeInjuries, normStatus, project } from '../app/lineup-lab/project.js';
import { gamesFromLog } from '../app/lineup-lab/scoring.js';
import { findByName, parseLines } from '../app/lineup-lab/sources.js';
import { easternTime, slateFromFile } from '../app/lineup-lab/salary-file.js';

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
  assert.match(ps[0].statusConflict, /ESPN lists Out/);
});

test('teammates gain when a regular is newly out, not when he has been out for weeks', () => {
  const run = starPlayed => {
    const ps = Array.from({ length: 8 }, (_, i) => player(i, `P ${i}`, 'LAL', { salary: 4000 + 500 * i }));
    ps[0].dkStatus = 'OUT';
    mergeInjuries('NBA', ps, []);
    const logs = Object.fromEntries(ps.map(p => [p.id, Array.from({ length: 12 }, (_, g) => ({ event: g, date: 100 - g, pts: 30 }))]));
    if (!starPlayed) logs[0] = logs[0].slice(5);
    project({ sport: 'NBA', players: ps }, { logs });
    return ps;
  };
  const fresh = run(true), old = run(false);
  assert.equal(fresh[0].proj, 0);
  assert.ok(fresh[3].proj > old[3].proj + 1);
  assert.ok(!old[3].why.some(w => /out/.test(w.label)));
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
