// Morning check: is there anything new to record? Prints "record=true" or "record=false" for the workflow.
// Usage: node server/check-leftovers.mjs LIVE_EDITION_URL   (run with TZ=America/New_York)
import { LEAGUES, dayKey, loadDay } from '../app/leftovers/feed.js';

/** Record when last night isn't up yet, or when more clips or games have arrived since it was. */
export function needed(live, day, now) {
  if (now.failed.length || now.pending) return false; // not final yet: a later try will get it
  if (live?.day !== day || !live.clips?.length) return true;
  const clips = games => games.filter(g => g.videoId).length;
  return now.games.length > live.games.length || clips(now.games) > clips(live.games);
}

if (process.argv[2]) {
  const day = dayKey(1);
  const live = await fetch(`${process.argv[2]}?t=${Date.now()}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const now = await loadDay(day, LEAGUES.map(l => l.id));
  const yes = needed(live, day, now);
  console.error(`${day}: ${now.games.length} games, live edition is ${live?.day || 'missing'}`);
  console.log(`record=${yes}`);
}
