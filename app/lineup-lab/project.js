// Projects DraftKings points for every player on a slate.
//
// NBA, NFL and college football use the tested model in model.js. Everything here on top of it (salary blend for players with
// few games, Q discount, limited-minutes cut, betting lines in other sports) is a judgment call.

import { STARTING, expectedMinutes, forecastTeam } from './model.js';
import { readNote } from './news.js';
import { propPoints } from './props.js';
import { findByName, normName, teamOnEspn } from './sources.js';

const LAST_SEASON_GAMES = { NBA: 20, NFL: 6, CFB: 6 }; // enough to use as a starting point
const PRIOR_WEIGHT_NO_LOGS = 0.25;
const Q_DISCOUNT = 0.85;
// What QBs averaging under 8 points really scored when they took over (63 NFL and 68 college games).
const BACKUP_QB = { NFL: 13, CFB: 14 };
// How much props count against the model, tested on 2026 games: 1,406 player games in the NBA (where props also run a
// little low), 428 in the NFL and 143 in college.
const PROPS = { NBA: { weight: 0.7, add: 0.7 }, NFL: { weight: 0.5, add: 0 }, CFB: { weight: 0.5, add: 0 } };

const SEVERITY = { '': 0, Q: 1, D: 2, OUT: 3 };
export function normStatus(s) {
  const t = (s || '').toUpperCase();
  if (!t || t === 'NONE' || t === 'ACTIVE' || t === 'PROBABLE' || t === 'P') return '';
  if (/^(O|OUT|IR|IR-?R|INJURED RESERVE|PUP|NFI|SUSP.*|NA|IL|.*-DAY-I[LR])$/.test(t)) return 'OUT';
  if (/^(D|DOUBTFUL)$/.test(t)) return 'D';
  return 'Q'; // Q, DTD, GTD, Questionable, Day-To-Day and anything new
}

/** Combines DraftKings' tag with ESPN's report and keeps the more serious one. */
export function mergeInjuries(sport, players, injuries, teamMap) {
  const teams = {};
  for (const i of injuries) (teams[i.team] ??= {})[normName(i.name)] = i;
  const names = new Set(players.map(p => normName(p.name)));
  for (const p of players) {
    const hit = findByName(teams[teamOnEspn(sport, p.team, teamMap)] || {}, p.name, names);
    const dk = normStatus(p.dkStatus);
    let espn = hit ? normStatus(hit.status) : '';
    // Ruled out of an earlier game but expected back by this one.
    if (espn === 'OUT' && hit.returns && Date.parse(hit.returns) <= Date.parse(p.start)) espn = 'Q';
    const news = hit ? readNote(hit.note, hit.updated, p.start) : { status: null };
    // A clear note replaces ESPN's own tag. DraftKings' OUT still stands on its own.
    if (news.status !== null) espn = news.status;
    p.status = SEVERITY[espn] > SEVERITY[dk] ? espn : dk;
    if (news.status === '' && dk === 'Q') p.status = '';
    p.limited = !!news.limited;
    p.namedStarter = !!news.startsQb;
    p.injury = hit && (espn || dk || news.status !== null || p.limited || p.namedStarter) ? { ...hit } : null;
    p.statusConflict = SEVERITY[espn] >= 2 && SEVERITY[dk] < 2
      ? `ESPN: ${{ OUT: 'out', D: 'doubtful' }[espn]}; DraftKings ${p.dkStatus ? `says ${p.dkStatus}` : 'has no tag'}` : '';
  }
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

function salaryFit(points) {
  // Least-squares line: salary -> fantasy points.
  if (points.length < 4) return null;
  const mx = mean(points.map(p => p[0])), my = mean(points.map(p => p[1]));
  let sxy = 0, sxx = 0;
  for (const [x, y] of points) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }
  if (!sxx) return null;
  return s => Math.max(0, my + (sxy / sxx) * (s - mx));
}

/**
 * Sets p.proj (and p.why, the steps behind it) on every player.
 * logs: { playerId: games newest first }, lastSeason: { playerId: { avg, n } }, lines: { espnAbbr: {implied, line} }.
 * props: { team: { normalized name: expected stats } } from props.js.
 * starters: { tonight: { team: { starters: Set or null } }, usual: { playerId: 0-1 } } from starters.js.
 * manual: { playerId: { sits: 'out' | 'in', role: 'start' | 'bench', min } }, the user's own late news.
 * questionable: 'discount' | 'play' | 'out'.
 */
export function project(slate, { logs = {}, lastSeason = {}, lines = {}, props = {}, starters = {}, manual = {}, questionable = 'discount' } = {}) {
  const { sport, players } = slate;
  const modeled = sport in LAST_SEASON_GAMES;
  const onEspn = t => teamOnEspn(sport, t, slate.teamMap);
  const posKey = p => (sport === 'NBA' || sport === 'CBB' ? 'all' : p.pos.split('/')[0]);
  const five = p => starters.tonight?.[p.team]?.starters;
  for (const p of players) {
    const role = manual[p.id]?.role;
    p.starting = role ? role === 'start' : five(p) && p.espnId ? five(p).has(String(p.espnId)) : null;
    p.usualStart = starters.usual?.[p.id] ?? null;
  }
  // Someone named in tonight's starting five, or marked as playing, is playing.
  const isIn = p => manual[p.id]?.sits === 'in' || (p.starting === true && manual[p.id]?.sits !== 'out');
  const outBefore = p => !isIn(p) && (SEVERITY[p.status || ''] >= 2 || (p.status === 'Q' && questionable === 'out'));
  const isOut = p => manual[p.id]?.sits === 'out' || outBefore(p);
  const isQ = p => p.status === 'Q' && questionable === 'discount' && !isIn(p);
  const byTeam = groupBy(players, p => p.team);

  // What the salary alone says a player is worth.
  const fits = {};
  for (const k of new Set(players.map(posKey))) {
    fits[k] = salaryFit(players.filter(p => posKey(p) === k && p.fppg > 0 && p.salary
      && (!modeled || k === 'DST' || (logs[p.id]?.length ?? 9) >= 4)).map(p => [p.salary, p.fppg]));
  }
  const worth = p => fits[posKey(p)]?.(p.salary) ?? p.fppg;

  // 1. Starting point: DraftKings' average blended with salary. Replaced below where the model applies.
  for (const p of players) {
    p.games = (logs[p.id] || []);
    // Skip logs that disagree with DraftKings' own average (kickers, wrong match, return specialists).
    const avg = p.games.length ? mean(p.games.map(g => g.pts)) : 0;
    p.usable = modeled && p.games.length > 0 && Math.abs(avg - p.fppg) <= Math.max(2, 0.25 * p.fppg);
    p.last5 = p.usable ? mean(p.games.slice(0, 5).map(g => g.pts)) : null;
    p.played = null;
    p.minutes = p.usualMinutes = null;
    p.lateNews = 0;
    p.proj = p.fppg > 0 ? p.fppg * (1 - PRIOR_WEIGHT_NO_LOGS) + worth(p) * PRIOR_WEIGHT_NO_LOGS : 0;
    p.why = [{ label: p.fppg > 0 ? 'Season average and salary' : 'No games this season', value: p.proj }];
  }
  const step = (p, mult, label) => {
    const before = p.proj;
    p.proj *= mult;
    if (Math.abs(p.proj - before) >= 0.05) p.why.push({ label, value: p.proj - before });
  };

  // 2. The model: form, minutes or touches, who is out, last season and (NFL) the betting line.
  if (modeled) {
    for (const [name, team] of byTeam) {
      const line = lines[onEspn(name)];
      const doubt = p => (isQ(p) ? 1 - Q_DISCOUNT : 0);
      const run = out => forecastTeam({
        sport, team: onEspn(name), implied: line?.implied, line: line?.line || 0,
        members: team.filter(p => p.usable).map(p => ({
          id: p.id, name: p.name, pos: p.pos.split('/')[0], games: p.games, out: out(p), doubt: doubt(p),
          prior: lastSeason[p.id]?.n >= LAST_SEASON_GAMES[sport] ? lastSeason[p.id].avg : worth(p),
        })),
      });
      const forecast = run(isOut);
      // The books may not know yet about someone the user just marked, so that effect is kept apart.
      const earlier = team.some(p => manual[p.id]?.sits) ? run(p => (manual[p.id]?.sits === 'in' ? SEVERITY[p.status || ''] >= 2 : outBefore(p))) : null;
      for (const p of team) {
        const f = forecast.get(p.id);
        if (!f) continue;
        p.played = f.played;
        p.why = f.parts.filter(([, v], i) => !i || Math.abs(v) >= 0.05).map(([label, value]) => ({ label, value }));
        p.proj = f.value;
        p.minutes = f.minutes;
        if (earlier?.has(p.id)) p.lateNews = f.value - earlier.get(p.id).value;
        const few = p.games.length < 3; // too little to go on: lean on salary
        if (few) {
          const blend = (p.games.length * p.proj + (3 - p.games.length) * worth(p)) / 3;
          p.why.push({ label: 'Few games, so partly based on salary', value: blend - p.proj });
          p.proj = blend;
        }
      }
    }
  }

  // 2b. Sportsbook props, which already reflect expected minutes, matchup and late news.
  const names = new Set(players.map(p => normName(p.name)));
  for (const p of players) {
    const prop = isOut(p) ? null : findByName(props[p.team] || {}, p.name, names);
    const said = prop ? propPoints(sport, p.pos.split('/')[0], prop, p.games) : null;
    p.passingLine = p.pos === 'QB' && !!prop && prop[0] != null; // books only offer these for expected starters
    p.byProps = said !== null;
    p.propsSay = said;
    if (!p.byProps) continue;
    const blend = PROPS[sport].weight * said + (1 - PROPS[sport].weight) * (p.proj - p.lateNews) + PROPS[sport].add + p.lateNews;
    p.why.push({ label: `Sportsbook props point to ${said.toFixed(1)}`, value: blend - p.proj });
    p.proj = blend;
  }

  // 2c. NBA minutes, and a starter change if tonight differs from the usual.
  for (const p of players) {
    if (!p.minutes) continue;
    const m = p.minutes, change = p.starting !== null && p.usualStart !== null ? p.starting - p.usualStart : 0;
    if (Math.abs(change) >= 0.05) {
      const k = p.byProps && !manual[p.id]?.role ? STARTING.props : STARTING;
      const add = Math.max(-p.proj, (change > 0 ? k.up : k.down) * change * m.rate);
      p.proj += add;
      if (Math.abs(add) >= 0.05) p.why.push({ label: change > 0 ? 'Starting tonight' : 'Coming off the bench tonight', value: add });
    }
    p.usualMinutes = m.usual;
    p.minutes = expectedMinutes(m, change);
    const mine = manual[p.id]?.min;
    if (mine != null && p.minutes > 0) {
      step(p, mine / p.minutes, `Your ${mine} minutes instead of ${Math.round(p.minutes)}`);
      p.minutes = mine;
    }
  }

  // 3. Who is starting, where only one player can.
  for (const team of byTeam.values()) {
    if (sport === 'NFL' || sport === 'CFB') {
      const qbs = team.filter(p => p.pos === 'QB' && !isOut(p)).sort((a, b) => !!b.namedStarter - !!a.namedStarter || b.passingLine - a.passingLine || b.salary - a.salary || b.fppg - a.fppg);
      if ((qbs[0]?.namedStarter || qbs[0]?.passingLine) && !qbs[0].byProps && qbs[0].proj < worth(qbs[0])) {
        const [q] = qbs;
        q.why.push({ label: 'Expected to start, valued by salary', value: worth(q) - q.proj });
        q.proj = worth(q);
      }
      if (qbs[0]?.fppg < 8 && !qbs[0].byProps && qbs[0].proj > BACKUP_QB[sport]) {
        qbs[0].why.push({ label: `Backups who start average about ${BACKUP_QB[sport]}`, value: BACKUP_QB[sport] - qbs[0].proj });
        qbs[0].proj = BACKUP_QB[sport];
      }
      if (qbs[0]) qbs[0].played = null; // a new starter's games on the bench don't count against him
      qbs.slice(1).forEach(p => step(p, 0, `Backup to ${qbs[0].name}`));
    }
    const flagged = team.filter(p => p.confirmedStart !== null);
    if (flagged.some(p => p.confirmedStart)) {
      flagged.filter(p => !p.confirmedStart).forEach(p => step(p, 0, 'Not the expected starter'));
    } else if (flagged.length) {
      const [top, ...rest] = flagged.filter(p => !isOut(p)).sort((a, b) => b.salary - a.salary);
      rest.forEach(p => step(p, 0, `Priced behind ${top.name}`));
      if (top) step(top, 0.85, 'Starter not named yet');
    }
  }

  // 4. Betting lines. The football models already include them; in the NBA they didn't help. Everyone else gets a
  // nudge relative to the rest of the slate.
  const teamsHere = [...byTeam.keys()].map(t => lines[onEspn(t)]?.implied).filter(v => v > 0);
  if (teamsHere.length >= 2) {
    const avg = mean(teamsHere);
    const clamp = r => Math.min(1.12, Math.max(0.88, r));
    for (const p of players) {
      const own = lines[onEspn(p.team)]?.implied, opp = lines[onEspn(p.opp)]?.implied;
      p.implied = own ?? null;
      if (!(own > 0) || !(opp > 0) || sport === 'NBA' || (modeled && p.usable)) continue;
      const defense = p.pos === 'DST' || p.pos === 'G' && sport === 'NHL';
      if (defense) step(p, clamp(avg / opp), `Opponent expected to score ${opp.toFixed(1)}`);
      else step(p, clamp(Math.sqrt(own / avg)), `Team expected to score ${own.toFixed(1)}`);
    }
  }

  // 5. Risk of not playing.
  for (const p of players) {
    const mine = manual[p.id]?.min != null;
    if (isQ(p)) step(p, Q_DISCOUNT, 'Questionable');
    if (p.limited && !p.byProps && !mine) step(p, 0.8, 'Playing time may be limited');
    if (!p.status && p.played !== null && !p.byProps && !mine && !isIn(p)) {
      if (p.played === 0) step(p, p.fppg >= (sport === 'NBA' ? 25 : 14) ? 0.8 : 0.5, 'Missed the last few games');
      else if (p.fppg < (sport === 'NBA' ? 15 : 8)) step(p, 0.5 + 0.5 * p.played, `Played ${Math.round(p.played * 100)}% of recent team games`);
    }
    p.out = isOut(p);
    if (p.out) p.proj = 0;
    p.proj = Math.round(p.proj * 10) / 10;
  }
  return slate;
}

function groupBy(list, key) {
  const m = new Map();
  for (const x of list) { const k = key(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return m;
}
