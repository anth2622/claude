// Sportsbook player props (NBA) from The Odds API, turned into expected DraftKings points.
//
// Needs the user's own API key, which stays on their device. Each game costs one credit per market, so
// prices are reused for a few minutes.

import { getJson, normName, pool } from './sources.js';

const API = 'https://api.the-odds-api.com/v4/sports';
const LEAGUE = { NBA: 'basketball_nba' };
// Order matches `box` in scoring.js. `sd` is how spread out results are for an average of 1.
const MARKETS = [
  { key: 'player_points', worth: 1, sd: 1.5 },
  { key: 'player_rebounds', worth: 1.25, sd: 1.05 },
  { key: 'player_assists', worth: 1.5, sd: 1.05 },
  { key: 'player_threes', worth: 0.5, sd: 1 },
];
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
 * { props: { normalized name: [points, rebounds, assists, threes] }, missing: games without props }.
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
        const odds = await getJson(`${API}/${LEAGUE[sport]}/events/${event.id}/odds?regions=us&oddsFormat=decimal&markets=${MARKETS.map(x => x.key).join(',')}&${auth}`, 1);
        hit = cache[event.id] = { at: now, props: parseProps(odds) };
      } catch { missing++; return; }
    }
    if (!Object.keys(hit.props).length) missing++;
    Object.assign(props, hit.props);
  });
  for (const id in cache) if (now - cache[id].at > 864e5) delete cache[id];
  return { props, missing };
}

export function findEvent(matchup, events) {
  const near = events.filter(e => Math.abs(Date.parse(e.commence_time) - Date.parse(matchup.start)) < 3 * 36e5);
  const is = (team, name) => team.nick && normName(name).endsWith(normName(team.nick));
  return near.find(e => {
    const [a, b] = matchup.teams;
    return (is(a, e.away_team) && is(b, e.home_team)) || (is(b, e.away_team) && is(a, e.home_team));
  });
}

/** The books' middle estimate of each player's average in each market. */
export function parseProps(event) {
  const found = {};
  for (const book of event.bookmakers || []) {
    for (const { key, outcomes } of book.markets) {
      const i = MARKETS.findIndex(m => m.key === key);
      if (i < 0) continue;
      const pairs = {};
      for (const o of outcomes) if (o.point != null && o.description) (pairs[`${normName(o.description)}|${o.point}`] ??= {})[o.name] = o.price;
      for (const [id, { Over, Under }] of Object.entries(pairs)) {
        if (!Over || !Under) continue;
        const [name, point] = id.split('|');
        const over = (1 / Over) / (1 / Over + 1 / Under); // without the book's cut
        const spread = MARKETS[i].sd * Math.sqrt(Math.max(+point, 0.5));
        ((found[name] ??= [[], [], [], []])[i]).push(Math.max(0.1, +point + spread * zScore(Math.min(0.95, Math.max(0.05, over)))));
      }
    }
  }
  return Object.fromEntries(Object.entries(found).filter(([, x]) => x[0].length).map(([n, x]) => [n, x.map(v => (v.length ? median(v) : null))]));
}

/** Expected DraftKings points: props where offered, recent games for the rest (steals, blocks, bonuses). */
export function propPoints(prop, games) {
  const boxes = games.filter(g => g.box);
  if (!prop || boxes.length < 3) return null;
  const total = boxes.reduce((s, _, i) => s + DECAY ** i, 0);
  const recent = f => boxes.reduce((s, g, i) => s + DECAY ** i * f(g), 0) / total;
  const scored = box => box.reduce((s, v, i) => s + v * MARKETS[i].worth, 0);
  return scored(prop.map((v, i) => v ?? recent(g => g.box[i]))) + recent(g => g.pts - scored(g.box));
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
