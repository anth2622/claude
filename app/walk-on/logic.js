// The career rules: skills, tokens, tasks, seasons, game simulation and the draft. No drawing, no page.
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const pick = (list, r) => list[Math.floor(r() * list.length)];

export const LEVEL_COST = 10;      // tokens per level
export const POINTS_PER_LEVEL = 3; // upgrades each level gives
export const gainAt = n => Math.min(99 - n, n < 60 ? 4 : n < 80 ? 3 : 2); // what one upgrade adds: less as you get great

export const SPORTS = {
  basketball: {
    name: 'Basketball',
    skills: [
      { id: 'shoot', name: 'Shooting', note: 'Bigger green zone on jump shots', w: 0.26 },
      { id: 'finish', name: 'Finishing', note: 'Easier layups. Dunks open at 50', w: 0.22 },
      { id: 'handle', name: 'Handles', note: 'Crossovers, speed and passing', w: 0.2 },
      { id: 'defense', name: 'Defense', note: 'Steals, blocks and tougher contests', w: 0.2 },
      { id: 'stamina', name: 'Stamina', note: 'You tire more slowly', w: 0.12 },
    ],
    positions: {
      guard: { name: 'Guard', note: 'Quick, with a better shot', height: 0.95, boost: { shoot: 4, handle: 8, finish: -2, defense: -2 } },
      forward: { name: 'Forward', note: 'A bit of everything', height: 1.02, boost: { shoot: 2, finish: 3, defense: 3 } },
      center: { name: 'Center', note: 'Tall and strong inside', height: 1.1, boost: { finish: 8, defense: 6, shoot: -4, handle: -6 } },
    },
  },
  football: {
    name: 'Football',
    skills: [
      { id: 'speed', name: 'Speed', note: 'Outrun the defense', w: 0.24 },
      { id: 'moves', name: 'Moves', note: 'Jukes work more often', w: 0.2 },
      { id: 'power', name: 'Power', note: 'Break more tackles', w: 0.18 },
      { id: 'ball', name: 'Ball skills', note: 'Throwing, catching, holding on', w: 0.26 },
      { id: 'stamina', name: 'Stamina', note: 'You tire more slowly', w: 0.12 },
    ],
    positions: {
      quarterback: { name: 'Quarterback', note: 'Read the field and throw', height: 1, yards: 2.4, boost: { ball: 8, power: -4 } },
      runner: { name: 'Running back', note: 'Take the handoff and go', height: 0.96, yards: 1, boost: { power: 6, moves: 4, ball: -6 } },
      receiver: { name: 'Receiver', note: 'Get open and catch it', height: 1, yards: 1, boost: { speed: 6, ball: 3, power: -5 } },
    },
  },
};
export const posOf = s => SPORTS[s.sport].positions[s.who.pos];
export const skillsOf = s => SPORTS[s.sport].skills;
const isFoot = s => s.sport === 'football';

export const COLLEGES = [
  { id: 'harbor', name: 'Harbor State', nick: 'Herons', color: '#1257a8', trim: '#ffd23f', str: 58 },
  { id: 'redrock', name: 'Redrock Tech', nick: 'Scorpions', color: '#c22f1f', trim: '#ffffff', str: 56 },
  { id: 'cedar', name: 'Cedar Valley', nick: 'Otters', color: '#0b6b57', trim: '#ffe08a', str: 53 },
  { id: 'lakemont', name: 'Lakemont', nick: 'Moose', color: '#6b3fa0', trim: '#ffd23f', str: 51 },
  { id: 'copper', name: 'Copper Canyon', nick: 'Coyotes', color: '#b3541e', trim: '#fff1d6', str: 50 },
  { id: 'northfork', name: 'Northfork', nick: 'Yaks', color: '#23395b', trim: '#8fd3ff', str: 48 },
  { id: 'granite', name: 'Granite Hill', nick: 'Goats', color: '#3d4450', trim: '#ff9f43', str: 46 },
  { id: 'bayou', name: 'Bayou Southern', nick: 'Pelicans', color: '#8a1547', trim: '#ffd9e6', str: 44 },
];
export const PROS = [
  { id: 'ny', name: 'New York', nick: 'Foxes', color: '#d9480f', trim: '#ffffff', str: 76 },
  { id: 'la', name: 'Los Angeles', nick: 'Waves', color: '#0077a8', trim: '#ffe066', str: 75 },
  { id: 'chi', name: 'Chicago', nick: 'Gales', color: '#a51931', trim: '#f5f5f5', str: 71 },
  { id: 'mia', name: 'Miami', nick: 'Tides', color: '#c2257a', trim: '#7ff0e0', str: 70 },
  { id: 'den', name: 'Denver', nick: 'Peaks', color: '#24407a', trim: '#ffc947', str: 68 },
  { id: 'sea', name: 'Seattle', nick: 'Orcas', color: '#14624f', trim: '#e8fff4', str: 66 },
  { id: 'bos', name: 'Boston', nick: 'Lanterns', color: '#3b2a75', trim: '#ffd23f', str: 64 },
  { id: 'aus', name: 'Austin', nick: 'Bats', color: '#38302e', trim: '#ff9f43', str: 62 },
];
const GRID = [['Sharks', '#0f7ea3', '#ffffff'], ['Stallions', '#a3201d', '#ffd23f'], ['Ironmen', '#3b4048', '#ffb000'], ['Vipers', '#5a2a91', '#c8f560'], ['Outlaws', '#7a3b12', '#ffe9c7'], ['Storm', '#1f4e9c', '#d7e6ff'], ['Lumberjacks', '#1d5b3a', '#ffcf70'], ['Rockets', '#c4460b', '#ffffff']];
const FOOTBALL_PROS = PROS.map((t, i) => ({ ...t, id: t.id, nick: GRID[i][0], color: GRID[i][1], trim: GRID[i][2] }));
export const LEAGUES = {
  basketball: {
    college: { name: 'College', minutes: 40, periods: 2, make: 0.38, par: 50, guard: 38, points: 70, teams: COLLEGES, title: 'College championship' },
    pro: { name: 'Pro', minutes: 48, periods: 4, make: 0.45, par: 69, guard: 62, points: 99, teams: PROS, title: 'Pro championship' },
  },
  football: {
    college: { name: 'College', minutes: 60, periods: 4, make: 0.029, par: 50, guard: 38, points: 24, teams: COLLEGES, title: 'College championship' },
    pro: { name: 'Pro', minutes: 60, periods: 4, make: 0.029, par: 69, guard: 62, points: 24, teams: FOOTBALL_PROS, title: 'Pro championship' },
  },
};
export const leagueOf = s => LEAGUES[s.sport][s.league];
export const ROUNDS = 10;
export const MAX_PRO_YEARS = 15;

// `have` gives progress, `need` the target. Repeating tasks pay every time the target is passed again.
const SHARED = [
  { id: 'debut', name: 'Play in your first college game', pay: 2, have: s => s.count.games, need: 1 },
  { id: 'firstWin', name: 'Win your first college game', pay: 5, have: s => s.count.collegeWins, need: 1 },
  { id: 'minutes', name: 'Play more than 5 minutes in a game', pay: 3, have: s => s.best.min, need: 6 },
  { id: 'wins5', pay: 10, have: s => s.count.wins, need: 5, repeat: true },
  { id: 'title', name: 'Win the championship', pay: 25, have: s => s.count.titles, need: 1, repeat: true },
];
const LATER = [
  { id: 'streak3', name: 'Win 3 games in a row', pay: 4, have: s => s.best.streak, need: 3 },
  { id: 'starter', name: 'Play 25 minutes in a game', pay: 5, have: s => s.best.min, need: 25 },
  { id: 'playoffs', name: 'Make the playoffs', pay: 5, have: s => s.count.playoffs, need: 1 },
  { id: 'drafted', name: 'Get drafted by a pro team', pay: 8, have: s => s.count.drafted, need: 1 },
  { id: 'proWin', name: 'Win your first pro game', pay: 5, have: s => s.count.proWins, need: 1 },
];
const HOOPS = [
  { id: 'bucket', name: 'Score your first points', pay: 2, have: s => s.count.pts, need: 1 },
  { id: 'steal', name: 'Get a steal', pay: 2, have: s => s.count.stl, need: 1 },
  { id: 'block', name: 'Block a shot', pay: 2, have: s => s.count.blk, need: 1 },
  { id: 'ten', name: 'Score 10 points in a game', pay: 4, have: s => s.best.pts, need: 10 },
  { id: 'career', name: 'Score 50 career points', pay: 3, have: s => s.count.pts, need: 50, repeat: true },
  { id: 'dunk', name: 'Throw down a dunk', pay: 3, have: s => s.count.dunk, need: 1 },
  { id: 'ast5', name: 'Get 5 assists in a game', pay: 4, have: s => s.best.ast, need: 5 },
  { id: 'clutch', name: 'Win a game with the last shot', pay: 6, have: s => s.count.clutch, need: 1 },
  { id: 'twenty', name: 'Score 20 points in a game', pay: 6, have: s => s.best.pts, need: 20 },
  { id: 'dd', name: 'Get a double-double', pay: 6, have: s => s.count.dd, need: 1 },
  { id: 'thirty', name: 'Score 30 points in a game', pay: 8, have: s => s.best.pts, need: 30 },
];
const gridiron = y => [
  { id: 'td1', name: 'Get your first touchdown', pay: 3, have: s => s.count.td, need: 1 },
  { id: 'long20', name: 'Break a 20-yard play', pay: 3, have: s => s.best.long, need: 20 },
  { id: 'yds1', name: `Gain ${50 * y} yards in a game`, pay: 4, have: s => s.best.yds, need: 50 * y },
  { id: 'career', name: `Gain ${250 * y} career yards`, pay: 3, have: s => s.count.yds, need: 250 * y, repeat: true },
  { id: 'td2', name: 'Get 2 touchdowns in a game', pay: 5, have: s => s.best.td, need: 2 },
  { id: 'clutch', name: 'Win a game on the last drive', pay: 6, have: s => s.count.clutch, need: 1 },
  { id: 'yds2', name: `Gain ${120 * y} yards in a game`, pay: 6, have: s => s.best.yds, need: 120 * y },
  { id: 'td4', name: 'Get 4 touchdowns in a game', pay: 8, have: s => s.best.td, need: 4 },
];
export function tasksOf(s) {
  const own = isFoot(s) ? gridiron(posOf(s).yards > 2 ? 2 : 1) : HOOPS;
  return [...SHARED.map(t => t.name ? t : { ...t, name: `Win 5 ${s.sport} games` }), ...own, ...LATER];
}

// One small goal per game, set by the coach.
const CHALLENGES = {
  basketball: [
    { id: 'c-score', text: 'Score at least 2 points', ok: b => b.pts >= 2, from: 0 },
    { id: 'c-safe', text: 'Play with no turnovers', ok: b => b.to === 0, from: 0 },
    { id: 'c-stop', text: 'Get a steal or a block', ok: b => b.stl + b.blk >= 1, from: 0 },
    { id: 'c-pass', text: 'Get 2 assists', ok: b => b.ast >= 2, from: 10 },
    { id: 'c-three', text: 'Hit a three-pointer', ok: b => b.three >= 1, from: 10 },
    { id: 'c-eight', text: 'Score 8 points', ok: b => b.pts >= 8, from: 25 },
    { id: 'c-fifteen', text: 'Score 15 points', ok: b => b.pts >= 15, from: 55 },
    { id: 'c-all', text: 'Get 5 rebounds and 3 assists', ok: b => b.reb >= 5 && b.ast >= 3, from: 55 },
  ],
  football: [
    { id: 'f-safe', text: 'Play with no turnovers', ok: b => b.to === 0, from: 0 },
    { id: 'f-ten', text: 'Break a 10-yard play', ok: b => b.long >= 10, from: 0 },
    { id: 'f-yds', text: 'Gain 20 yards', ok: b => b.yds >= 20, from: 0 },
    { id: 'f-td', text: 'Get a touchdown', ok: b => b.td >= 1, from: 8 },
    { id: 'f-long', text: 'Break a 25-yard play', ok: b => b.long >= 25, from: 25 },
    { id: 'f-td2', text: 'Get 2 touchdowns', ok: b => b.td >= 2, from: 40 },
  ],
};
export const CHALLENGE_PAY = 2;
export const challengeOf = s => CHALLENGES[s.sport].find(c => c.id === s.challenge) || CHALLENGES[s.sport][0];

export const overall = s => Math.round(skillsOf(s).reduce((n, k) => n + s.skills[k.id] * k.w, 0));
export const RANKS = [[88, 'Legend'], [78, 'Superstar'], [68, 'Star'], [58, 'Starter'], [48, 'Sixth man'], [38, 'Role player'], [0, 'Benchwarmer']];
export const rankOf = o => RANKS.find(r => o >= r[0])[1];

const zeros = keys => Object.fromEntries(keys.split(' ').map(k => [k, 0]));
const LINE = 'pts reb ast stl blk dunk yds td plays good to clutch'; // what adds up over a career
export function newCareer(sport, who, r = Math.random) {
  const skills = Object.fromEntries(SPORTS[sport].skills.map(k => [k.id, k.id === 'stamina' ? 32 : 28]));
  for (const [k, n] of Object.entries(SPORTS[sport].positions[who.pos].boost)) skills[k] += n;
  const s = {
    v: 1, sport, who: { ...who }, skills, level: 1, tokens: 0, earned: 0, points: 0,
    league: 'college', year: 1, team: who.team, trust: 4, paid: {},
    count: zeros(LINE + ' games wins collegeWins proWins titles dd playoffs drafted streak'),
    best: zeros('pts ast reb min streak yds td long'),
    history: [], retired: false, draft: null,
  };
  s.season = newSeason(s, r);
  setChallenge(s, r);
  return s;
}

function setChallenge(s, r) { s.challenge = pick(CHALLENGES[s.sport].filter(c => c.from <= s.trust), r).id; }

// ---------- Tokens and levels
export function payTasks(s) {
  const got = [];
  for (const t of tasksOf(s)) {
    const times = t.repeat ? Math.floor(t.have(s) / t.need) : +(t.have(s) >= t.need);
    for (let n = s.paid[t.id] || 0; n < times; n++) { got.push({ name: t.name, pay: t.pay }); s.paid[t.id] = n + 1; }
  }
  for (const g of got) addTokens(s, g.pay);
  return got;
}
export function addTokens(s, n) { s.tokens += n; s.earned += n; }
export function taskProgress(s, t) {
  const have = t.have(s), paid = s.paid[t.id] || 0;
  if (!t.repeat) return { have: Math.min(have, t.need), need: t.need, done: paid > 0, times: paid };
  return { have: have - paid * t.need, need: t.need, done: false, times: paid };
}
export function levelUp(s) {
  if (s.tokens < LEVEL_COST) return false;
  s.tokens -= LEVEL_COST; s.level++; s.points += POINTS_PER_LEVEL;
  return true;
}
export function upgrade(s, id) {
  if (s.points < 1 || !(s.skills[id] < 99)) return false;
  s.points--; s.skills[id] += gainAt(s.skills[id]);
  return true;
}

// ---------- Seasons
export function schedule(ids) {
  const list = [...ids], half = list.length / 2, rounds = [];
  for (let i = 0; i < list.length - 1; i++) {
    rounds.push(Array.from({ length: half }, (_, j) => {
      const pair = [list[j], list[list.length - 1 - j]];
      return i % 2 ? pair.reverse() : pair; // [home, away]
    }));
    list.splice(1, 0, list.pop());
  }
  return [...rounds, ...rounds.map(g => g.map(([a, b]) => [b, a]))];
}
export function newSeason(s, r = Math.random) {
  const L = leagueOf(s);
  const teams = {};
  for (const t of L.teams) teams[t.id] = { w: 0, l: 0, diff: 0, str: Math.round(t.str + (r() - 0.5) * 6) };
  const ids = L.teams.map(t => t.id).sort(() => r() - 0.5);
  return { teams, rounds: schedule(ids).slice(0, ROUNDS), round: 0, phase: 'season', results: [], bracket: null, champ: null, made: false, stats: blankStats() };
}
const blankStats = () => zeros('g min grade ' + LINE);
export const teamOf = (s, id) => leagueOf(s).teams.find(t => t.id === id);
export const table = s => Object.entries(s.season.teams).map(([id, t]) => ({ id, ...t })).sort((a, b) => b.w - a.w || b.diff - a.diff || (a.id < b.id ? -1 : 1));

export function nextGame(s) {
  const z = s.season;
  const list = z.phase === 'season' ? z.rounds[z.round] : z.phase === 'semis' ? z.bracket.semis : z.phase === 'final' ? [z.bracket.final] : [];
  const g = list.find(p => p.includes(s.team));
  if (!g) return null;
  return { home: g[0] === s.team, opp: g[0] === s.team ? g[1] : g[0],
    label: z.phase === 'season' ? `Game ${z.round + 1} of ${ROUNDS}` : z.phase === 'semis' ? 'Playoff semifinal' : leagueOf(s).title };
}
function simOther(s, a, b, r) {
  const T = s.season.teams, foot = isFoot(s), base = leagueOf(s).points;
  const gap = (T[a].str - T[b].str) * 0.7 + 2 + (r() + r() + r() - 1.5) * 16;
  const lo = Math.max(0, Math.round(base - Math.abs(gap) / 2 + (r() - 0.5) * (foot ? 8 : 12))), hi = lo + Math.round(Math.abs(gap));
  let [x, y] = gap > 0 ? [hi, lo] : [lo, hi];
  if (x === y) r() < 0.5 ? x++ : y++;
  return [x, y];
}
function book(s, a, b, x, y) {
  const T = s.season.teams, [w, l] = x > y ? [a, b] : [b, a];
  T[w].w++; T[l].l++; T[a].diff += x - y; T[b].diff += y - x;
}

// ---------- One game, a minute at a time
export function minutesFor(s) { const m = leagueOf(s).minutes; return Math.round(isFoot(s) ? m * (0.07 + s.trust * 0.0045) : m * (0.08 + s.trust * 0.0078)); }

export function startGame(s, r = Math.random) {
  const next = nextGame(s), L = leagueOf(s), T = L.minutes, half = T / 2, M = minutesFor(s);
  const g = { next, T, L, minute: 0, us: 0, them: 0, on: new Set(), moments: new Map(), energy: 1, extra: 0, ot: 0, over: false, foot: isFoot(s), playoff: s.season.phase !== 'season', gap: 0,
    box: zeros('min long fgm fga three allowed ' + LINE), guard: 0 };
  const Z = s.season.teams;
  g.guard = clamp(L.guard + (Z[next.opp].str - L.par) * 1.1 + (g.playoff ? 4 : 0), 20, 92);
  g.gap = Z[s.team].str - Z[next.opp].str + (next.home ? 2 : -2);
  const starts = s.trust > 50, closes = s.trust > 45;
  for (let h = 0; h < 2; h++) {
    const len = h ? Math.floor(M / 2) : Math.ceil(M / 2);
    const at = h ? (closes ? half - len : Math.floor((half - len) * 0.6)) : starts ? 0 : Math.floor((half - len) * 0.5);
    for (let i = 0; i < len; i++) g.on.add(h * half + at + i + 1);
  }
  const mins = [...g.on].sort((a, b) => a - b), n = g.foot ? clamp(Math.round(M / 7) + 1, 2, 5) : clamp(Math.round(M / 4) + 1, 2, 9);
  for (let i = 0; i < n; i++) g.moments.set(mins[Math.floor((i + 0.5) * mins.length / n)], g.foot ? 'drive' : i % 2 ? 'defense' : 'offense');
  return g;
}

// Plays the next minute. Returns { lines, moment }, where moment is null, 'offense', 'defense' or 'drive'.
export function playMinute(s, g, r = Math.random) {
  if (g.over) return { lines: [], moment: null };
  g.minute++;
  const m = g.minute, on = g.on.has(m), k = s.skills, ovr = overall(s), lines = [], b = g.box, big = posOf(s).height;
  if (on && !g.on.has(m - 1)) lines.push('Coach sends you in.');
  if (!on && g.on.has(m - 1)) lines.push('You head to the bench.');
  const lift = on ? (ovr - g.L.par) * 0.0011 : 0;
  if (g.foot) footballMinute(s, g, on, ovr, lines, r);
  else for (let i = 0; i < 2; i++) {
    if (r() < g.L.make + g.gap * 0.0035 + lift) {
      const p = r() < 0.3 ? 3 : 2;
      g.us += p;
      if (on && r() < 0.08 + ovr * 0.0026) { b.pts += p; b.fgm++; b.fga++; if (p === 3) b.three++; lines.push(`You score ${p}.`); }
      else if (on && r() < 0.05 + k.handle * 0.0026) { b.ast++; lines.push('Your pass sets up a basket.'); }
    } else if (on && r() < 0.05 + ovr * 0.0014) b.fga++;
    if (r() < g.L.make - g.gap * 0.0035 - lift * 0.6) g.them += r() < 0.3 ? 3 : 2;
    else if (on && r() < 0.05 + (big - 0.9) * 0.6 + k.finish * 0.0016) { b.reb++; lines.push('You grab the rebound.'); }
  }
  if (on) { b.min++; g.energy = Math.max(0.35, g.energy - 0.045 + k.stamina * 0.00036); } else g.energy = Math.min(1, g.energy + 0.05);
  let moment = on ? g.moments.get(m) || null : null, last = false;
  // A close finish goes to whoever the coach trusts, or whoever is hot.
  const gap = g.us - g.them, close = g.foot ? gap <= 0 && gap >= -7 : Math.abs(gap) <= 3;
  if (m === g.T && close && (on || b.pts >= 6 || b.td)) {
    moment = g.foot ? 'drive' : gap > 0 ? 'defense' : 'offense'; last = true;
    if (!on) { g.on.add(m); b.min++; lines.push('Coach wants you out there for the last play.'); }
  }
  g.last = last; g.before = gap;
  if (!moment) endCheck(g, lines);
  return { lines, moment, last };
}

function footballMinute(s, g, on, ovr, lines, r) {
  const b = g.box, k = s.skills, role = s.who.pos, qb = role === 'quarterback', lift = on ? (ovr - g.L.par) * 0.0002 : 0;
  const score = p => { const x = r(); return x < p ? 7 : x < p * 1.7 ? 3 : 0; };
  const got = score(g.L.make + g.gap * 0.0006 + lift);
  g.us += got; g.them += score(g.L.make - g.gap * 0.0006);
  if (!on) return;
  if (got === 7 && r() < (qb ? 0.7 : 0.3) * (0.4 + ovr / 130)) { b.td++; lines.push(qb ? 'You throw a touchdown!' : 'You score a touchdown!'); }
  if (r() < (qb ? 0.6 : 0.35)) {
    b.plays++;
    if (role !== 'runner' && r() > 0.35 + k.ball * 0.004) return;
    const y = Math.round(2 + r() * (qb ? 11 : 6) * (0.5 + ovr / 90));
    b.good++; b.yds += y; b.long = Math.max(b.long, y);
    lines.push(`${qb ? 'You complete a pass for' : role === 'runner' ? 'You run for' : 'You catch one for'} ${y} yards.`);
  }
}

// result: { pts, shot, three, dunk, assist, to, stl, blk, allowed } or, for a drive, { plays, good, yds, long, td, to, fg }
export function applyMoment(s, g, x, r = Math.random) {
  const b = g.box, lines = [];
  if (g.foot) {
    for (const k of ['plays', 'good', 'yds']) b[k] += x[k] || 0;
    b.long = Math.max(b.long, x.long || 0); b.td += x.td ? 1 : 0;
    g.us += x.td ? 7 : x.fg ? 3 : 0;
    if (!g.last) { const o = r(), p = 0.3 - g.gap * 0.004; if (o < p) { g.them += 7; lines.push('They answer with a touchdown.'); } else if (o < p + 0.2) { g.them += 3; lines.push('They kick a field goal.'); } }
  }
  if (x.shot) { b.fga++; if (x.pts) { b.fgm++; if (x.three) b.three++; if (x.dunk) b.dunk++; } }
  b.pts += x.pts || 0; b.ast += x.assist ? 1 : 0; b.to += x.to ? 1 : 0; b.stl += x.stl ? 1 : 0; b.blk += x.blk ? 1 : 0; b.allowed += x.allowed ? 1 : 0;
  const made = g.foot ? (x.td || x.yds >= 20 ? 1 : 0) : (x.pts || 0) + (x.assist || 0);
  if (!g.foot) g.us += made; g.them += x.allowed || 0;
  if (g.last && g.before <= 0 && (x.pts || x.td) && g.us > g.them) b.clutch = 1;
  const good = made > 0 || x.stl || x.blk;
  if (good && g.extra < (g.foot ? 4 : 6) && g.minute + 2 <= g.T) { // play well and the coach leaves you in
    let m = g.minute, add = 2;
    while (add && ++m <= g.T) if (!g.on.has(m)) { g.on.add(m); add--; if (!add) g.moments.set(m, g.foot ? 'drive' : x.type === 'offense' ? 'defense' : 'offense'); }
    g.extra += 2;
    if (g.extra === 2) lines.push('Coach likes that. You stay in longer.');
  }
  endCheck(g, lines);
  return lines;
}
function endCheck(g, lines) {
  if (g.minute < g.T) return;
  if (g.us !== g.them) { g.over = true; return; }
  g.ot++; lines.push('Tied up. Overtime!');
  const closer = g.on.has(g.T);
  for (let i = 1; i <= 5; i++) if (closer) g.on.add(g.T + i);
  g.T += 5;
}
export function clockText(g) {
  const reg = g.L.minutes, per = reg / g.L.periods;
  if (g.minute >= reg && g.ot) return `Overtime, ${g.T - g.minute}:00`;
  const p = Math.min(g.L.periods, Math.floor(g.minute / per) + 1);
  return `${g.L.periods === 2 ? ['1st half', '2nd half'][p - 1] : ['1st', '2nd', '3rd', '4th'][p - 1] + ' quarter'}, ${p * per - g.minute}:00`;
}
// How a moment goes without the player's hands on it: used when a game is simmed.
export function autoMoment(s, g, type, r = Math.random) {
  const k = s.skills, d = g.guard;
  if (type === 'drive') {
    const o = overall(s), td = r() < 0.12 + o * 0.0048 - d * 0.0016, to = !td && r() < 0.16 - k.ball * 0.001;
    const yds = td ? 25 + Math.floor(r() * 18) : to ? 0 : Math.floor(r() * 24);
    return { type, plays: 3, good: td ? 3 : 1 + Math.floor(r() * 2), yds, long: Math.ceil(yds * 0.6), td, to, fg: !td && !to && r() < 0.15 + yds * 0.018 };
  }
  if (type === 'offense') {
    const x = r();
    if (x < 0.22) return r() < 0.4 + k.handle * 0.003 ? { type, assist: 2 } : { type, to: r() < 0.4 };
    if (x < 0.5) { const three = r() < 0.6; return { type, shot: true, three, pts: r() < 0.18 + k.shoot * 0.0042 - d * 0.0014 ? (three ? 3 : 2) : 0 }; }
    const hit = r() < 0.25 + k.finish * 0.0055 - d * 0.0015;
    return { type, shot: true, pts: hit ? 2 : 0, dunk: hit && k.finish >= 50 && r() < 0.4 };
  }
  const x = r();
  if (x < 0.04 + k.defense * 0.0016) return { type, stl: true };
  if (x < 0.08 + k.defense * 0.003) return { type, blk: true };
  return { type, allowed: r() < 0.5 + d * 0.002 - k.defense * 0.002 ? (r() < 0.3 ? 3 : 2) : 0 };
}
export function gradeOf(s, b) {
  const n = isFoot(s) ? 4.6 + b.yds / posOf(s).yards * 0.035 + b.td * 0.9 - b.to * 1.1 - b.min * 0.09
    : 5 + b.pts * 0.28 + b.ast * 0.5 + b.reb * 0.2 + (b.stl + b.blk) * 0.8 - b.to * 0.7 - (b.fga - b.fgm) * 0.3 - b.allowed * 0.3 - b.min * 0.15;
  return clamp(Math.round(n * 10) / 10, 1, 10);
}

// Books the result, pays tokens, moves the season on. Returns what the results screen shows.
export function finishGame(s, g, r = Math.random) {
  const z = s.season, b = g.box, won = g.us > g.them, c = s.count, phase = z.phase, opp = g.next.opp;
  const grade = gradeOf(s, b), before = minutesFor(s);
  c.games++; for (const k of LINE.split(' ')) c[k] += b[k];
  if ([b.pts, b.reb, b.ast].filter(n => n >= 10).length > 1) c.dd++;
  if (won) { c.wins++; c[s.league + 'Wins']++; c.streak++; } else c.streak = 0;
  s.best.streak = Math.max(s.best.streak, c.streak);
  for (const k of ['pts', 'reb', 'ast', 'min', 'yds', 'td', 'long']) s.best[k] = Math.max(s.best[k], b[k]);
  z.stats.g++; z.stats.grade += grade; for (const k of ['min', ...LINE.split(' ')]) z.stats[k] += b[k];
  z.results.push({ opp, home: g.next.home, us: g.us, them: g.them, phase });
  const target = clamp((overall(s) - (s.league === 'pro' ? 42 : 27)) * 2, 0, 100);
  s.trust = clamp(s.trust + clamp((grade - 4.6) * 2.4 + (target - s.trust) * 0.12, -7, 12), 0, 100);
  const ch = challengeOf(s), got = [];
  if (ch.ok(b)) { addTokens(s, CHALLENGE_PAY); got.push({ name: `Coach's challenge: ${ch.text}`, pay: CHALLENGE_PAY }); }
  let champion = false;
  if (phase === 'season') {
    for (const [h, a] of z.rounds[z.round]) {
      if (h === s.team || a === s.team) { h === s.team ? book(s, h, a, g.us, g.them) : book(s, h, a, g.them, g.us); } else book(s, h, a, ...simOther(s, h, a, r));
    }
    if (++z.round >= ROUNDS) startPlayoffs(s, r);
  } else if (phase === 'semis') {
    const winners = z.bracket.semis.map(([h, a]) => {
      if (h === s.team || a === s.team) return won ? s.team : opp;
      const [x, y] = simOther(s, h, a, r); return x > y ? h : a;
    });
    z.bracket.final = winners;
    if (won) z.phase = 'final'; else endSeason(s, r);
  } else { champion = won; z.champ = won ? s.team : opp; if (won) c.titles++; z.phase = 'done'; }
  got.push(...payTasks(s));
  setChallenge(s, r);
  return { won, grade, got, champion, box: b, us: g.us, them: g.them, opp, home: g.next.home, phase, minutes: [before, minutesFor(s)], madePlayoffs: phase === 'season' && z.phase === 'semis' };
}
function startPlayoffs(s, r) {
  const z = s.season, t = table(s).slice(0, 4).map(x => x.id);
  z.bracket = { semis: [[t[0], t[3]], [t[1], t[2]]], final: null };
  if (t.includes(s.team)) { z.phase = 'semis'; z.made = true; s.count.playoffs++; return; }
  z.bracket.final = z.bracket.semis.map(([h, a]) => { const [x, y] = simOther(s, h, a, r); return x > y ? h : a; });
  endSeason(s, r);
}
function endSeason(s, r) {
  const z = s.season, [h, a] = z.bracket.final, [x, y] = simOther(s, h, a, r);
  z.champ = x > y ? h : a; z.phase = 'done';
}

// ---------- Between seasons
export const per = (t, k) => { const n = t[k] / Math.max(1, t.g); return k === 'yds' ? Math.round(n).toString() : n.toFixed(1); };
function closeYear(s) {
  const z = s.season, t = z.teams[s.team];
  s.history.push({ league: s.league, year: s.year, team: s.team, w: t.w, l: t.l, champ: z.champ === s.team, made: z.made, stats: z.stats });
}
export function draftPick(s) {
  const z = s.season.stats, stock = overall(s) + (z.g ? z.grade / z.g - 5 : 0) * 3 + s.count.titles * 3;
  return Math.max(1, Math.round(60 - (stock - 52) * 1.45)); // over 60 means undrafted
}
export function nextSeason(s, r = Math.random) {
  if (s.season.phase !== 'done' || (s.league === 'college' ? s.year >= 4 : s.year >= MAX_PRO_YEARS)) return false;
  closeYear(s); s.year++; s.season = newSeason(s, r); setChallenge(s, r);
  return true;
}
export function enterDraft(s, r = Math.random) {
  if (s.league !== 'college' || s.season.phase !== 'done') return null;
  const n = draftPick(s), drafted = n <= 60;
  closeYear(s);
  s.league = 'pro'; s.year = 1;
  const slot = drafted ? Math.floor((n - 1) / 8) : 7; // early picks go to the weaker teams
  s.team = leagueOf(s).teams[clamp(7 - slot + Math.floor(r() * 3) - 1, 0, 7)].id;
  s.trust = drafted ? 8 + (60 - n) * 0.65 : 4;
  s.draft = drafted ? n : 0;
  if (drafted) s.count.drafted++;
  s.season = newSeason(s, r); setChallenge(s, r);
  return { pick: drafted ? n : null, team: s.team, got: payTasks(s) };
}
export function retire(s) {
  if (s.season.stats.g) closeYear(s);
  s.retired = true;
}
export function simGame(s, r = Math.random) {
  const g = startGame(s, r);
  while (!g.over) { const { moment } = playMinute(s, g, r); if (moment) applyMoment(s, g, autoMoment(s, g, moment, r), r); }
  return finishGame(s, g, r);
}
export function valid(s) {
  return !!(s && s.v === 1 && SPORTS[s.sport] && s.who && posOf(s) && LEAGUES[s.sport][s.league] && s.season?.teams?.[s.team] && s.skills && s.count && s.best && s.paid);
}

// ---------- Training camp: each drill is a set of reps scored out of three stars
export const DRILLS = {
  basketball: [
    { id: 'shoot', name: 'Shootaround', text: 'Ten open jump shots. Run anywhere on the court to find your spot. Layups do not count.', reps: 10, goals: [4, 7, 9], unit: 'makes', rep: i => ({ type: 'offense', open: true, spot: [[8.6, 0], [11.4, -5.2], [8, 4.4], [11.4, 5.4], [4.6, 0]][Math.floor(i / 2)] }), score: r => (r.pts && !r.near ? 1 : 0) },
    { id: 'layup', name: 'Fast break', text: 'Beat the chaser and finish at the rim.', reps: 8, goals: [4, 6, 8], unit: 'makes', rep: () => ({ type: 'offense', fast: true }), score: r => (r.pts ? 1 : 0) },
    { id: 'pass', name: 'Find the open man', text: 'Wait for a teammate to get open, then pass.', reps: 8, goals: [5, 7, 8], unit: 'good passes', rep: () => ({ type: 'offense' }), score: r => (r.passed ? 1 : 0) },
    { id: 'duel', name: 'One on one', text: 'Six possessions against a real defender.', reps: 6, goals: [5, 9, 13], unit: 'points', rep: () => ({ type: 'offense', solo: true }), score: r => r.pts || 0 },
    { id: 'stops', name: 'Lockdown', text: 'Eight possessions on defense. Get stops.', reps: 8, goals: [4, 6, 8], unit: 'stops', rep: () => ({ type: 'defense', solo: true }), score: r => (r.allowed ? 0 : 1) },
  ],
  football: [
    { id: 'juke', name: 'Open field', text: 'One tackler, 12 yards. Make him miss.', reps: 8, goals: [3, 5, 7], unit: 'escapes', rep: () => ({ role: 'runner', crew: 'one', goal: 12 }), score: r => (r.td ? 1 : 0) },
    { id: 'throw', name: 'Throwing lanes', text: 'Eight throws with no pass rush. Hit the green man.', reps: 8, goals: [3, 5, 7], unit: 'completions', rep: () => ({ role: 'quarterback', crew: 'cover', goal: 40, catchEnds: true }), score: r => (r.caught ? 1 : 0) },
    { id: 'catch', name: 'Hands', text: 'Run under the ball and time the catch.', reps: 8, goals: [3, 5, 7], unit: 'catches', rep: () => ({ role: 'receiver', crew: 'none', goal: 45, catchEnds: true }), score: r => (r.caught ? 1 : 0) },
    { id: 'gauntlet', name: 'Gauntlet', text: 'Five runs against the full defense.', reps: 5, goals: [20, 35, 60], unit: 'yards', rep: () => ({ role: 'runner', goal: 40 }), score: r => Math.max(0, r.yds) },
    { id: 'redzone', name: 'Red zone', text: 'Six tries from the 7-yard line, at your own position.', reps: 6, goals: [1, 3, 5], unit: 'touchdowns', rep: () => ({ goal: 7 }), score: r => (r.td ? 1 : 0) },
  ],
};
export const starsFor = (d, score) => d.goals.filter(g => score >= g).length;

// ---------- Game scenarios: the end of a close game, at three levels
export const LEVELS = [{ name: 'Rookie', guard: 32 }, { name: 'Starter', guard: 60 }, { name: 'Star', guard: 88 }];
const O = 'offense', D = 'defense';
export const SCENARIOS = {
  basketball: [
    { id: 'buzzer', name: 'Buzzer beater', text: 'Down 1, five seconds left, your ball.', us: 70, them: 71, steps: [O], clock: 5 },
    { id: 'lead', name: 'Protect the lead', text: 'Up 2 in the last minute. Get your stops.', us: 68, them: 66, steps: [D, O, D] },
    { id: 'minute', name: 'One-minute comeback', text: 'Down 4 with a minute to go.', us: 61, them: 65, steps: [O, D, O, D, O] },
    { id: 'extra', name: 'Overtime', text: 'All tied up. Six possessions decide it.', us: 80, them: 80, steps: [D, O, D, O, D, O] },
    { id: 'finals', name: 'Championship game', text: 'Down 7 with two minutes left in the final.', us: 74, them: 81, steps: [O, D, O, D, O, D, O, D, O], big: true },
  ],
  football: [
    { id: 'range', name: 'Get in range', text: 'Down 2. A field goal wins it, but you are 48 yards out.', us: 21, them: 23, steps: [48], answer: 0 },
    { id: 'goal', name: 'Goal to go', text: 'Down 4 at the 8-yard line. Three plays.', us: 17, them: 21, steps: [8], answer: 0 },
    { id: 'last', name: 'Last drive', text: 'Down 5 from the 32. Only a touchdown wins.', us: 20, them: 25, steps: [32], answer: 0 },
    { id: 'shootout', name: 'Shootout', text: 'Tied at 28. Three drives, and they will answer.', us: 28, them: 28, steps: [30, 30, 30], answer: 0.4 },
    { id: 'finals', name: 'Championship game', text: 'Down 13 with three drives left in the final.', us: 14, them: 27, steps: [35, 30, 25], answer: 0.12, big: true },
  ],
};
export function startScenario(def) { return { def, us: def.us, them: def.them, steps: [...def.steps], i: 0, ot: false, over: false, won: false }; }
export function stepScenario(t, x, r = Math.random) {
  const foot = x.type === 'drive', lines = [];
  t.us += foot ? (x.td ? 7 : x.fg ? 3 : 0) : (x.pts || 0) + (x.assist || 0);
  t.them += x.allowed || 0; t.i++;
  if (foot && (t.i < t.steps.length || t.ot)) {
    const o = r(), p = t.ot ? 0.4 : t.def.answer;
    if (o < p) { t.them += 7; lines.push('They answer with a touchdown.'); } else if (o < p + (p ? 0.15 : 0)) { t.them += 3; lines.push('They kick a field goal.'); }
  }
  if (t.i < t.steps.length) return lines;
  if (t.us === t.them) { t.ot = true; t.steps.push(...(foot ? [25] : [O, D])); lines.push('Tied! It goes to overtime.'); return lines; }
  t.over = true; t.won = t.us > t.them;
  return lines;
}
// Career players earn a token for each new star, and two for each scenario level they beat for the first time.
export function payDrill(s, id, stars) { const was = (s.camp ??= {})[id] || 0, n = Math.max(0, stars - was); if (n) { s.camp[id] = stars; if (!s.guest) addTokens(s, n); } return n; }
export const SCENARIO_PAY = 2;
export function payScenario(s, id, level) { // level counts from 1
  const was = (s.scen ??= {})[id] || []; if (was.includes(level)) return 0;
  s.scen[id] = [...was, level]; if (!s.guest) addTokens(s, SCENARIO_PAY); return SCENARIO_PAY;
}
export function guest(sport, pos, extra = {}) {
  const s = newCareer(sport, { name: 'All-star', number: 23, pos, team: 'harbor', skin: '#8a5533', hair: '#1d1512', style: 0 });
  for (const k of Object.keys(s.skills)) s.skills[k] = 66;
  return Object.assign(s, { guest: true, seen: 0 }, extra);
}
