// Turns ESPN's public scoreboard into the small game objects the show uses. No key needed.
const BASE = 'https://site.api.espn.com/apis/site/v2/sports/';

export const LEAGUES = [
  { id: 'nfl', name: 'NFL', path: 'football/nfl', sport: 'football', weight: 30 },
  { id: 'nba', name: 'NBA', path: 'basketball/nba', sport: 'basketball', weight: 20 },
  { id: 'mlb', name: 'MLB', path: 'baseball/mlb', sport: 'baseball', weight: 20 },
  { id: 'nhl', name: 'NHL', path: 'hockey/nhl', sport: 'hockey', weight: 16 },
  { id: 'ncaaf', name: 'College football', path: 'football/college-football', sport: 'football', weight: 18 },
  { id: 'ncaam', name: 'College hoops', path: 'basketball/mens-college-basketball', sport: 'basketball', weight: 10 },
  { id: 'wnba', name: 'WNBA', path: 'basketball/wnba', sport: 'basketball', weight: 16 },
];

// New York teams open the show unless the viewer changes it. Ids are ESPN's.
export const NEW_YORK = {
  'nba:18': 'New York Knicks', 'nba:17': 'Brooklyn Nets', 'nfl:19': 'New York Giants', 'nfl:20': 'New York Jets', 'nfl:2': 'Buffalo Bills',
  'mlb:10': 'New York Yankees', 'mlb:21': 'New York Mets', 'nhl:13': 'New York Rangers', 'nhl:12': 'New York Islanders', 'nhl:2': 'Buffalo Sabres',
  'wnba:9': 'New York Liberty',
};

const REGULATION = { football: 4, basketball: 4, hockey: 3, baseball: 9 };
const pad = n => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD, `back` days before `now`. */
export function dayKey(back = 1, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function dayLabel(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

const hex = c => (/^[0-9a-f]{6}$/i.test(c || '') ? `#${c}` : null);
const web = u => (/^https:\/\/www\.espn\.com\//.test(u || '') ? u : null);

function star(league, comp, competitor) {
  // Basketball and hockey list leaders per team; football lists them for the whole game.
  const find = name => {
    const own = (competitor.leaders || []).find(l => l.name === name)?.leaders?.[0];
    if (own) return own;
    return (comp.leaders || []).find(l => l.name === name)?.leaders
      ?.find(l => String(l.team?.id ?? l.athlete?.team?.id) === String(competitor.team.id));
  };
  const make = (l, text) => (l?.athlete?.displayName ? { name: l.athlete.displayName, text } : null);
  const plural = (n, w) => `${n} ${w}${Number(n) === 1 ? '' : 's'}`;
  if (league.sport === 'basketball') {
    const l = find('points');
    return l ? make(l, plural(l.value, 'point')) : null;
  }
  if (league.sport === 'hockey') {
    const g = find('goals');
    if (g?.value >= 2) return make(g, plural(g.value, 'goal'));
    const p = find('points');
    return p?.value >= 1 ? make(p, plural(p.value, 'point')) : null;
  }
  if (league.sport === 'football') {
    const opts = [['rushingYards', 'rushing', 100], ['receivingYards', 'receiving', 100], ['passingYards', 'passing', 250]]
      .map(([n, w, big]) => ({ l: find(n), w, big })).filter(o => o.l?.value > 0)
      .sort((a, b) => b.l.value / b.big - a.l.value / a.big);
    return opts[0] ? make(opts[0].l, `${opts[0].l.value} ${opts[0].w} yards`) : null;
  }
  return null; // Baseball's leaders are season totals, so they are left out rather than misreported.
}

export function parseEvent(ev, league) {
  const comp = ev.competitions?.[0];
  const type = (comp?.status || ev.status)?.type || {};
  if (!comp || !type.completed || type.state !== 'post' || /POSTPONED|CANCEL|SUSPENDED/.test(type.name || '')) return null;
  const side = where => {
    const c = comp.competitors.find(x => x.homeAway === where);
    if (!c || c.score == null || c.score === '') return null;
    const t = c.team;
    const rank = c.curatedRank?.current;
    const college = league.id.startsWith('ncaa');
    return {
      id: `${league.id}:${t.id}`, name: t.displayName, short: (college ? t.location : t.name) || t.shortDisplayName,
      plural: !college, abbr: t.abbreviation || '', score: Number(c.score),
      color: hex(t.color) || '#444444', alt: hex(t.alternateColor) || '#ffffff',
      rank: college && rank > 0 && rank <= 25 ? rank : null,
      record: (c.records || []).find(r => r.type === 'total')?.summary || null,
      lines: (c.linescores || []).map(l => Number(l.value ?? l.displayValue) || 0),
      star: star(league, comp, c),
    };
  };
  const home = side('home'), away = side('away');
  if (!home || !away) return null;
  const n = Math.max(home.lines.length, away.lines.length);
  for (const t of [home, away]) while (t.lines.length < n) t.lines.push(0);
  const clip = comp.headlines?.[0]?.video?.[0], recap = clip?.links?.web?.href;
  const link = text => ev.links?.find(l => l.text === text)?.href;
  return {
    id: `${league.id}:${ev.id}`, league: league.id, leagueName: league.name, sport: league.sport,
    start: ev.date, home, away,
    reg: league.id === 'ncaam' ? 2 : REGULATION[league.sport],
    detail: type.shortDetail || type.detail || 'Final',
    event: comp.notes?.[0]?.headline || null,
    videoId: /^\d+$/.test(clip?.id ?? '') ? String(clip.id) : null, videoSeconds: Number(clip?.duration) || null,
    video: web(recap) || web(link('Highlights')),
    box: web(link('Box Score')) || web(link('Gamecast')),
  };
}

/** Facts the script is allowed to state, all worked out from the score by period. */
export function facts(g) {
  const tie = g.home.score === g.away.score;
  const win = g.home.score >= g.away.score ? g.home : g.away;
  const lose = win === g.home ? g.away : g.home;
  const periods = win.lines.length;
  const shootout = /SO\b/.test(g.detail);
  const upTo = (t, k) => t.lines.slice(0, k).reduce((a, b) => a + b, 0);
  // Only trust the line score when it adds up to the final.
  const solid = periods >= g.reg - 1 && upTo(win, periods) === win.score && upTo(lose, periods) === lose.score;
  let comeback = null, big = null;
  if (solid) {
    for (let k = 1; k < periods; k++) {
      const down = upTo(lose, k) - upTo(win, k);
      if (down > 0 && (!comeback || down > comeback.down)) comeback = { down, after: k };
    }
    for (let k = 1; k <= periods; k++) {
      if (shootout && k === periods) continue;
      const edge = win.lines[k - 1] - lose.lines[k - 1];
      if (edge > 0 && (!big || edge > big.edge)) big = { period: k, edge, w: win.lines[k - 1], l: lose.lines[k - 1] };
    }
  }
  const margin = win.score - lose.score;
  const close = { football: 4, basketball: 5, hockey: 1, baseball: 1 }[g.sport];
  const rout = { football: 21, basketball: 20, hockey: 4, baseball: 6 }[g.sport];
  return {
    win, lose, tie, margin, comeback, big, solid, shootout,
    ot: !shootout && (/OT/.test(g.detail) || (g.sport === 'baseball' && periods > 9)),
    close: !tie && margin <= close, rout: margin >= rout, shutout: lose.score === 0 && !tie, upTo,
  };
}

export function periodName(g, k) {
  if (g.sport === 'baseball') return `inning ${k}`;
  if (k > g.reg) return g.sport === 'hockey' && k === 5 && /SO\b/.test(g.detail) ? 'the shootout' : 'overtime';
  const nth = ['first', 'second', 'third', 'fourth'][k - 1];
  return `the ${nth} ${g.league === 'ncaam' ? 'half' : g.sport === 'hockey' ? 'period' : 'quarter'}`;
}

/** Best stories first: favorites, then drama. */
export function rank(games, favorites = []) {
  const weight = Object.fromEntries(LEAGUES.map(l => [l.id, l.weight]));
  const value = g => {
    const f = facts(g);
    const step = { football: 7, basketball: 8, hockey: 1, baseball: 2 }[g.sport];
    return weight[g.league] + (favorites.some(id => id === g.home.id || id === g.away.id) ? 1000 : 0)
      + (f.ot || f.shootout ? 14 : 0) + (f.close ? 10 : 0) + (f.rout ? 4 : 0)
      + (f.comeback ? Math.min(12, 4 * f.comeback.down / step) : 0)
      + (g.home.rank || g.away.rank ? 6 : 0) + (g.event ? 4 : 0);
  };
  return games.map(g => [value(g), g]).sort((a, b) => b[0] - a[0] || a[1].id.localeCompare(b[1].id)).map(x => x[1]);
}

/** Loads every league for one day. A league that fails is reported, not hidden. */
export async function loadDay(key, leagueIds, fetcher = (...a) => fetch(...a)) {
  const wanted = LEAGUES.filter(l => leagueIds.includes(l.id));
  const failed = [];
  let pending = 0;
  const lists = await Promise.all(wanted.map(async l => {
    try {
      const res = await fetcher(`${BASE}${l.path}/scoreboard?dates=${key.replaceAll('-', '')}&limit=200`, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(res.status);
      const events = (await res.json()).events || [];
      pending += events.filter(e => e.status?.type?.state === 'in').length;
      return events.map(e => parseEvent(e, l)).filter(Boolean);
    } catch { failed.push(l.name); return []; }
  }));
  return { games: lists.flat(), failed, pending };
}
