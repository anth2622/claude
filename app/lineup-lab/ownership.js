// Best guess at how many opponents will pick each player in a big tournament.
//
// Simulates a crowd: random legal lineups, where better-projected ones come up more often, then counts how often
// each player appears. Tuned on seven real contests (4 NBA, 2 NFL, 1 college football; December 2026). Leaving out each
// contest in turn, the tuned settings were closer than the old guesses every time. The other sports' HEAT is still a guess.

// Points of difference that make a lineup about 2.7 times as popular. Lower means everyone picks the same players.
const HEAT = { NBA: 1.5, CBB: 2.5, NFL: 1.6, CFB: 2.5, NHL: 1.5, MLB: 2, SOC: 2 };
const ONE_GAME = 2; // fewer choices, so small differences matter less
// Real entries chase players projected above their season average (a bigger role, teammates out), some more than others.
// chase: how much of that jump is counted a second time.
const CROWDS = [{ share: 0.65, chase: 0.08, heat: 1 }, { share: 0.35, chase: 0.3, heat: 1.7 }];
const STEPS = 400000;

/** What the estimate needs from a slate, small enough to hand to a worker. Uses the app's projections, not the user's edits. */
export const crowdView = ({ sport, showdown, slots, order, cap, minGames, minTeams, players }) => ({
  sport, showdown, slots, order, cap, minGames, minTeams,
  players: players.map(p => ({ id: p.id, proj: p.model, fppg: p.fppg, disabled: p.disabled, game: p.game, team: p.team, options: p.options.map(o => ({ slot: o.slot, salary: o.salary })) })),
});

/** Sets p.own (0-1) on every player, or null if it can't be estimated. Same slate in, same answer out. */
export function estimateOwnership(slate, steps = STEPS, heat = (HEAT[slate.sport] || 2.5) * (slate.showdown ? ONE_GAME : 1)) {
  const { players, slots, order, cap, minGames = 1, minTeams = 1 } = slate;
  for (const p of players) p.own = null;
  const total = new Float64Array(players.length);
  for (const crowd of CROWDS) {
    const points = p => (p.proj > 0 ? Math.max(0.1 * p.proj, p.proj + crowd.chase * (p.proj - (p.fppg || p.proj))) : 0);
    const bySlot = slots.map((s, slot) => players.flatMap((p, i) => {
      const o = p.disabled || !(points(p) > 0) ? null : p.options.find(x => x.slot === slot);
      return o ? [{ i, salary: o.salary, points: points(p) * s.mult, game: p.game, team: p.team }] : [];
    }));
    const seen = simulate(bySlot, order, { cap, minGames, minTeams, heat: heat * crowd.heat, steps, count: players.length });
    if (!seen) return;
    seen.forEach((v, i) => { total[i] += v * crowd.share; });
  }
  players.forEach((p, i) => { p.own = total[i]; });
}

function simulate(bySlot, order, { cap, minGames, minTeams, heat, steps, count }) {
  const random = seeded(7);
  const lineup = start(bySlot, order, cap);
  if (!lineup) return null;
  const used = new Uint8Array(count), since = new Float64Array(count), seen = new Float64Array(count);
  lineup.forEach(x => { used[x.i] = 1; });
  let salary = lineup.reduce((s, x) => s + x.salary, 0);
  const warmup = steps * 0.1;
  const spread = key => new Set(lineup.map(x => x[key])).size;
  for (let step = 0; step < steps; step++) {
    // Change one or two spots at once; two lets money move between spots when the cap is tight.
    const a = Math.floor(random() * order.length), b = random() < 0.6 ? Math.floor(random() * order.length) : a;
    const oldA = lineup[a], oldB = lineup[b];
    const newA = pick(bySlot[order[a]], random), newB = a === b ? newA : pick(bySlot[order[b]], random);
    const gain = newA.points - oldA.points + (a === b ? 0 : newB.points - oldB.points);
    const cost = newA.salary - oldA.salary + (a === b ? 0 : newB.salary - oldB.salary);
    if (salary + cost > cap || (a !== b && newA.i === newB.i)) continue;
    if (gain < 0 && random() >= Math.exp(gain / heat)) continue;
    const free = x => !used[x.i] || x.i === oldA.i || x.i === oldB.i;
    if (!free(newA) || !free(newB)) continue;
    lineup[a] = newA; lineup[b] = newB;
    if ((minGames > 1 && spread('game') < minGames) || (minTeams > 1 && spread('team') < minTeams)) { lineup[a] = oldA; lineup[b] = oldB; continue; }
    const at = Math.max(step, warmup);
    for (const x of a === b ? [oldA] : [oldA, oldB]) { used[x.i] = 0; seen[x.i] += at - Math.max(since[x.i], warmup); }
    for (const x of a === b ? [newA] : [newA, newB]) { used[x.i] = 1; since[x.i] = at; }
    salary += cost;
  }
  for (const x of lineup) seen[x.i] += steps - Math.max(since[x.i], warmup);
  return seen.map(v => v / (steps - warmup));
}

/** Any legal lineup to begin from: the cheapest players, hardest spots first. */
function start(bySlot, order, cap) {
  const lineup = new Array(order.length), used = new Set();
  let salary = 0;
  for (const at of order.map((_, i) => i).sort((a, b) => bySlot[order[a]].length - bySlot[order[b]].length)) {
    const x = bySlot[order[at]].filter(c => !used.has(c.i)).sort((a, b) => a.salary - b.salary)[0];
    if (!x) return null;
    lineup[at] = x;
    used.add(x.i);
    salary += x.salary;
  }
  return salary <= cap ? lineup : null;
}

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** Repeatable random numbers (mulberry32). */
function seeded(n) {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// In a tournament a player everyone has is worth less: 7.5% off at 50% owned. On seven real slates this gave up 1% of
// projected points on average and 2% at most; 0.3 gave up as much as 6%.
const FADE = 0.15;
export const tournamentPoints = (points, own) => points * (1 - FADE * (own || 0));
