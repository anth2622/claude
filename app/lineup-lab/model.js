// NBA, NFL and college football projection model: a plain weighted sum, so every projection can be explained.
//
// Weights were fitted on last season and checked on this season's games, which they hadn't seen, then refitted
// on both seasons for use. A far more complex model (boosted trees) did no better on the same games.
//
//   form    recent-weighted fantasy points, pulled toward last season (or salary) when there are few games
//   dvac    fantasy points of absent teammates today, minus how many were absent in the games behind `form`
//   dvacpos same, counting only teammates at the player's position
//   i_min   minutes trending up or down;  i_lmin  same, last game only
//   i_imp   points the betting line expects from the team;  i_fav  the spread
//   i_ret   back after missing 3+ games
//   att/car/tgt  recent pass attempts, carries, targets (catches in college, which has no target counts)

export const WEIGHTS = {
  NBA: {
    all: {
      c: 0.5323,
      formp: 0.9492,
      dvac: 0.069,
      i_min: 0.4146,
      i_lmin: 0.0957,
      i_ret: -0.1764
    }
  },
  NFL: {
    QB: {
      c: 7.3333,
      formp: 0.1268,
      dvacpos: 0.2927,
      i_imp: 0.992,
      i_fav: 0.0917,
      i_ret: -1.8195,
      att: 0.17,
      car: 0.4435
    },
    RB: {
      c: 1.0845,
      formp: 0.2611,
      dvacpos: 0.3469,
      i_imp: 0.6235,
      i_fav: 0.0152,
      i_ret: -0.4162,
      car: 0.424,
      tgt: 0.9857
    },
    WR: {
      c: 0.389,
      formp: 0.3857,
      dvacpos: 0.1256,
      i_imp: 0.5397,
      i_fav: 0.0755,
      i_ret: -0.4214,
      tgt: 0.9273
    },
    TE: {
      c: 0.7377,
      formp: 0.1319,
      dvacpos: 0.1756,
      i_imp: 0.3862,
      i_fav: -0.0176,
      tgt: 1.3675
    }
  },
};

WEIGHTS.CFB = {
  QB: {
    c: 4.7821,
    formp: 0.4619,
    dvacpos: 0.4061,
    i_imp: 0.562,
    i_fav: 0.0256,
    att: 0.014,
    car: 0.4565
  },
  RB: {
    c: 0.6524,
    formp: 0.3884,
    dvacpos: 0.1717,
    i_imp: 0.4635,
    i_fav: -0.0064,
    car: 0.4559,
    tgt: 0.7361
  },
  WR: {
    c: 2.1994,
    formp: 0.4383,
    dvacpos: 0.0066,
    i_imp: 0.2356,
    i_fav: -0.0029,
    tgt: 1.0185
  },
  TE: {
    c: 1.722,
    formp: 0.3592,
    dvacpos: -0.0155,
    i_imp: 0.1355,
    i_fav: 0.0181,
    tgt: 1.0212
  }
};

// NBA starters, fitted on 7,721 player games this season. `up` and `down` are per game-share of starting gained or lost
// (1 = never starts, starting tonight). Points are in minutes at the player's own scoring rate; `props` applies on
// top of sportsbook lines, which already know part of it.
export const STARTING = { up: 5, down: 3.7, props: { up: 3.3, down: 2.8 } };
const MINUTES = { c: 0.78, usual: 0.364, fast: 0.534, last: 0.037, gap: 0.052, back: -0.45, up: 5.9, down: 4.5 };

/** Expected minutes for one player. change: tonight's start (1 or 0) minus how often they usually start. */
export const expectedMinutes = (m, change = 0) => Math.min(42, Math.max(0, MINUTES.c + MINUTES.usual * m.usual + MINUTES.fast * m.fast + MINUTES.last * m.last
  + MINUTES.gap * m.gap + MINUTES.back * m.back + (change > 0 ? MINUTES.up : MINUTES.down) * change));

const DECAY = 0.93, FAST = 0.75;
const SPORT = {
  NBA: { shrink: 4, bench: 15, key: () => 'all' },
  NFL: { shrink: 2, bench: 8, key: pos => pos, leaguePoints: 22.5 },
  CFB: { shrink: 2, bench: 8, key: pos => pos, leaguePoints: 26.14 },
};

const decayed = (games, get, d = DECAY) => { // games newest first
  let num = 0, den = 0, w = 1;
  for (const g of games) { num += w * get(g); den += w; w *= d; }
  return den ? num / den : 0;
};

/**
 * Projects one team. members: [{ id, name, pos, games (newest first), prior, out, doubt }]
 *   prior: expected points before seeing this season (last season's average, or what the salary implies)
 *   out: won't play;  doubt: 0-1 chance of missing
 * Returns Map id -> { value, form, parts: [[label, points]], played, missed, minutes (NBA) }.
 */
export function forecastTeam({ sport, team, members, implied, line }, weights = WEIGHTS[sport]) {
  const cfg = SPORT[sport];
  const events = new Map();
  for (const m of members) for (const g of m.games) if (g.team === team) {
    if (!events.has(g.event)) events.set(g.event, { id: g.event, date: g.date, in: new Set() });
    events.get(g.event).in.add(m.id);
  }
  const order = [...events.values()].sort((a, b) => a.date - b.date);

  // Replay the season: who was missing from each game, and how much they normally produced.
  const past = new Map(members.map(m => [m.id, m.games.slice().reverse()]));
  const before = (m, date, i) => { // form going into game i, if the player was part of the team then
    const games = past.get(m.id).filter(g => g.date < date);
    const last = games.at(-1);
    if (games.length < 4 || last.team !== team) return null;
    const at = order.findIndex(e => e.id === last.event);
    return at >= i - 15 ? decayed(games.reverse(), g => g.pts) : null;
  };
  const missing = order.map((e, i) => {
    const t = { all: 0 };
    for (const m of members) {
      if (e.in.has(m.id)) continue;
      const pts = before(m, e.date, i);
      if (pts !== null) { t.all += pts; t[m.pos] = (t[m.pos] || 0) + pts; }
    }
    return t;
  });
  const missingAt = new Map(order.map((e, i) => [e.id, missing[i]]));

  // Today's absences. Bench players who usually sit count in proportion to how often they sit, as they did above.
  const recent = order.slice(-5);
  const today = members.map(m => {
    const pts = before(m, Infinity, order.length) ?? 0;
    const played = recent.length ? recent.filter(e => e.in.has(m.id)).length / recent.length : null;
    const miss = m.out ? 1 : Math.max(m.doubt || 0, pts < cfg.bench && played !== null ? 1 - played : 0);
    return { m, pts, played, lost: pts * miss };
  });

  const result = new Map();
  for (const { m, played } of today) {
    const w = weights.all || weights[m.pos];
    const n = m.games.length;
    if (!w || !n) continue;
    const key = cfg.key(m.pos);
    const raw = decayed(m.games, g => g.pts);
    const form = (raw * n + (m.prior ?? raw) * cfg.shrink) / (n + cfg.shrink);
    const others = today.filter(t => t.m.id !== m.id && (key === 'all' || t.m.pos === key));
    const mine = m.games.filter(g => missingAt.has(g.event));
    const usual = decayed(mine, g => missingAt.get(g.event)[key] || 0);
    const gap = mine.length ? others.reduce((s, t) => s + t.lost, 0) - usual : 0;
    const lastAt = order.findIndex(e => e.id === m.games[0].event);
    const missed = lastAt < 0 ? 0 : order.length - 1 - lastAt;
    const parts = [];
    let minutes = null;
    let base = (w.c || 0) + w.formp * form;
    for (const k of ['att', 'car', 'tgt']) if (w[k]) base += w[k] * decayed(m.games, g => g[k] || 0);
    parts.push([`Form over ${n} game${n > 1 ? 's' : ''}`, base]);
    const gone = others.filter(t => t.m.out && t.lost >= 5).sort((a, b) => b.lost - a.lost).map(t => t.m.name.split(' ').slice(1).join(' ') || t.m.name);
    parts.push([gap >= 0 && gone.length ? `${gone.slice(0, 2).join(' & ')}${gone.length > 2 ? ` +${gone.length - 2}` : ''} out, compared with recent games`
      : gap >= 0 ? 'Fewer teammates available than in recent games' : 'More teammates available than in recent games', gap * (w.dvac || w.dvacpos || 0)]);
    if (w.i_min) {
      const min = decayed(m.games, g => g.min), total = m.games.reduce((s, g) => s + g.min, 0);
      const rate = total ? m.games.reduce((s, g) => s + g.pts, 0) / total : 0;
      minutes = { usual: min, fast: decayed(m.games, g => g.min, FAST), last: m.games[0].min, gap, back: missed >= 3 ? Math.min(missed, 10) : 0, rate };
      const trend = rate * (w.i_min * (decayed(m.games, g => g.min, FAST) - min) + w.i_lmin * (m.games[0].min - min));
      parts.push([trend >= 0 ? 'Playing more minutes lately' : 'Playing fewer minutes lately', trend]);
    }
    if (w.i_imp && implied > 0) parts.push([`Team expected to score ${implied.toFixed(1)}`, form * (w.i_imp * (implied / cfg.leaguePoints - 1) + w.i_fav * line / 10)]);
    if (w.i_ret && missed >= 3) parts.push([`Back after missing ${missed} games`, w.i_ret * form * Math.min(missed, 10) / 10]);
    result.set(m.id, { value: Math.max(0, parts.reduce((s, x) => s + x[1], 0)), form: raw, parts, played, missed, minutes });
  }
  return result;
}
