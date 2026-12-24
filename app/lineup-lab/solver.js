// Exact lineup optimizer. Dynamic programming over (which roster spots are filled, salary spent), adding
// one player at a time, so the result is the highest projected lineup possible, not a good guess.
//
// problem: { cap, order: [slot...], slots: [{count}], minGames, minTeams,
//            players: [{ id, team, game, start, locked, options: [{ slot, salary, points }] }],
//            stack: { own: { 'WR/TE': 2 }, opp: { 'WR/TE': 1 } } } - optional: at least these players from the quarterback's
//            own team and his opponent. Players then also need pos and opp.

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

export function solve(problem) {
  if (problem.stack) return solveStack(problem);
  const cuts = [];
  for (;;) {
    const lineup = solveWithCuts(problem, cuts);
    if (!lineup) return null;
    // Contest rules need several games/teams. Rarely broken, so only add a rule once it is:
    // "at least one player from outside these teams".
    const broken = [['game', problem.minGames], ['team', problem.minTeams]].find(([k, min]) =>
      new Set(lineup.picks.map(x => x.player[k])).size < (min || 1));
    if (!broken) return orderForLateSwap(problem, lineup);
    if (cuts.length >= 5) return null;
    const used = new Set(lineup.picks.map(x => x.player[broken[0]]));
    cuts.push(p => !used.has(p[broken[0]]));
  }
}

/** The best lineup containing a stack. A quick pass gives the most any stack could lead to; then the most promising
 *  are solved exactly until none of the rest can win. */
function solveStack(problem) {
  const { slots, players } = problem;
  const open = { ...problem, stack: null, players: players.map(p => ({ ...p, locked: false })) };
  const table = fillTable(open, [], false);
  const full = slots.map(s => s.count);
  const limit = members => { // over every way to seat them, points plus the best the other spots could add
    let top = -Infinity;
    const seat = (i, left, points, salary) => {
      if (i === members.length) { top = Math.max(top, points + table.best(left, problem.cap - salary)); return; }
      for (const o of members[i].options) if (left[o.slot]) { left[o.slot]--; seat(i + 1, left, points + o.points, salary + o.salary); left[o.slot]++; }
    };
    seat(0, full.slice(), 0, 0);
    return top;
  };
  const live = players.filter(p => p.locked || p.options.some(o => o.points > 0));
  const stacks = [];
  for (const qb of live.filter(p => p.pos === 'QB')) {
    let sets = [[qb]];
    for (const [side, team] of [['own', qb.team], ['opp', qb.opp]]) {
      for (const [pos, n] of Object.entries(problem.stack[side] || {})) {
        const groups = choose(live.filter(p => p.team === team && pos.split('/').includes(p.pos)), n);
        sets = sets.flatMap(s => groups.map(g => [...s, ...g]));
      }
    }
    for (const set of sets) stacks.push({ set, limit: limit(set) });
  }
  stacks.sort((a, b) => b.limit - a.limit);
  let best = null, bestPoints = -Infinity;
  for (const { set, limit: most } of stacks) {
    if (most <= bestPoints + 1e-3) break;
    const ids = new Set(set.map(p => p.id));
    // With the stack settled, its quarterback is the only one who can play.
    const lineup = solve({ ...problem, stack: null, players: players.map(p => (ids.has(p.id) ? { ...p, locked: true } : p)) });
    const points = lineup ? lineup.reduce((s, x) => s + x.points, 0) : -Infinity;
    if (points > bestPoints) { best = lineup; bestPoints = points; }
  }
  return best;
}

function choose(list, n) {
  if (!n) return [[]];
  return list.flatMap((x, i) => choose(list.slice(i + 1), n - 1).map(rest => [x, ...rest]));
}

function solveWithCuts(problem, cuts) {
  return fillTable(problem, cuts, true).lineup();
}

function fillTable(problem, cuts, traceable) {
  const { cap, slots } = problem;
  const spots = slots.reduce((n, s) => n + s.count, 0);
  const F = 1 << cuts.length;
  let players = problem.players
    .map(p => ({ player: p, flags: cuts.reduce((f, c, i) => f | (c(p) ? 1 << i : 0), 0), options: p.options.filter(o => o.salary <= cap) }))
    .filter(p => p.player.locked || p.options.some(o => o.points > 0));
  players = prune(players, spots);

  const unit = players.flatMap(p => p.options).reduce((g, o) => gcd(g, o.salary), cap) || 1;
  const W = cap / unit + 1;
  const stride = [];
  let M = 1;
  for (const s of slots) { stride.push(M); M *= s.count + 1; }
  const filled = (m, g) => Math.floor(m / stride[g]) % (slots[g].count + 1);

  const best = new Float32Array(M * F * W).fill(-Infinity);
  best.fill(0, 0, W); // nothing picked, no flags: 0 points at any budget
  const choices = [];
  for (const { player, flags, options } of players) {
    const choice = traceable ? new Uint8Array(M * F * W) : null;
    // Highest state first, so every source still excludes this player.
    for (let m = M - 1; m >= 0; m--) {
      for (let f = 0; f < F; f++) {
        const at = (m * F + f) * W;
        if (player.locked) best.fill(-Infinity, at, at + W); // must be taken: "skip" isn't allowed
        if ((f & flags) !== flags) continue;
        for (let o = 0; o < options.length; o++) {
          const { slot, salary, points } = options[o];
          if (!filled(m, slot)) continue;
          const w0 = salary / unit;
          // Any earlier flag set that becomes f once this player's flags are added.
          for (let sub = flags; ; sub = (sub - 1) & flags) {
            const f0 = (f & ~flags) | sub;
            const from = ((m - stride[slot]) * F + f0) * W;
            const code = o * F + f0 + 1;
            for (let w = w0; w < W; w++) {
              const v = best[from + w - w0] + points;
              if (v > best[at + w]) { best[at + w] = v; if (choice) choice[at + w] = code; }
            }
            if (!sub) break;
          }
        }
      }
    }
    choices.push(choice);
  }

  return {
    /** Most points from exactly these open spots within a budget. */
    best: (counts, budget) => (budget < 0 ? -Infinity : best[counts.reduce((m, n, g) => m + n * stride[g], 0) * F * W + Math.floor(budget / unit)]),
    lineup,
  };

  function lineup() {
  let m = M - 1, f = F - 1, w = W - 1;
  if (best[(m * F + f) * W + w] === -Infinity) return null;
  const picks = [];
  for (let i = players.length - 1; i >= 0; i--) {
    const code = choices[i][(m * F + f) * W + w];
    if (!code) continue;
    const option = players[i].options[Math.floor((code - 1) / F)];
    picks.push({ player: players[i].player, ...option });
    m -= stride[option.slot]; f = (code - 1) % F; w -= option.salary / unit;
  }
  return { picks };
  }
}

// Drops players who can't be in an optimal lineup: if at least as many players as there are roster spots
// are each cheaper-or-equal, better-or-equal and eligible everywhere he is, one of them is always free.
function prune(players, spots) {
  const total = p => p.options.reduce((s, o) => s + o.points, 0);
  const cost = p => p.options.reduce((s, o) => s + o.salary, 0);
  const beats = (a, b) => (a.flags & b.flags) === b.flags
    && b.options.every(o => a.options.some(x => x.slot === o.slot && x.salary <= o.salary && x.points >= o.points));
  const sorted = players.map(p => ({ p, t: total(p) / p.options.length, c: cost(p) / p.options.length }))
    .sort((a, b) => b.t - a.t || a.c - b.c || b.p.options.length - a.p.options.length).map(x => x.p);
  const kept = [];
  for (const p of sorted) {
    let n = 0;
    if (!p.player.locked) for (const q of kept) if (beats(q, p) && ++n >= spots) break;
    if (n < spots) kept.push(p);
  }
  return kept;
}

// Same players and points, but with the latest games in the most flexible spots (e.g. UTIL), which leaves
// more swap options if someone is ruled out late.
function orderForLateSwap(problem, { picks }) {
  const { order, players } = problem;
  const flex = problem.slots.map((_, g) => players.filter(p => p.options.some(o => o.slot === g)).length);
  const starts = [...new Set(picks.map(x => x.player.start))].sort();
  let bestScore = -Infinity, best = null;
  const cur = new Array(order.length);
  const free = new Set(picks);
  const walk = (i, score) => {
    if (i === order.length) { if (score > bestScore) { bestScore = score; best = cur.slice(); } return; }
    for (const x of [...free]) {
      const o = x.player.options.find(q => q.slot === order[i] && q.salary === x.salary && q.points === x.points);
      // Identical spots (WR, WR, WR) in one order only.
      if (!o || (i && order[i - 1] === order[i] && picks.indexOf(cur[i - 1].src) > picks.indexOf(x))) continue;
      free.delete(x);
      cur[i] = { player: x.player, ...o, src: x };
      walk(i + 1, score + starts.indexOf(x.player.start) * flex[order[i]]);
      free.add(x);
    }
  };
  walk(0, 0);
  return best.map(({ src, ...x }) => x);
}

/** Lineup 1 is the true optimum. The rest re-solve with projections shaken a little, for variety. */
export function buildLineups(problem, count, { spread = 0.12, seed = 1, onLineup, solveOne = solve } = {}) {
  const found = [], seen = new Set();
  let s = seed;
  const rand = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  for (let tries = 0; found.length < count && tries < count * 4; tries++) {
    const p = tries ? {
      ...problem,
      players: problem.players.map(x => { const k = Math.max(0.3, 1 + spread * normal()); return { ...x, options: x.options.map(o => ({ ...o, points: o.points * k })) }; }),
    } : problem;
    const lineup = solveOne(p, tries);
    if (!lineup) { if (!tries) return []; continue; }
    const key = lineup.map(x => `${x.player.id}${problem.slots[x.slot].name === 'CPT' ? 'c' : ''}`).sort().join();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(lineup.map(x => ({ id: x.player.id, slot: x.slot, salary: x.salary })));
    onLineup?.(found);
  }
  return found;
}

export const MIN_GAIN = 0.5; // projected points a swap must add; smaller ones aren't worth the trouble

/**
 * Best swaps for a lineup the user already entered: [{ id, slot }]. Tournament settings choose between swaps, but a swap
 * is only suggested if it raises the projected score. Players need proj. value: how good a lineup is under the settings.
 * Returns the entered lineup when it should stay, or null when it can't be played any more (then use a fresh build).
 */
export function lateSwap(problem, entered, { solveOne = solve, value = l => l.reduce((s, x) => s + x.points, 0) } = {}) {
  const slotOf = new Map(entered.map(x => [x.id, x.slot])), byId = new Map(problem.players.map(p => [p.id, p]));
  const lineup = entered.map(x => { const player = byId.get(x.id), o = player?.options.find(q => q.slot === x.slot); return o ? { player, ...o } : null; });
  if (problem.players.some(p => p.locked && !slotOf.has(p.id))) return null; // the user wants someone new
  const here = lineup.filter(Boolean);
  const legal = here.length === lineup.length;
  // Keep the chosen stack only if the entered lineup has it.
  const stack = legal && problem.stack && hasStack(here, problem.stack) ? problem.stack : null;
  const projected = l => l.reduce((s, x) => s + x.player.proj * (problem.slots[x.slot].mult || 1), 0);
  const floor = projected(here) + (legal ? MIN_GAIN : 0) - 1e-9;
  const spread = (l, key) => new Set(l.map(x => x.player[key])).size;
  const allowed = l => spread(l, 'game') >= (problem.minGames || 1) && spread(l, 'team') >= (problem.minTeams || 1) && (!stack || hasStack(l, stack));
  const found = [];
  const full = solveOne({ ...problem, stack }, 0);
  if (full && projected(full) >= floor) found.push(full);
  // Changing only one or two players can beat the entered lineup even when a full rebuild gives up points.
  const pools = problem.slots.map((_, slot) => problem.players.flatMap(p => {
    const o = p.locked || slotOf.has(p.id) ? null : p.options.find(q => q.slot === slot);
    return o ? [{ player: p, ...o, up: p.proj * (problem.slots[slot].mult || 1) }] : [];
  }));
  const spots = entered.map((_, k) => k).filter(k => !lineup[k]?.player.locked);
  const broken = spots.filter(k => !lineup[k]);
  for (const a of spots) for (const b of spots) {
    if (b < a || !broken.every(k => k === a || k === b)) continue;
    const rest = lineup.filter((_, k) => k !== a && k !== b);
    const cash = problem.cap - rest.reduce((s, x) => s + x.salary, 0), need = floor - projected(rest);
    let best = null, top = -Infinity;
    for (const x of pools[entered[a].slot]) {
      for (const y of a === b ? [null] : pools[entered[b].slot]) {
        const points = x.points + (y ? y.points : 0);
        if (points <= top || x.salary + (y ? y.salary : 0) > cash || x.up + (y ? y.up : 0) < need || y?.player === x.player) continue;
        const l = y ? [...rest, x, y] : [...rest, x];
        if (allowed(l)) { top = points; best = l; }
      }
    }
    if (best) found.push(best);
  }
  if (!found.length) return legal ? here.map(x => ({ id: x.player.id, slot: x.slot, salary: x.salary })) : null;
  let best = null, top = -Infinity;
  for (const l of found) { const v = value(l); if (v > top) { top = v; best = l; } }
  // Back into roster order.
  const left = [...best].sort((x, y) => (x.player.start < y.player.start ? -1 : 1));
  return problem.order.map(slot => left.splice(left.findIndex(x => x.slot === slot), 1)[0]).map(x => ({ id: x.player.id, slot: x.slot, salary: x.salary }));
}

function hasStack(lineup, { own = {}, opp = {} }) {
  const qb = lineup.find(x => x.player.pos === 'QB')?.player;
  const enough = (team, wants) => Object.entries(wants).every(([pos, n]) => lineup.filter(x => x.player !== qb && x.player.team === team && pos.split('/').includes(x.player.pos)).length >= n);
  return !!qb && enough(qb.team, own) && enough(qb.opp, opp);
}
