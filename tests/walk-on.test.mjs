import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../app/walk-on/logic.js';

const rng = (s = 1) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const make = (sport = 'basketball', pos = 'guard') => L.newCareer(sport, { name: 'Test', number: 7, pos, team: 'cedar' }, rng(1));
const spend = s => { while (L.levelUp(s)); while (s.points) { const k = L.skillsOf(s).map(x => x.id).sort((a, b) => s.skills[a] - s.skills[b])[0]; if (!L.upgrade(s, k)) break; } };

test('you start as a bad college player with little time on court', () => {
  for (const sport of ['basketball', 'football']) for (const pos of Object.keys(L.SPORTS[sport].positions)) {
    const s = make(sport, pos);
    assert.equal(s.league, 'college');
    assert.equal(L.rankOf(L.overall(s)), 'Benchwarmer');
    assert.ok(L.minutesFor(s) <= 5);
    assert.ok(L.valid(JSON.parse(JSON.stringify(s))));
  }
});

test('ten tokens buy one level', () => {
  const s = make();
  s.tokens = 9; assert.equal(L.levelUp(s), false);
  s.tokens = 23; assert.ok(L.levelUp(s) && L.levelUp(s)); assert.equal(L.levelUp(s), false);
  assert.deepEqual([s.tokens, s.level, s.points], [3, 3, 6]);
  const was = s.skills.shoot; assert.ok(L.upgrade(s, 'shoot')); assert.equal(s.skills.shoot, was + 4);
  s.skills.shoot = 99; assert.equal(L.upgrade(s, 'shoot'), false); assert.equal(s.points, 5);
});

test('tasks pay what they promise, once, and repeating ones pay again', () => {
  const s = make();
  s.best.min = 5; assert.equal(L.payTasks(s).length, 0, 'exactly 5 minutes is not more than 5');
  s.best.min = 6; assert.deepEqual(L.payTasks(s).map(x => x.pay), [3]); assert.equal(L.payTasks(s).length, 0);
  s.count.titles = 1; assert.equal(L.payTasks(s)[0].pay, 25);
  s.count.titles = 2; assert.equal(L.payTasks(s)[0].pay, 25);
  s.count.wins = 10; assert.equal(L.payTasks(s).length, 2);
  assert.equal(s.tokens, 3 + 50 + 20);
});

test('every team plays once a round', () => {
  const s = make();
  for (const round of s.season.rounds) assert.equal(new Set(round.flat()).size, 8);
  assert.equal(s.season.rounds.length, L.ROUNDS);
});

test('the last shot wins it, and a tie goes to overtime', () => {
  const s = make(), g = L.startGame(s, rng(3));
  Object.assign(g, { minute: g.T, us: 60, them: 61, last: true, before: -1 });
  L.applyMoment(s, g, { type: 'offense', shot: true, pts: 2 });
  assert.ok(g.over); assert.equal(g.box.clutch, 1);
  const t = L.startGame(s, rng(3));
  Object.assign(t, { minute: t.T, us: 60, them: 62, last: true, before: -2 });
  L.applyMoment(s, t, { type: 'offense', shot: true, pts: 2 });
  assert.equal(t.over, false); assert.equal(t.T, 45); assert.equal(t.box.clutch, 0);
});

test('a drive scores 7 or 3, and a late touchdown wins it', () => {
  const s = make('football', 'runner'), g = L.startGame(s, rng(3));
  Object.assign(g, { minute: g.T, us: 20, them: 24, last: true, before: -4 });
  L.applyMoment(s, g, { type: 'drive', plays: 2, good: 2, yds: 30, long: 22, td: true });
  assert.deepEqual([g.us, g.over, g.box.clutch, g.box.yds, g.box.td], [27, true, 1, 30, 1]);
});

for (const sport of ['basketball', 'football']) test(`whole ${sport} careers run to the end and players grow`, () => {
  const log = { first: 0, wins: 0, years: 0, end: 0, titles: 0, drafted: 0, games: 0, four: 0 };
  const N = 60;
  for (let i = 0; i < N; i++) {
    const r = rng(i * 991 + 5), s = L.newCareer(sport, { name: 'T', number: 1, pos: Object.keys(L.SPORTS[sport].positions)[i % 3], team: L.COLLEGES[i % 8].id }, r);
    let guard = 0;
    while (!s.retired && guard++ < 900) {
      if (s.season.phase === 'done') {
        if (s.league === 'college') { log.years++; log.wins += s.season.teams[s.team].w; if (s.year === 4) { log.four += L.overall(s); const d = L.enterDraft(s, r); log.drafted += !!d.pick; } else L.nextSeason(s, r); }
        else if (!L.nextSeason(s, r)) L.retire(s);
        continue;
      }
      const x = L.simGame(s, r);
      assert.notEqual(x.us, x.them);
      assert.ok(x.box.fgm <= x.box.fga && x.box.good <= x.box.plays && s.tokens >= 0);
      const T = Object.values(s.season.teams);
      assert.equal(T.reduce((n, t) => n + t.w, 0), T.reduce((n, t) => n + t.l, 0));
      spend(s); log.games++;
    }
    assert.ok(s.retired, 'career ended');
    assert.equal(s.history.length, 4 + L.MAX_PRO_YEARS);
    log.end += L.overall(s); log.titles += s.count.titles;
  }
  const a = { wins: log.wins / log.years, senior: log.four / N, end: log.end / N, titles: log.titles / N, drafted: log.drafted / N };
  console.log(sport, a);
  assert.ok(a.wins > 4 && a.wins < 8); assert.ok(a.senior > 50); assert.ok(a.end > 85);
});

test('camp stars pay a token each, once; guests earn stars only', () => {
  const s = make(); assert.equal(L.payDrill(s, 'shoot', 2), 2); assert.equal(L.payDrill(s, 'shoot', 1), 0); assert.equal(L.payDrill(s, 'shoot', 3), 1); assert.equal(s.tokens, 3);
  assert.equal(L.payScenario(s, 'buzzer', 1), 2); assert.equal(L.payScenario(s, 'buzzer', 1), 0); assert.equal(L.payScenario(s, 'buzzer', 3), 2); assert.equal(s.tokens, 7);
  const g = L.guest('football', 'receiver'); L.payDrill(g, 'catch', 3); assert.equal(g.tokens, 0); assert.equal(g.camp.catch, 3);
  for (const list of Object.values(L.DRILLS)) for (const d of list) { assert.equal(L.starsFor(d, d.goals[0] - 1), 0); assert.equal(L.starsFor(d, d.goals[2]), 3); }
});

test('scenarios are won, lost, or go to overtime', () => {
  const B = L.SCENARIOS.basketball[0], win = L.startScenario(B); L.stepScenario(win, { type: 'offense', pts: 2 }); assert.ok(win.over && win.won);
  const miss = L.startScenario(B); L.stepScenario(miss, { type: 'offense', pts: 0 }); assert.ok(miss.over && !miss.won);
  const F = L.SCENARIOS.football.find(d => d.id === 'range'), kick = L.startScenario(F); L.stepScenario(kick, { type: 'drive', fg: true }); assert.ok(kick.won);
  const tie = L.startScenario({ us: 10, them: 12, steps: ['offense'], answer: 0 }); L.stepScenario(tie, { type: 'offense', pts: 2 }); assert.ok(!tie.over && tie.ot);
  L.stepScenario(tie, { type: 'offense', pts: 3 }); L.stepScenario(tie, { type: 'defense', allowed: 2 }); assert.ok(tie.over && tie.won);
});
