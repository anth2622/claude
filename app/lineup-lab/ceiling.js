// Ceiling: the score a player or lineup beats only on its best nights.
//
// Fitted on two seasons of game logs. A player's own past swings are left out on purpose: in testing, players with
// up-and-down histories had no more big games afterward than steady ones. What matters is how much they project for,
// their position, and who tends to have big games together.

import { solve } from './solver.js';

// Spread of results (variance) = base + slope * projection.
const SPREAD = {
  NBA: { all: [51.6, 2.18] },
  NFL: { QB: [43.8, 1.77], RB: [3.2, 5.44], WR: [5.3, 5.29], TE: [0, 4.6] },
  CFB: { QB: [79.8, 1.79], RB: [11.9, 5.69], WR: [0, 6.4], TE: [2.9, 3.6] },
};
// How strongly two players' big games go together (0 = not at all, 1 = always), same team and opponents.
const LINKS = {
  NBA: { own: { 'all all': 0.05 }, opp: {} },
  NFL: { own: { 'QB WR': 0.31, 'QB TE': 0.3, 'QB RB': 0.07 }, opp: { 'QB QB': 0.21, 'QB WR': 0.13, 'TE WR': 0.08, 'QB TE': 0.07, 'RB WR': 0.04 } },
  CFB: { own: { 'QB WR': 0.22, 'QB TE': 0.19, 'QB RB': 0.08 }, opp: { 'QB WR': 0.11, 'RB WR': 0.06 } },
};
// Spreads above average that a real lineup beat 1 time in 100. A plain bell curve would say 2.33.
const TOP_1 = { NBA: 2.45, NFL: 2.6, CFB: 2.75 };
const TOP_10 = 1.3;
const OTHER = 36; // defenses and kickers aren't in the game logs: a rough guess

export const hasCeiling = sport => sport in SPREAD;

const group = (sport, p) => (sport === 'NBA' ? 'all' : p.pos.split('/')[0]);

function variance(sport, p) {
  const s = SPREAD[sport][group(sport, p)];
  return s ? Math.max(4, s[0] + s[1] * p.proj) : OTHER;
}

function link(sport, a, b) {
  if (a.game !== b.game) return 0;
  return LINKS[sport][a.team === b.team ? 'own' : 'opp'][[group(sport, a), group(sport, b)].sort().join(' ')] || 0;
}

/** What this player beats about 1 game in 10. */
export const playerCeiling = (sport, p) => p.proj + TOP_10 * Math.sqrt(variance(sport, p));

/** picks: [{ p: { proj, pos, team, game }, mult }]. */
function lineupVariance(sport, picks) {
  const sd = picks.map(x => x.mult * Math.sqrt(variance(sport, x.p)));
  let v = 0;
  picks.forEach((x, i) => {
    v += sd[i] ** 2;
    for (let j = i + 1; j < picks.length; j++) v += 2 * sd[i] * sd[j] * link(sport, x.p, picks[j].p);
  });
  return v;
}

/** What the whole lineup beats about 1 time in 100. */
export const lineupCeiling = (sport, picks) => picks.reduce((s, x) => s + x.p.proj * x.mult, 0) + TOP_1[sport] * Math.sqrt(lineupVariance(sport, picks));

const RECEIVER = 'WR/TE';
const STACKS = [null, { own: { [RECEIVER]: 1 } }, { own: { [RECEIVER]: 2 } }, { own: { [RECEIVER]: 1 }, opp: { [RECEIVER]: 1 } }, { own: { [RECEIVER]: 2 }, opp: { [RECEIVER]: 1 } }];

/** A solved lineup's ceiling, from the points it was solved with (which may lean away from popular players). */
export const solvedCeiling = ({ sport, slots }, l) => l.reduce((s, x) => s + x.points, 0) + TOP_1[sport] * Math.sqrt(lineupVariance(sport, l.map(x => ({ p: x.player, mult: slots[x.slot].mult || 1 }))));

/**
 * The lineup with the highest ceiling. Ceilings don't simply add up, so this starts from several good lineups
 * (stacked and not), and keeps re-solving with each player credited for the upside they'd add until nothing improves.
 * That finds a very good answer, not a guaranteed best. Players need proj, pos, team and game.
 * problem.stack, if set, is always kept. turn: 0 for a full search, 1+ for a quicker one.
 */
export function solveCeiling(problem, turn = 0) {
  const { sport, slots } = problem;
  const toPicks = l => l.map(x => ({ p: x.player, mult: slots[x.slot].mult || 1 }));
  const score = l => l.reduce((s, x) => s + x.points, 0) + TOP_1[sport] * Math.sqrt(lineupVariance(sport, toPicks(l)));
  // Re-solve with points raised by each player's share of the upside, given the current lineup.
  const improve = (from, stack) => {
    const picks = toPicks(from), rate = TOP_1[sport] / (2 * Math.sqrt(lineupVariance(sport, picks)));
    const bonus = p => {
      const sd = Math.sqrt(variance(sport, p));
      const shared = picks.reduce((s, x) => (x.p.id === p.id ? s : s + 2 * x.mult * Math.sqrt(variance(sport, x.p)) * link(sport, p, x.p)), 0);
      return mult => rate * (mult * mult * sd * sd + mult * sd * shared);
    };
    const real = new Map();
    const players = problem.players.map(p => {
      const add = bonus(p);
      real.set(p.id, p);
      return { ...p, options: p.options.map(o => ({ ...o, points: o.points > 0 ? o.points + add(slots[o.slot].mult || 1) : o.points })) };
    });
    return solve({ ...problem, players, stack })?.map(x => {
      const player = real.get(x.player.id);
      return { ...x, player, points: player.options.find(o => o.slot === x.slot).points };
    }) || null;
  };

  const all = problem.stack || sport === 'NBA' || problem.showdown ? [problem.stack || null] : STACKS;
  const stacks = turn && all.length > 1 ? [all[1 + (turn % 4)]] : all;
  let best = null, top = -Infinity;
  for (const stack of stacks) {
    let lineup = solve({ ...problem, stack });
    for (let round = 0; lineup && round < (turn ? 2 : 4); round++) {
      const s = score(lineup);
      if (s > top) { top = s; best = lineup; }
      const next = improve(lineup, stack);
      if (!next || score(next) <= s + 1e-3) break;
      lineup = next;
      if (score(lineup) > top) { top = score(lineup); best = lineup; }
    }
  }
  return best;
}
