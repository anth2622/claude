// Projects DraftKings points for every player on a slate.
//
// The weights marked (tested) were picked by predicting each 2026-27 NBA / 2026 NFL game to date from
// the games before it. The rest (salary prior, Q discount, betting-line exponent) are judgment calls.

import { espnTeam, findByName, normName } from './sources.js';

const TUNING = {
  NBA: { decay: 0.93, prior: 3, recent: 5, vacate: () => 0.4, group: () => 'all' }, // decay, vacate (tested)
  NFL: {
    decay: 0.93, prior: 2, recent: 4, // decay (tested)
    group: pos => (pos === 'RB' ? 'RB' : pos === 'WR' || pos === 'TE' ? 'REC' : null),
    vacate: g => (g === 'RB' ? 0.35 : 0.12), // (tested; the RB figure comes from a small sample)
  },
};
const MAX_BUMP = 0.4;
const PRIOR_WEIGHT_NO_LOGS = 0.25;

const SEVERITY = { '': 0, Q: 1, D: 2, OUT: 3 };
export function normStatus(s) {
  const t = (s || '').toUpperCase();
  if (!t || t === 'NONE' || t === 'ACTIVE' || t === 'PROBABLE' || t === 'P') return '';
  if (/^(O|OUT|IR|IR-?R|INJURED RESERVE|PUP|NFI|SUSP.*|NA|IL|.*-DAY-I[LR])$/.test(t)) return 'OUT';
  if (/^(D|DOUBTFUL)$/.test(t)) return 'D';
  return 'Q'; // Q, DTD, GTD, Questionable, Day-To-Day and anything new
}

/** Combines DraftKings' tag with ESPN's report and keeps the more serious one. */
export function mergeInjuries(sport, players, injuries) {
  const teams = {};
  for (const i of injuries) (teams[i.team] ??= {})[normName(i.name)] = i;
  for (const p of players) {
    const hit = findByName(teams[espnTeam(sport, p.team)] || {}, p.name);
    const dk = normStatus(p.dkStatus);
    let espn = hit ? normStatus(hit.status) : '';
    // Ruled out of an earlier game but expected back by this one.
    if (espn === 'OUT' && hit.returns && Date.parse(hit.returns) <= Date.parse(p.start)) espn = 'Q';
    p.status = SEVERITY[espn] > SEVERITY[dk] ? espn : dk;
    p.injury = hit && (espn || dk) ? { ...hit } : null;
    p.statusConflict = SEVERITY[espn] >= 2 && SEVERITY[dk] < 2
      ? `ESPN lists ${hit.status}; DraftKings ${p.dkStatus ? `says ${p.dkStatus}` : 'has no tag'}` : '';
  }
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

function salaryFit(points) {
  // Least-squares line: salary -> fantasy points.
  if (points.length < 4) return null;
  const mx = mean(points.map(p => p[0])), my = mean(points.map(p => p[1]));
  let sxy = 0, sxx = 0;
  for (const [x, y] of points) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }
  if (!sxx) return null;
  return s => Math.max(0, my + (sxy / sxx) * (s - mx));
}

/** The last few games each team played, worked out from its players' logs. */
function recentTeamGames(players, logs, n) {
  const teams = {};
  for (const p of players) {
    for (const g of logs[p.id] || []) {
      const t = (teams[p.team] ??= new Map());
      const e = t.get(g.event) || { date: g.date, count: 0 };
      e.count++; t.set(g.event, e);
    }
  }
  return Object.fromEntries(Object.entries(teams).map(([t, m]) => [t,
    [...m].filter(([, e]) => e.count >= 5).sort((a, b) => b[1].date - a[1].date).slice(0, n).map(([id]) => id)]));
}

/**
 * Sets p.proj (and p.why, the steps behind it) on every player.
 * logs: { playerId: [{event,date,pts}] newest first }, lines: { espnAbbr: {implied} }.
 * questionable: 'discount' | 'play' | 'out'.
 */
export function project(slate, { logs = {}, lines = {}, questionable = 'discount' } = {}) {
  const { sport, players } = slate;
  const tune = TUNING[sport];
  const posKey = p => (sport === 'NBA' || sport === 'CBB' ? 'all' : p.pos.split('/')[0]);

  // What the salary alone says a player is worth.
  const fits = {};
  for (const k of new Set(players.map(posKey))) {
    fits[k] = salaryFit(players.filter(p => posKey(p) === k && p.fppg > 0 && p.salary
      && (!tune || k === 'DST' || (logs[p.id]?.length ?? 9) >= 4)).map(p => [p.salary, p.fppg]));
  }

  // 1. Baseline: recency-weighted form, pulled toward the salary line when there are few games.
  const teamGames = tune ? recentTeamGames(players, logs, tune.recent) : {};
  for (const p of players) {
    p.why = [];
    const games = logs[p.id] || [];
    const prior = fits[posKey(p)]?.(p.salary) ?? p.fppg;
    let form = p.fppg, k = PRIOR_WEIGHT_NO_LOGS;
    // Skip logs that disagree with DraftKings' own average (kickers, wrong match, return specialists).
    const logAvg = games.length ? mean(games.map(g => g.pts)) : 0;
    const usable = tune && games.length && Math.abs(logAvg - p.fppg) <= Math.max(2, 0.25 * p.fppg);
    if (usable) {
      let num = 0, den = 0;
      games.forEach((g, i) => { const w = tune.decay ** i; num += w * g.pts; den += w; });
      form = num / den;
    }
    if (tune && games.length) k = tune.prior / (games.length + tune.prior);
    p.last5 = usable ? mean(games.slice(0, 5).map(g => g.pts)) : null;
    p.base = p.fppg > 0 ? form * (1 - k) + prior * k : 0;
    p.why.push(p.fppg > 0
      ? { label: usable ? `Form over ${games.length} game${games.length > 1 ? 's' : ''} and salary` : 'Season average and salary', value: p.base }
      : { label: 'No games this season', value: 0 });
    const tg = teamGames[p.team] || [];
    p.played = usable && tg.length ? tg.filter(e => games.some(g => g.event === e)).length / tg.length : null;
    p.proj = p.base;
  }
  const step = (p, mult, label) => {
    const before = p.proj;
    p.proj *= mult;
    if (Math.abs(p.proj - before) >= 0.05) p.why.push({ label, value: p.proj - before });
  };

  // 2. Who is out, and who isn't starting.
  const isOut = p => SEVERITY[p.status || ''] >= 2 || (p.status === 'Q' && questionable === 'out');
  const byTeam = groupBy(players, p => p.team);
  for (const team of byTeam.values()) {
    if (sport === 'NFL' || sport === 'CFB') {
      const qbs = team.filter(p => p.pos === 'QB' && !isOut(p)).sort((a, b) => b.salary - a.salary || b.fppg - a.fppg);
      qbs.slice(1).forEach(p => step(p, 0, `Backup to ${qbs[0].name}`));
    }
    const flagged = team.filter(p => p.confirmedStart !== null);
    if (flagged.some(p => p.confirmedStart)) {
      flagged.filter(p => !p.confirmedStart).forEach(p => step(p, 0, 'Not the expected starter'));
    } else if (flagged.length) {
      const [top, ...rest] = flagged.filter(p => !isOut(p)).sort((a, b) => b.salary - a.salary);
      rest.forEach(p => step(p, 0, `Priced behind ${top.name}`));
      if (top) step(top, 0.85, 'Starter not named yet');
    }
  }

  // 3. Minutes and touches left behind by players who are out. Only the share of recent games they
  // actually played counts: a long absence is already in the teammates' own numbers.
  if (tune) {
    for (const team of byTeam.values()) {
      const groups = groupBy(team.filter(p => tune.group(p.pos)), p => tune.group(p.pos));
      for (const [g, list] of groups) {
        const gone = list.filter(p => isOut(p) && p.base >= (sport === 'NBA' ? 12 : 7) && p.played > 0);
        const active = list.filter(p => !isOut(p) && p.base >= (sport === 'NBA' ? 6 : 3) && p.played >= 0.5);
        if (!gone.length || !active.length) continue;
        const each = tune.vacate(g) * gone.reduce((s, p) => s + p.base * p.played, 0) / active.length;
        const names = gone.sort((a, b) => b.base * b.played - a.base * a.played).slice(0, 2).map(p => p.name.split(' ').slice(1).join(' ') || p.name);
        const label = `${names.join(' & ')}${gone.length > 2 ? ` +${gone.length - 2}` : ''} out`;
        for (const p of active) step(p, 1 + Math.min(MAX_BUMP, each / p.base), label);
      }
    }
  }

  // 4. Betting lines: teams expected to score more get a nudge, relative to the rest of the slate.
  const teamsHere = [...byTeam.keys()].map(t => lines[espnTeam(sport, t)]?.implied).filter(v => v > 0);
  if (teamsHere.length >= 2) {
    const avg = mean(teamsHere);
    const clamp = r => Math.min(1.12, Math.max(0.88, r));
    for (const p of players) {
      const own = lines[espnTeam(sport, p.team)]?.implied, opp = lines[espnTeam(sport, p.opp)]?.implied;
      p.implied = own ?? null;
      if (!(own > 0) || !(opp > 0)) continue;
      const defense = p.pos === 'DST' || p.pos === 'G' && sport === 'NHL';
      if (defense) step(p, clamp(avg / opp), `Opponent expected to score ${opp.toFixed(1)}`);
      else step(p, clamp(Math.sqrt(own / avg)), `Team expected to score ${own.toFixed(1)}`);
    }
  }

  // 5. Risk of not playing.
  for (const p of players) {
    if (p.status === 'Q' && questionable === 'discount') step(p, 0.85, 'Questionable');
    if (!p.status && p.played !== null) {
      if (p.played === 0) step(p, p.base >= (sport === 'NBA' ? 25 : 14) ? 0.8 : 0.5, 'Missed the last few games');
      else if (p.base < (sport === 'NBA' ? 15 : 8)) step(p, 0.5 + 0.5 * p.played, `Played ${Math.round(p.played * 100)}% of recent team games`);
    }
    p.out = isOut(p);
    if (p.out) p.proj = 0;
    p.proj = Math.round(p.proj * 10) / 10;
  }
  return slate;
}

function groupBy(list, key) {
  const m = new Map();
  for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
}
