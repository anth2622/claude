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

SCORE.CFB = SCORE.NFL;

/** [{ event, date, team, pts, + minutes or attempts/carries/targets }] newest first, preseason and did-not-plays removed. */
export function gamesFromLog(sport, log, now = Date.now(), days = 300) {
  if (!log?.names || !log.events) return [];
  const out = [];
  for (const season of log.seasonTypes || []) {
    if (/preseason/i.test(season.displayName)) continue;
    for (const cat of season.categories || []) {
      if (cat.type !== 'event') continue;
      for (const { eventId, stats } of cat.events || []) {
        const date = Date.parse(log.events[eventId]?.gameDate);
        if (!stats?.length || !(now - date < days * 864e5)) continue;
        const s = Object.fromEntries(log.names.map((n, i) => [n, stats[i]]));
        if (sport === 'NBA' && !made(s.minutes)) continue;
        out.push({
          event: eventId, date, team: log.events[eventId].team?.abbreviation, pts: Math.round(SCORE[sport](s) * 100) / 100,
          ...(sport === 'NBA' ? { min: made(s.minutes), box: [+s.points || 0, +s.totalRebounds || 0, +s.assists || 0, made(s['threePointFieldGoalsMade-threePointFieldGoalsAttempted'])] } : { box: [s.passingYards, s.passingTouchdowns, s.rushingYards, s.receptions, s.receivingYards].map(v => +v || 0).concat((+s.rushingTouchdowns || 0) + (+s.receivingTouchdowns || 0)), att: made(s.passingAttempts), car: made(s.rushingAttempts), tgt: made(sport === 'CFB' ? s.receptions : s.receivingTargets) }),
        });
      }
    }
  }
  const seen = new Set();
  return out.sort((a, b) => b.date - a.date).filter(g => !seen.has(g.event) && seen.add(g.event));
}
