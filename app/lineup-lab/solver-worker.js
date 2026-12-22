import { buildLineups } from './solver.js';

self.onmessage = ({ data: { job, problem, count } }) => {
  try {
    const lineups = buildLineups(problem, count, { onLineup: l => self.postMessage({ job, lineups: l, done: false }) });
    self.postMessage({ job, lineups, done: true });
  } catch (e) {
    self.postMessage({ job, error: e.message || String(e), done: true });
  }
};
