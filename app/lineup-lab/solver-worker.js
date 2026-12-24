import { solveCeiling, solvedCeiling } from './ceiling.js';
import { estimateOwnership, tournamentPoints } from './ownership.js';
import { buildLineups, lateSwap } from './solver.js';

// crowd: a slate to estimate ownership for first. tournament: lean away from popular players.
// entered: the lineup the user already has in a contest, so lineup 1 becomes swap advice for it.
// ceiling: aim for the best 1-in-100 score instead of the best average.
self.onmessage = ({ data: { job, problem, count, crowd, tournament, ceiling, entered } }) => {
  try {
    if (crowd) {
      estimateOwnership(crowd);
      const own = new Map(crowd.players.map(p => [p.id, p.own]));
      self.postMessage({ job, own, done: false });
      if (tournament) for (const p of problem.players) for (const o of p.options) o.points = tournamentPoints(o.points, own.get(p.id));
    }
    const swap = entered && lateSwap(problem, entered, ceiling ? { solveOne: solveCeiling, value: l => solvedCeiling(problem, l) } : {});
    const same = (a, b) => a.every(x => b.some(y => y.id === x.id && y.slot === x.slot));
    const put = l => (swap ? [swap, ...l.filter(x => !same(x, swap))].slice(0, count) : l);
    const lineups = put(buildLineups(problem, count, { ...(ceiling ? { solveOne: solveCeiling } : {}), onLineup: l => self.postMessage({ job, lineups: put(l), done: false }) }));
    self.postMessage({ job, lineups, done: true });
  } catch (e) {
    self.postMessage({ job, error: e.message || String(e), done: true });
  }
};
