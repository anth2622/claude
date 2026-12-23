// Keeps score: saves projections before lock, grades them against what happened, and compares them with
// simply using DraftKings' season averages. Pure functions; storage and fetching live in app.js.

const HOUR = 36e5;
const REGULAR = { NBA: 15, NFL: 8, CFB: 8 }; // season average that counts as a regular
const UNGRADED = new Set(['DST', 'K']); // ESPN game logs can't be scored for these
const MIN_NIGHTS = 10;

export const canTrack = sport => sport in REGULAR;

/** The app's own projections (ignoring the user's locks and edits) vs DraftKings' averages, same players. */
export function trackingProblems(slate, now = Date.now()) {
  const { cap, slots, order, minGames, minTeams } = slate;
  const pool = slate.players.filter(p => p.model > 0 && p.fppg > 0 && !p.disabled && Date.parse(p.start) > now);
  const build = points => ({
    cap, slots, order, minGames, minTeams,
    players: pool.map(p => ({ id: p.id, team: p.team, game: p.game, start: p.start, options: p.options.map(o => ({ slot: o.slot, salary: o.salary, points: points(p) * slots[o.slot].mult })) })),
  });
  return { model: build(p => p.model), average: build(p => p.fppg) };
}

export function makeRecord(slate, lineups, now = Date.now(), own = new Map()) {
  const used = new Set([...lineups.model, ...lineups.average].map(x => x.id));
  const row = p => ({ id: p.id, espn: p.espnId || null, name: p.name, pos: p.pos, game: p.game, start: p.start, proj: p.model, avg: p.fppg, own: own.get(p.id) != null ? Math.round(own.get(p.id) * 1000) / 10 : null });
  const compact = l => l.map(x => [x.id, slate.slots[x.slot].mult]);
  return {
    id: slate.id, sport: slate.sport, label: slate.label, type: slate.type, start: slate.start, savedAt: now,
    players: slate.players.filter(p => used.has(p.id) || (p.model > 0 && p.espnId && p.fppg >= REGULAR[slate.sport] && !UNGRADED.has(p.pos))).map(row),
    model: compact(lineups.model), average: compact(lineups.average),
  };
}

const lastStart = r => Math.max(...r.players.map(p => Date.parse(p.start)));
// No game ends sooner than this; after it, gradeRecord checks that each one is really final.
export const isDue = (r, now = Date.now()) => !r.graded && now > lastStart(r) + 2 * HOUR;

export const waitingFor = (r, now = Date.now()) => (now < Date.parse(r.start) ? 'Not started'
  : now < lastStart(r) + 2 * HOUR ? 'Games in progress' : 'Waiting for final results');

/** logs: espn id -> games; finals: ids of finished games. Returns the graded record, or null if results aren't posted yet. */
export function gradeRecord(r, logs, finals, now = Date.now()) {
  const gameOf = p => (logs[p.espn] || []).find(g => finals.has(String(g.event)) && Math.abs(g.date - Date.parse(p.start)) < 6 * HOUR);
  const seen = {};
  for (const p of r.players) if (gameOf(p)) seen[p.game] = (seen[p.game] || 0) + 1;
  const missing = [...new Set(r.players.map(p => p.game))].filter(g => !(seen[g] >= 2));
  if (missing.length && now < lastStart(r) + 72 * HOUR) return null; // later than that: postponed
  // Played game but no line in the log: the player sat, which is a real zero.
  const actual = p => (missing.includes(p.game) || !p.espn || UNGRADED.has(p.pos) ? null : gameOf(p)?.pts ?? 0);
  const byId = new Map(r.players.map(p => [String(p.id), p]));
  const score = lineup => {
    let sum = 0;
    for (const [id, mult] of lineup) {
      const p = byId.get(String(id));
      if (UNGRADED.has(p.pos)) continue;
      const a = actual(p);
      if (a === null) return null;
      sum += a * mult;
    }
    return Math.round(sum * 10) / 10;
  };
  const expected = r.model.reduce((s, [id, mult]) => { const p = byId.get(String(id)); return s + (UNGRADED.has(p.pos) ? 0 : p.proj * mult); }, 0);
  const model = score(r.model), average = score(r.average);
  return {
    id: r.id, sport: r.sport, label: r.label, type: r.type, start: r.start, graded: true,
    lineup: model === null || average === null ? null : { expected: Math.round(expected * 10) / 10, model, average },
    players: r.players.filter(p => p.avg >= REGULAR[r.sport] && actual(p) !== null)
      .map(p => ({ id: p.id, own: p.own ?? null, key: `${p.espn}@${p.start.slice(0, 13)}`, night: p.start, name: p.name, proj: p.proj, avg: p.avg, actual: actual(p) })),
  };
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// Games past midnight UTC belong to the evening before.
const nightOf = iso => new Date(Date.parse(iso) - 10 * HOUR).toISOString().slice(0, 10);

/** Totals for one sport. A player on several slates the same night counts once. */
export function summarize(records, sport) {
  const graded = records.filter(r => r.graded && r.sport === sport);
  const players = new Map();
  for (const r of graded) for (const p of r.players) if (!players.has(p.key)) players.set(p.key, p);
  const list = [...players.values()];
  const lineups = graded.filter(r => r.lineup).map(r => r.lineup);
  const nights = {};
  for (const p of list) (nights[nightOf(p.night)] ??= []).push(Math.abs(p.avg - p.actual) - Math.abs(p.proj - p.actual));
  const gains = Object.values(nights).map(mean);
  // Compare night by night, since players on the same night rise and fall together.
  let verdict = 'early';
  if (gains.length >= MIN_NIGHTS) {
    const m = mean(gains), se = Math.sqrt(gains.reduce((s, g) => s + (g - m) ** 2, 0) / (gains.length - 1) / gains.length);
    verdict = m > 2.2 * se ? 'better' : m < -2.2 * se ? 'worse' : 'same';
  }
  return {
    slates: graded.length, nights: gains.length, minNights: MIN_NIGHTS, players: list.length, verdict,
    missModel: list.length ? mean(list.map(p => Math.abs(p.proj - p.actual))) : null,
    missAverage: list.length ? mean(list.map(p => Math.abs(p.avg - p.actual))) : null,
    bias: list.length ? mean(list.map(p => p.proj - p.actual)) : null,
    lineups: lineups.length,
    wins: lineups.filter(l => l.model > l.average).length, ties: lineups.filter(l => l.model === l.average).length,
    lineupModel: lineups.length ? mean(lineups.map(l => l.model)) : null,
    lineupAverage: lineups.length ? mean(lineups.map(l => l.average)) : null,
  };
}
