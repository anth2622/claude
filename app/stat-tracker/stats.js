// Sport presets, and everything that turns a game's event log into numbers.

export const SPORTS = {
  basketball: {
    name: 'Basketball',
    onCourt: 5, periods: 4, periodMin: 8,
    periodName: 'Q',
    buttons: [
      { k: '2PM', label: '2 ✓', cls: 'make' },
      { k: '2PA', label: '2 ✗', cls: 'miss' },
      { k: '3PM', label: '3 ✓', cls: 'make' },
      { k: '3PA', label: '3 ✗', cls: 'miss' },
      { k: 'FTM', label: 'FT ✓', cls: 'make' },
      { k: 'FTA', label: 'FT ✗', cls: 'miss' },
      { k: 'OREB', label: 'O-Reb' },
      { k: 'DREB', label: 'D-Reb' },
      { k: 'AST', label: 'Ast' },
      { k: 'STL', label: 'Stl' },
      { k: 'BLK', label: 'Blk' },
      { k: 'TO', label: 'TO', cls: 'miss' },
      { k: 'PF', label: 'Foul', cls: 'miss' },
    ],
    points: { '2PM': 2, '3PM': 3, FTM: 1 },
    oppButtons: [{ pts: 1, label: '+1' }, { pts: 2, label: '+2' }, { pts: 3, label: '+3' }],
    // Box score columns: [header, fn(counts, extra) -> display]
    columns: [
      ['PTS', c => c.PTS],
      ['FG', c => `${c['2PM'] + c['3PM']}-${c['2PM'] + c['2PA'] + c['3PM'] + c['3PA']}`],
      ['FG%', c => pct(c['2PM'] + c['3PM'], c['2PM'] + c['2PA'] + c['3PM'] + c['3PA'])],
      ['3PT', c => `${c['3PM']}-${c['3PM'] + c['3PA']}`],
      ['FT', c => `${c.FTM}-${c.FTM + c.FTA}`],
      ['REB', c => c.OREB + c.DREB],
      ['OR', c => c.OREB],
      ['AST', c => c.AST],
      ['STL', c => c.STL],
      ['BLK', c => c.BLK],
      ['TO', c => c.TO],
      ['PF', c => c.PF],
    ],
    // Labels for the event log ("2 ✗" reads oddly there).
    logLabel: { '2PM': 'made 2', '2PA': 'missed 2', '3PM': 'made 3', '3PA': 'missed 3', FTM: 'made FT', FTA: 'missed FT',
      OREB: 'off. rebound', DREB: 'def. rebound', AST: 'assist', STL: 'steal', BLK: 'block', TO: 'turnover', PF: 'foul' },
  },
  soccer: {
    name: 'Soccer',
    onCourt: 11, periods: 2, periodMin: 40,
    periodName: 'H',
    buttons: [
      { k: 'G', label: 'Goal', cls: 'make' },
      { k: 'A', label: 'Assist' },
      { k: 'SOT', label: 'Shot on' },
      { k: 'SH', label: 'Shot off', cls: 'miss' },
      { k: 'SV', label: 'Save' },
      { k: 'TK', label: 'Tackle' },
      { k: 'FC', label: 'Foul', cls: 'miss' },
      { k: 'YC', label: 'Yellow', cls: 'miss' },
      { k: 'RC', label: 'Red', cls: 'miss' },
    ],
    points: { G: 1 },
    oppButtons: [{ pts: 1, label: 'Goal' }],
    columns: [
      ['G', c => c.G], ['A', c => c.A],
      ['SH', c => c.SH + c.SOT + c.G], ['SOT', c => c.SOT + c.G],
      ['SV', c => c.SV], ['TK', c => c.TK], ['FC', c => c.FC], ['YC', c => c.YC], ['RC', c => c.RC],
    ],
    logLabel: { G: 'goal', A: 'assist', SOT: 'shot on target', SH: 'shot off target', SV: 'save', TK: 'tackle', FC: 'foul', YC: 'yellow card', RC: 'red card' },
  },
  hockey: {
    name: 'Hockey',
    onCourt: 6, periods: 3, periodMin: 15,
    periodName: 'P',
    buttons: [
      { k: 'G', label: 'Goal', cls: 'make' },
      { k: 'A', label: 'Assist' },
      { k: 'SOG', label: 'Shot' },
      { k: 'HIT', label: 'Hit' },
      { k: 'BS', label: 'Block' },
      { k: 'FOW', label: 'FO won' },
      { k: 'FOL', label: 'FO lost', cls: 'miss' },
      { k: 'SV', label: 'Save' },
      { k: 'PEN', label: 'Penalty', cls: 'miss' },
    ],
    points: { G: 1 },
    oppButtons: [{ pts: 1, label: 'Goal' }],
    columns: [
      ['G', c => c.G], ['A', c => c.A], ['P', c => c.G + c.A],
      ['SOG', c => c.SOG + c.G], ['HIT', c => c.HIT], ['BS', c => c.BS],
      ['FO', c => `${c.FOW}-${c.FOW + c.FOL}`], ['SV', c => c.SV], ['PIM', c => c.PEN * 2],
    ],
    logLabel: { G: 'goal', A: 'assist', SOG: 'shot on goal', HIT: 'hit', BS: 'blocked shot', FOW: 'faceoff won', FOL: 'faceoff lost', SV: 'save', PEN: 'penalty' },
  },
};

function pct(made, att) { return att ? Math.round((made / att) * 100) + '%' : '–'; }

export function emptyCounts(sport) {
  const c = { PTS: 0 };
  for (const b of SPORTS[sport].buttons) c[b.k] = 0;
  return c;
}

/** Total game milliseconds elapsed right now (includes a running clock). */
export function gameNow(g) {
  const s = g.clock;
  return s.elapsed + (s.running ? Date.now() - s.startedAt : 0);
}

/** Milliseconds played in the current period. */
export function periodElapsed(g) {
  return gameNow(g) - g.clock.periodStart;
}

export function teamScore(g) {
  const pts = SPORTS[g.sport].points;
  let us = 0, them = 0;
  for (const e of g.events) {
    if (e.pid === 'OPP') them += e.pts || 0;
    else us += pts[e.stat] || 0;
  }
  return { us, them };
}

/**
 * Was player pid on the floor for event e? Uses the order things were tapped when we have it,
 * so a sub made while the clock is stopped is handled correctly; otherwise falls back to game time.
 */
function onFor(g, pid, e) {
  return g.stints.some(s => {
    if (s.pid !== pid) return false;
    if (e.seq != null && s.startSeq != null) return s.startSeq < e.seq && (s.endSeq == null || e.seq < s.endSeq);
    return s.start <= e.t && (s.end == null || e.t < s.end);
  });
}

/**
 * Per-player box score for one game: counts of each stat, PTS, minutes (ms), and +/-.
 * Returns Map pid -> { c, ms, pm }.
 */
export function boxScore(g, players) {
  const now = gameNow(g);
  const pts = SPORTS[g.sport].points;
  const rows = new Map();
  for (const p of players) rows.set(p.id, { c: emptyCounts(g.sport), ms: 0, pm: 0, gp: 0 });
  for (const s of g.stints) {
    const r = rows.get(s.pid);
    if (r) r.ms += (s.end ?? now) - s.start;
  }
  for (const e of g.events) {
    if (e.pid !== 'OPP') {
      const r = rows.get(e.pid);
      if (r && e.stat in r.c) { r.c[e.stat]++; r.c.PTS += pts[e.stat] || 0; }
    }
    // Plus/minus: everyone on the floor when points were scored.
    const scored = e.pid === 'OPP' ? -(e.pts || 0) : (pts[e.stat] || 0);
    if (scored) for (const [pid, r] of rows) if (onFor(g, pid, e)) r.pm += scored;
  }
  for (const [pid, r] of rows) {
    r.gp = r.ms > 0 || Object.entries(r.c).some(([, v]) => v > 0) || g.stints.some(s => s.pid === pid) ? 1 : 0;
  }
  return rows;
}

/** Sum box scores across games for season totals. */
export function seasonTotals(games, players, sport) {
  const tot = new Map();
  for (const p of players) tot.set(p.id, { c: emptyCounts(sport), ms: 0, pm: 0, gp: 0 });
  for (const g of games) {
    if (g.sport !== sport) continue;
    for (const [pid, r] of boxScore(g, players)) {
      const t = tot.get(pid);
      if (!t) continue;
      for (const k in r.c) t.c[k] += r.c[k];
      t.ms += r.ms; t.pm += r.pm; t.gp += r.gp;
    }
  }
  return tot;
}

export function fmtClock(ms) {
  ms = Math.max(0, ms);
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60), s = total % 60;
  if (ms < 60000 && ms > 0) {
    // Under a minute: show tenths like a scoreboard.
    return (ms / 1000).toFixed(1);
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function fmtMin(ms) {
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function fmtVideo(sec) {
  if (sec == null) return '';
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
