import { solveCeiling } from './ceiling.js';
import { estimateOwnership, tournamentPoints } from './ownership.js';
import { buildLineups } from './solver.js';

// crowd: a slate to estimate ownership for first. tournament: lean away from popular players.
// ceiling: aim for the best 1-in-100 score instead of the best average.
self.onmessage = ({ data: { job, problem, count, crowd, tournament, ceiling } }) => {
  try {
    if (crowd) {
      estimateOwnership(crowd);
      const own = new Map(crowd.players.map(p => [p.id, p.own]));
      self.postMessage({ job, own, done: false });
      if (tournament) for (const p of problem.players) for (const o of p.options) o.points = tournamentPoints(o.points, own.get(p.id));
    }
    const lineups = buildLineups(problem, count, { ...(ceiling ? { solveOne: solveCeiling } : {}), onLineup: l => self.postMessage({ job, lineups: l, done: false }) });
    self.postMessage({ job, lineups, done: true });
  } catch (e) {
    self.postMessage({ job, error: e.message || String(e), done: true });
  }
};
