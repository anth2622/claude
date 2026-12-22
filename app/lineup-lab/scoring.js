// Turns an ESPN game log into DraftKings points per game.

const made = s => parseFloat(s) || 0; // "8-17" -> 8

const SCORE = {
  NBA(s) {
    const [pts, reb, ast, stl, blk] = ['points', 'totalRebounds', 'assists', 'steals', 'blocks'].map(k => made(s[k]));
    const tens = [pts, reb, ast, stl, blk].filter(v => v >= 10).length;
    return pts + 0.5 * made(s['threePointFieldGoalsMade-threePointFieldGoalsAttempted']) + 1.25 * reb + 1.5 * ast
      + 2 * stl + 2 * blk - 0.5 * made(s.turnovers) + (tens >= 2 ? 1.5 : 0) + (tens >= 3 ? 3 : 0);
  },
  NFL(s) {
    const v = k => made(s[k]);
    return v('passingYards') * 0.04 + v('passingTouchdowns') * 4 - v('interceptions') + (v('passingYards') >= 300 ? 3 : 0)
      + v('rushingYards') * 0.1 + v('rushingTouchdowns') * 6 + (v('rushingYards') >= 100 ? 3 : 0)
      + v('receptions') + v('receivingYards') * 0.1 + v('receivingTouchdowns') * 6 + (v('receivingYards') >= 100 ? 3 : 0)
      - v('fumblesLost');
  },
};

/** [{ event, date, pts, min }] newest first, preseason and did-not-plays removed. */
export function gamesFromLog(sport, log, now = Date.now()) {
  if (!log?.names || !log.events) return [];
  const out = [];
  for (const season of log.seasonTypes || []) {
    if (/preseason/i.test(season.displayName)) continue;
    for (const cat of season.categories || []) {
      if (cat.type !== 'event') continue;
      for (const { eventId, stats } of cat.events || []) {
        const date = Date.parse(log.events[eventId]?.gameDate);
        if (!stats?.length || !(now - date < 300 * 864e5)) continue;
        const s = Object.fromEntries(log.names.map((n, i) => [n, stats[i]]));
        if (sport === 'NBA' && !made(s.minutes)) continue;
        out.push({ event: eventId, date, pts: Math.round(SCORE[sport](s) * 100) / 100, min: made(s.minutes) });
      }
    }
  }
  const seen = new Set();
  return out.sort((a, b) => b.date - a.date).filter(g => !seen.has(g.event) && seen.add(g.event));
}
