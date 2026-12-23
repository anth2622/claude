// NBA starting lineups from ESPN's game rosters: tonight's once they're posted, and recent games to know who usually starts.

import { espnTeam, getJson, pool, scoreboards } from './sources.js';

const CORE = 'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events';
const HISTORY = 10; // games per team
const DECAY = 0.93;

/** The five starters' ESPN ids, or null if not posted. */
export function startersIn(roster) {
  const five = (roster.entries || []).filter(x => x.starter).map(x => String(x.playerId));
  return five.length === 5 ? five : null;
}

const askRoster = async (event, teamId) => startersIn(await getJson(`${CORE}/${event}/competitions/${event}/competitors/${teamId}/roster`, 1));

/** Tonight's games: { teams: { DraftKings team: { teamId, starters: Set or null } } }. */
export async function loadTonight(teams, startTimes) {
  const events = (await scoreboards('NBA', startTimes)).flatMap(b => b.events || []);
  const starts = startTimes.map(Date.parse);
  const out = {};
  const jobs = [];
  for (const t of teams) {
    for (const e of events) {
      const side = e.competitions[0].competitors.find(c => c.team.abbreviation === espnTeam('NBA', t));
      if (side && starts.some(s => Math.abs(s - Date.parse(e.date)) < 36e5)) jobs.push([t, e.id, side.team.id]);
    }
  }
  let failed = 0;
  await pool(jobs, 10, async ([t, event, teamId]) => {
    const five = await askRoster(event, teamId).catch(() => { failed++; return null; });
    out[t] = { teamId, starters: five && new Set(five) };
  });
  return { teams: out, failed };
}

/**
 * How often each player started lately: { playerId: 0-1 }, for players with two or more recent games.
 * cache: { "event|teamId": [ids] }, updated in place; past lineups never change.
 */
export async function loadUsualStarters(players, logs, tonight, cache) {
  const recent = {}; // team -> its last few games
  for (const team of Object.keys(tonight)) {
    const seen = new Map();
    for (const p of players) if (p.team === team) for (const g of logs[p.id] || []) if (g.team === espnTeam('NBA', team)) seen.set(g.event, g.date);
    recent[team] = [...seen].sort((a, b) => b[1] - a[1]).slice(0, HISTORY).map(x => x[0]);
  }
  const wanted = Object.entries(recent).flatMap(([t, list]) => list.map(e => [e, tonight[t].teamId]));
  await pool(wanted.filter(([e, t]) => !cache[`${e}|${t}`]), 12, async ([e, t]) => {
    const five = await askRoster(e, t).catch(() => null);
    if (five) cache[`${e}|${t}`] = five;
  });
  const keep = new Set(wanted.map(([e, t]) => `${e}|${t}`));
  const spare = Object.keys(cache).filter(k => !keep.has(k));
  for (const k of spare.slice(0, Math.max(0, spare.length + keep.size - 600))) delete cache[k];

  const usual = {};
  for (const p of players) {
    if (!p.espnId || !tonight[p.team]) continue;
    let num = 0, den = 0, w = 1, n = 0;
    for (const g of logs[p.id] || []) {
      const five = recent[p.team].includes(g.event) && cache[`${g.event}|${tonight[p.team].teamId}`];
      if (!five) continue;
      num += five.includes(String(p.espnId)) ? w : 0; den += w; w *= DECAY; n++;
    }
    if (n >= 2) usual[p.id] = num / den;
  }
  return usual;
}
