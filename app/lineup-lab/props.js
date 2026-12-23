// Sportsbook player props from The Odds API, turned into expected DraftKings points.
//
// Needs the user's own API key, which stays on their device. Each game costs one credit per market, so
// prices are reused for a few minutes.

import { getJson, normName, pool } from './sources.js';

const API = 'https://api.the-odds-api.com/v4/sports';
const LEAGUE = { NBA: 'basketball_nba', NFL: 'americanfootball_nfl', CFB: 'americanfootball_ncaaf' };

// Each market: DraftKings points per unit, and how to turn the line and the chance of going over into an average.
// The order matches `box` in scoring.js.
const root = sd => (line, z) => Math.max(0.1, line + z * sd * Math.sqrt(Math.max(line, 0.5)));
const yards = (line, z) => Math.max(1, line + z * (0.62 * line + 6));
const NBA = [
  { key: 'player_points', worth: 1, average: root(1.5) },
  { key: 'player_rebounds', worth: 1.25, average: root(1.05) },
  { key: 'player_assists', worth: 1.5, average: root(1.05) },
  { key: 'player_threes', worth: 0.5, average: root(1) },
];
const FOOTBALL = [
  { key: 'player_pass_yds', worth: 0.04, average: (line, z) => line + z * 72 },
  { key: 'player_pass_tds', worth: 4, average: (line, z, over) => poissonMean(line, over) },
  { key: 'player_rush_yds', worth: 0.1, average: yards },
  { key: 'player_receptions', worth: 1, average: root(1.15) },
  { key: 'player_reception_yds', worth: 0.1, average: yards },
  { key: 'player_anytime_td', worth: 6, yesOnly: true },
];
const MARKETS = { NBA, NFL: FOOTBALL, CFB: FOOTBALL };
// A projection needs the line that says the most about the position. A touchdown price alone didn't help.
const mainMarket = (sport, pos) => (sport === 'NBA' ? 0 : { QB: 0, RB: 2 }[pos] ?? 4);
const DECAY = 0.93; // recent games count more, as in model.js

export const hasProps = sport => sport in LEAGUE;

/** Credits left on this key, or null if unknown. Asking is free. Throws if the key is refused. */
export async function checkKey(key) {
  const r = await fetch(`${API}/?apiKey=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(15000) });
  if (r.status === 401) throw new Error('The Odds API didn\'t accept that key');
  if (!r.ok) throw new Error(`The Odds API answered ${r.status}`);
  const left = parseInt(r.headers.get('x-requests-remaining'), 10);
  return Number.isFinite(left) ? left : null;
}

/**
 * { props: { DraftKings team: { normalized name: [average in each market, or null] } }, missing: games without props }.
 * Both teams in a game share one list, so players with the same name in other games can't mix.
 * cache: { eventId: { at, props } }, updated in place. maxAge in ms.
 */
export async function loadProps(sport, matchups, key, cache = {}, maxAge = 10 * 60e3, now = Date.now()) {
  const auth = `apiKey=${encodeURIComponent(key)}`;
  const events = await getJson(`${API}/${LEAGUE[sport]}/events?${auth}`);
  const props = {};
  let missing = 0;
  // Once a game starts its prices are for the rest of the game, not the whole night.
  await pool(matchups.filter(m => Date.parse(m.start) > now), 5, async m => {
    const event = findEvent(m, events);
    if (!event || Date.parse(event.commence_time) <= now) { missing++; return; }
    let hit = cache[event.id];
    if (!hit || now - hit.at > maxAge) {
      try {
        const odds = await getJson(`${API}/${LEAGUE[sport]}/events/${event.id}/odds?regions=us&oddsFormat=decimal&markets=${MARKETS[sport].map(x => x.key).join(',')}&${auth}`, 1);
        hit = cache[event.id] = { at: now, props: parseProps(sport, odds) };
      } catch { missing++; return; }
    }
    if (!Object.keys(hit.props).length) missing++;
    for (const t of m.teams) props[t.abbr] = hit.props;
  });
  for (const id in cache) if (now - cache[id].at > 864e5) delete cache[id];
  return { props, missing };
}

export function findEvent(matchup, events) {
  const near = events.filter(e => Math.abs(Date.parse(e.commence_time) - Date.parse(matchup.start)) < 3 * 36e5);
  const is = (team, name) => team.nick && normName(name).endsWith(normName(team.nick));
  const schools = e => matchup.teams.filter(t => t.school && [e.away_team, e.home_team].some(n => normName(n).startsWith(normName(t.school)))).length;
  return near.sort((x, y) => schools(y) - schools(x)).find(e => {
    const [a, b] = matchup.teams;
    return (is(a, e.away_team) && is(b, e.home_team)) || (is(b, e.away_team) && is(a, e.home_team));
  });
}

/** The books' middle estimate of each player's average in each market. */
export function parseProps(sport, event) {
  const markets = MARKETS[sport], found = {};
  const add = (name, i, v) => ((found[name] ??= markets.map(() => []))[i]).push(v);
  for (const book of event.bookmakers || []) {
    for (const { key, outcomes } of book.markets) {
      const i = markets.findIndex(m => m.key === key);
      if (i < 0) continue;
      if (markets[i].yesOnly) {
        // Only one side is offered, so take off a typical 15% cut. The books' prices are averaged below.
        for (const o of outcomes) if (o.name === 'Yes' && o.description && o.price > 1) add(normName(o.description), i, 1 / o.price);
        continue;
      }
      const pairs = {};
      for (const o of outcomes) if (o.point != null && o.description) (pairs[`${normName(o.description)}|${o.point}`] ??= {})[o.name] = o.price;
      for (const [id, { Over, Under }] of Object.entries(pairs)) {
        if (!Over || !Under) continue;
        const [name, point] = id.split('|');
        const over = (1 / Over) / (1 / Over + 1 / Under); // without the book's cut
        const chance = Math.min(0.95, Math.max(0.05, over));
        add(name, i, markets[i].average(+point, zScore(chance), chance));
      }
    }
  }
  const settle = (v, i) => (!v.length ? null : markets[i].yesOnly ? -Math.log(1 - Math.min(0.9, 0.85 * median(v))) : median(v));
  return Object.fromEntries(Object.entries(found).map(([n, x]) => [n, x.map(settle)]));
}

/** Expected DraftKings points: props where offered, recent games for the rest (steals, blocks, bonuses, turnovers). */
export function propPoints(sport, pos, prop, games) {
  const boxes = games.filter(g => g.box);
  if (prop?.[mainMarket(sport, pos)] == null || boxes.length < 3) return null;
  const total = boxes.reduce((s, _, i) => s + DECAY ** i, 0);
  const recent = f => boxes.reduce((s, g, i) => s + DECAY ** i * f(g), 0) / total;
  const scored = box => box.reduce((s, v, i) => s + v * MARKETS[sport][i].worth, 0);
  return scored(prop.map((v, i) => v ?? recent(g => g.box[i]))) + recent(g => g.pts - scored(g.box));
}

/** Average of a count (touchdowns) whose chance of beating the line is `over`. */
function poissonMean(line, over) {
  let lo = 0.05, hi = 6;
  for (let step = 0; step < 30; step++) {
    const m = (lo + hi) / 2;
    let under = 0, term = Math.exp(-m);
    for (let k = 0; k <= Math.floor(line); k++) { under += term; term *= m / (k + 1); }
    if (1 - under < over) lo = m; else hi = m;
  }
  return lo;
}

function median(v) {
  const s = v.slice().sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Standard deviations above average for a probability (Abramowitz & Stegun 26.2.23). */
function zScore(p) {
  const t = Math.sqrt(-2 * Math.log(Math.min(p, 1 - p)));
  const z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t ** 3);
  return p < 0.5 ? -z : z;
}
