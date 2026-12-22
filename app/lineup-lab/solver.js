// Exact lineup optimizer. Dynamic programming over (which roster spots are filled, salary spent), adding
// one player at a time, so the result is the highest projected lineup possible, not a good guess.
//
// problem: { cap, order: [slot...], slots: [{count}], minGames, minTeams,
//            players: [{ id, team, game, start, locked, options: [{ slot, salary, points }] }] }

const gcd = (a, b) => (b ? gcd(b, a % b) : a);

export function solve(problem) {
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

function solveWithCuts(problem, cuts) {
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
    const choice = new Uint8Array(M * F * W);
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
              if (v > best[at + w]) { best[at + w] = v; choice[at + w] = code; }
            }
            if (!sub) break;
          }
        }
      }
    }
    choices.push(choice);
  }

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
export function buildLineups(problem, count, { spread = 0.12, seed = 1, onLineup } = {}) {
  const found = [], seen = new Set();
  let s = seed;
  const rand = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  for (let tries = 0; found.length < count && tries < count * 4; tries++) {
    const p = tries ? {
      ...problem,
      players: problem.players.map(x => { const k = Math.max(0.3, 1 + spread * normal()); return { ...x, options: x.options.map(o => ({ ...o, points: o.points * k })) }; }),
    } : problem;
    const lineup = solve(p);
    if (!lineup) { if (!tries) return []; continue; }
    const key = lineup.map(x => `${x.player.id}${problem.slots[x.slot].name === 'CPT' ? 'c' : ''}`).sort().join();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(lineup.map(x => ({ id: x.player.id, slot: x.slot, salary: x.salary })));
    onLineup?.(found);
  }
  return found;
}
