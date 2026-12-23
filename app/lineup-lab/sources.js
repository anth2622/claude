// Fetches slates, rules and player pools from DraftKings' public (unofficial) endpoints, and injuries,
// betting lines and game logs from ESPN's. No login or key needed.
//
// DraftKings refuses some browsers. Two ways around needing it: a salary file the user exports from
// DraftKings (salary-file.js), or server/lineup-lab.mjs, which serves this app over http and passes
// /dk/ requests along.

const DK = globalThis.location?.protocol === 'http:' ? `${location.origin}/dk` : 'https://api.draftkings.com';
// site.web.api, not site.api: the latter refuses some browsers.
const ESPN = 'https://site.web.api.espn.com/apis/site/v2/sports';
const ESPN_WEB = 'https://site.web.api.espn.com/apis/common/v3/sports';

// `logs`: we can score this sport's ESPN game logs with DraftKings scoring (see scoring.js).
export const SPORTS = {
  NBA: { name: 'NBA', espn: 'basketball/nba', logs: true },
  NFL: { name: 'NFL', espn: 'football/nfl', logs: true },
  NHL: { name: 'NHL', espn: 'hockey/nhl' },
  CFB: { name: 'College football', espn: 'football/college-football', logs: true },
  CBB: { name: 'College basketball', espn: 'basketball/mens-college-basketball' },
  MLB: { name: 'MLB', espn: 'baseball/mlb' },
  SOC: { name: 'Soccer', espn: null },
};

// DraftKings abbreviation -> ESPN abbreviation, where they differ.
const ESPN_ABBR = {
  NBA: { GSW: 'GS', NOP: 'NO', NYK: 'NY', PHO: 'PHX', SAS: 'SA', UTA: 'UTAH', WAS: 'WSH' },
  NFL: { WAS: 'WSH' },
  NHL: { ANH: 'ANA', CLS: 'CBJ', LA: 'LA', LAK: 'LA', MON: 'MTL', NJD: 'NJ', SJS: 'SJ', TBL: 'TB', WAS: 'WSH' },
  MLB: { CWS: 'CHW', WAS: 'WSH' },
};
export const espnTeam = (sport, abbr) => ESPN_ABBR[sport]?.[abbr] || abbr;

/** ESPN's abbreviation for a DraftKings team. College ones clash (DraftKings' UL is Louisville, ESPN's is
 *  Louisiana), so those come only from matched games, and an unmatched school gets nothing, not a guess. */
export const teamOnEspn = (sport, abbr, teamMap) => (sport === 'CFB' ? teamMap?.[abbr]?.abbr ?? null : espnTeam(sport, abbr));

export async function getJson(url, tries = 2) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw Object.assign(new Error(`${new URL(url).hostname} answered ${r.status}`), { final: r.status < 500 });
      return await r.json();
    } catch (e) {
      if (e.final || i >= tries) throw e;
      await new Promise(res => setTimeout(res, 600 * i));
    }
  }
}

export async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

export const normName = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[.'’`]/g, '').replace(/-/g, ' ').replace(/\s+(jr|sr|ii|iii|iv|v)$/, '').replace(/\s+/g, ' ').trim();

// ---------- DraftKings ----------

// The API lists slates by contest type but rules by game type. They match except for these older ones.
const GAME_TYPE = { 21: 1, 28: 2 }; // NFL Classic, MLB Classic

const rulesCache = new Map();
function getRules(contestType) {
  const gameType = GAME_TYPE[contestType] || contestType;
  if (!rulesCache.has(gameType)) {
    const p = getJson(`${DK}/lineups/v1/gametypes/${gameType}/rules`);
    p.catch(() => rulesCache.delete(gameType));
    rulesCache.set(gameType, p);
  }
  return rulesCache.get(gameType);
}

/** All upcoming salary-cap slates for every sport we support, soonest first. */
export async function listSlates(now = Date.now()) {
  const { draftGroups } = await getJson(`${DK}/draftgroups/v1/`);
  const upcoming = draftGroups.filter(g => SPORTS[g.contestType.sport] && g.games.length && Date.parse(g.minStartTime) > now);
  const types = [...new Set(upcoming.map(g => g.contestType.contestTypeId))];
  let failed = 0;
  const rules = new Map(await pool(types, 8, async t => [t, await getRules(t).catch(() => { failed++; return null; })]));
  if (types.length && failed === types.length) throw new Error('DraftKings did not return any contest rules');
  return upcoming
    .filter(g => isSalaryCap(rules.get(g.contestType.contestTypeId)))
    .map(g => {
      const r = rules.get(g.contestType.contestTypeId);
      const suffix = (g.startTimeSuffix || '').trim().replace(/^\(|\)$/g, '');
      const showdown = r.lineupTemplate.some(s => s.rosterSlot.name === 'CPT');
      return {
        id: g.draftGroupId, sport: g.contestType.sport, gameType: g.contestType.contestTypeId, showdown,
        type: showdown ? 'Showdown' : 'Classic', label: suffix || (showdown ? g.games[0].description : 'Main'),
        start: g.minStartTime, games: g.games.map(x => x.description),
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.showdown - b.showdown || b.games.length - a.games.length);
}

// Madden (simulated) and second-half contests are left out: season stats don't describe them.
function isSalaryCap(r) {
  return !!(r?.salaryCap?.isEnabled && r.draftType === 'SalaryCap' && r.lineupTemplate?.length && !/madden|in-game/i.test(r.gameTypeName));
}

export async function loadSlate(slate) {
  const [rules, data] = await Promise.all([
    getRules(slate.gameType),
    getJson(`${DK}/draftgroups/v1/draftgroups/${slate.id}/draftables`),
  ]);
  return parseSlate(slate, rules, data);
}

export function parseSlate(slate, rules, data) {
  const template = rules.lineupTemplate.slice().sort((a, b) => a.order - b.order);
  const slots = [];
  for (const { rosterSlot: s } of template) {
    const hit = slots.find(x => x.id === s.id);
    if (hit) hit.count++; else slots.push({ id: s.id, name: s.name, count: 1, mult: s.name === 'CPT' ? 1.5 : 1 });
  }
  const stat = new Map(data.draftStats.map(s => [s.id, s.abbr]));
  const attr = new Map((data.playerGameAttributes || []).map(a => [a.id, a.name]));
  const comps = new Map(data.competitions.map(c => [c.competitionId, c]));
  const players = new Map();
  for (const d of data.draftables) {
    const slot = slots.findIndex(s => s.id === d.rosterSlotId);
    if (slot < 0 || !d.competition) continue;
    let p = players.get(d.playerId);
    if (!p) {
      const stats = Object.fromEntries(d.draftStatAttributes.map(a => [stat.get(a.id), a]));
      const starting = d.playerGameAttributes?.find(a => /^Starting (Goalie|Pitcher)$|Probable/.test(attr.get(a.id) || ''));
      const c = comps.get(d.competition.competitionId);
      const home = c && c.homeTeam.teamId === d.teamId;
      p = {
        id: d.playerId, name: d.displayName, pos: d.position, team: d.teamAbbreviation,
        opp: c ? (home ? c.awayTeam : c.homeTeam).abbreviation : '', home: !!home,
        game: d.competition.competitionId, gameName: d.competition.name, start: d.competition.startTime,
        dkStatus: d.status && d.status !== 'None' ? d.status : '', disabled: !!d.isDisabled,
        fppg: parseFloat(stats.FPPG?.sortValue) || 0,
        oppRank: parseInt(stats.OPRK?.sortValue, 10) || null, oppQuality: stats.OPRK?.quality || null,
        confirmedStart: starting ? starting.value === 'true' : null,
        salary: 0, options: [],
      };
      players.set(d.playerId, p);
    }
    p.options.push({ slot, salary: d.salary, draftableId: d.draftableId });
    if (slots[slot].mult === 1) p.salary = d.salary;
  }
  return {
    ...slate, slots, order: template.map(t => slots.findIndex(s => s.id === t.rosterSlot.id)),
    cap: rules.salaryCap.maxValue, minGames: rules.gameCount?.isEnabled ? rules.gameCount.minValue || 1 : 1,
    minTeams: rules.teamCount?.isEnabled ? rules.teamCount.minValue || 1 : 1,
    players: [...players.values()],
    matchups: data.competitions.map(c => ({
      start: c.startTime, teams: [c.awayTeam, c.homeTeam].map(t => ({ abbr: t.abbreviation, school: t.city, nick: t.teamName })),
    })),
  };
}

// ---------- ESPN ----------

const playerIdFrom = athlete => athlete?.links?.map(l => /\/id\/(\d+)/.exec(l.href)?.[1]).find(Boolean) || null;

/** Every listed injury for a sport, with the latest note. */
export async function loadInjuries(sport) {
  const path = SPORTS[sport].espn;
  if (!path) return [];
  const data = await getJson(`${ESPN}/${path}/injuries`);
  return parseInjuries(data);
}

export function parseInjuries(data) {
  return (data.injuries || []).flatMap(t => (t.injuries || []).map(i => ({
    name: i.athlete.displayName, espnId: playerIdFrom(i.athlete), team: i.athlete.team?.abbreviation || '',
    status: i.status, note: i.shortComment || i.longComment || '', updated: i.date,
    part: i.details?.type || '', returns: i.details?.returnDate || '',
  })));
}

// Without this, college scoreboards only list ranked teams.
const wide = sport => (sport === 'CFB' ? '&groups=80&limit=200' : sport === 'CBB' ? '&groups=50&limit=400' : '');

/** DraftKings abbreviation -> { id, abbr } on ESPN, by finding each game on ESPN's scoreboard. */
export async function loadCollegeTeams(matchups) {
  const boards = await pool(easternDays(matchups.map(m => m.start)), 4, d => getJson(`${ESPN}/${SPORTS.CFB.espn}/scoreboard?dates=${d}${wide('CFB')}`));
  return matchTeams(matchups, boards.flatMap(b => b.events || []));
}

export function matchTeams(matchups, events) {
  const clean = s => normName((s || '').replace(/\(.*?\)/g, '')).replace(/\bstate\b/, 'st');
  const like = (a, b) => (a.school && clean(a.school) === clean(b.location) ? 3 : 0)
    + (a.nick && clean(a.nick) === clean(b.name) ? 2 : 0) + (a.abbr === b.abbreviation ? 1 : 0);
  const out = {};
  for (const m of matchups) {
    const near = events.filter(e => Math.abs(Date.parse(e.date) - Date.parse(m.start)) <= 36e5);
    const options = near.flatMap(e => {
      const [x, y] = e.competitions[0].competitors.map(c => c.team);
      return [[x, y], [y, x]].map(pair => {
        const each = pair.map((t, i) => like(m.teams[i], t));
        return { pair, score: each[0] + each[1], weakest: Math.min(...each) };
      });
    }).sort((a, b) => b.score - a.score);
    const [best, next] = options;
    // Sure if both schools look right, or one does and no other game that hour fits as well.
    if (!best || !(best.weakest >= 1 || (best.score >= 1 && best.score > (next?.score || 0)))) continue;
    m.teams.forEach((t, i) => { out[t.abbr] = { id: best.pair[i].id, abbr: best.pair[i].abbreviation }; });
  }
  return out;
}

function easternDays(startTimes) {
  const et = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  return [...new Set(startTimes.map(t => et.format(new Date(t)).replace(/-/g, '')))];
}

/** ESPN ids of the games that have finished on the days of these start times. */
export const scoreboards = (sport, startTimes) => pool(easternDays(startTimes), 4, d => getJson(`${ESPN}/${SPORTS[sport].espn}/scoreboard?dates=${d}${wide(sport)}`));

export async function loadFinals(sport, startTimes) {
  const boards = await scoreboards(sport, startTimes);
  return new Set(boards.flatMap(b => b.events || []).filter(e => (e.status || e.competitions[0].status)?.type?.completed).map(e => String(e.id)));
}

/** Implied points per team from the betting spread and total, keyed by ESPN abbreviation. */
export async function loadLines(sport, startTimes) {
  const path = SPORTS[sport].espn;
  if (!path) return {};
  const days = easternDays(startTimes);
  const boards = await pool(days, 4, d => getJson(`${ESPN}/${path}/scoreboard?dates=${d}${wide(sport)}`));
  return Object.assign({}, ...boards.map(b => parseLines(b, sport === 'NHL' || sport === 'MLB')));
}

export function parseLines(board, goals = false) {
  const out = {};
  for (const e of board.events || []) {
    const c = e.competitions[0];
    const odds = c.odds?.find(o => o?.overUnder && Number.isFinite(o.spread));
    if (!odds) continue;
    // ESPN's `spread` is the home team's line (negative = home favored).
    for (const t of c.competitors) {
      const home = t.homeAway === 'home';
      const line = goals ? moneylineMargin(odds.moneyline, home) : home ? odds.spread : -odds.spread;
      out[t.team.abbreviation] = { implied: (odds.overUnder - line) / 2, total: odds.overUnder, line };
    }
  }
  return out;
}

// Hockey and baseball spreads are always 1.5, so read the gap between the teams from the moneyline instead.
// A 60% favorite works out to about a 0.6 goal/run edge.
function moneylineMargin(ml, home) {
  const prob = side => {
    const v = parseFloat(ml?.[side]?.close?.odds ?? ml?.[side]?.open?.odds);
    return Math.abs(v) >= 100 ? (v < 0 ? -v / (100 - v) : 100 / (100 + v)) : NaN;
  };
  const h = prob('home'), a = prob('away');
  if (!(h > 0 && a > 0)) return 0;
  const edge = (h / (h + a) - 0.5) * 6;
  return home ? -edge : edge;
}

/** Finds a player in {normalized name: value}, allowing nicknames (Alex/Alexandre) if only one fits. */
export function findByName(map, name, others) {
  const n = normName(name);
  if (n in map) return map[n];
  const [first, ...last] = n.split(' ');
  if (!last.length) return undefined;
  const near = Object.keys(map).filter(k => k[0] === first[0] && k.split(' ').slice(1).join(' ') === last.join(' ') && !others?.has(k));
  return near.length === 1 ? map[near[0]] : undefined;
}

/** name -> ESPN id for each team on the slate. */
export async function loadRosterIds(sport, teams, teamMap) {
  const out = {};
  // Without the limit ESPN stops at 100 names, and college rosters are longer.
  await pool(teams, 6, async t => {
    const abbr = sport === 'CFB' ? teamMap?.[t]?.id : espnTeam(sport, t);
    if (!abbr) { out[t] = {}; return; }
    const data = await getJson(`${ESPN}/${SPORTS[sport].espn}/teams/${abbr.toLowerCase()}/roster?limit=300`).catch(() => null);
    const list = (data?.athletes || []).flatMap(a => a.items || [a]);
    out[t] = Object.fromEntries(list.map(a => [normName(a.displayName || a.fullName), a.id]));
  });
  return out;
}

export const loadGameLog = (sport, espnId, season) =>
  getJson(`${ESPN_WEB}/${SPORTS[sport].espn}/athletes/${espnId}/gamelog${season ? `?season=${season}` : ''}`);

/** ESPN's name for last season: the NBA uses the year it ended, the NFL the year it started. */
export function lastSeasonOf(sport, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth() + 1;
  return sport === 'NBA' ? (m >= 9 ? y : y - 1) : (m >= 8 ? y - 1 : y - 2);
}
