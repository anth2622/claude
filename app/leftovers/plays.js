// Finds each game's big play from ESPN's play-by-play. Only facts are kept: who, what kind of play, and when.
import { LEAGUES, facts, periodName } from './feed.js';

const clean = s => s.replace(/\s+/g, ' ').trim();

/** What happened, in plain words, or null when the play isn't one we can describe safely. */
export function describe(p, sport) {
  const t = clean(p.text || '');
  let m;
  if (sport === 'basketball') {
    if (!(m = t.match(/^(.+?) makes (?:(\d+)-foot )?(.+?)(?: \(.*\))?$/))) return null;
    const [, who, feet, kind] = m;
    const what = /free throw/i.test(kind) ? 'made a free throw' : /three|3-?pt/i.test(kind) || p.scoreValue === 3 ? `hit a three-pointer${feet ? ` from ${feet} feet` : ''}`
      : /dunk/i.test(kind) ? 'threw down a dunk' : /layup/i.test(kind) ? 'made a layup' : 'made a jump shot';
    return { who, what, size: Number(feet) || 0 };
  }
  if (sport === 'football') {
    const own = t.replace(/\s*\([^)]*\)?\s*$/, '');
    if ((m = own.match(/^(.+?) (\d+) yds? pass from (.+)$/i))) return { who: m[1], what: `caught a ${m[2]}-yard touchdown pass from ${m[3]}`, size: +m[2] };
    if ((m = own.match(/^(.+?) (\d+) yds? (?:rush|run)$/i))) return { who: m[1], what: `ran ${m[2]} ${m[2] === '1' ? 'yard' : 'yards'} for a touchdown`, size: +m[2] };
    if ((m = own.match(/^(.+?) (\d+) yds? field goal$/i))) return { who: m[1], what: `kicked a ${m[2]}-yard field goal`, size: 0 };
    if ((m = own.match(/^(.+?) (\d+) yds? (interception|fumble|punt|kickoff) (?:return|recovery)$/i))) return { who: m[1], what: `ran back ${{ i: 'an interception', f: 'a fumble', p: 'a punt', k: 'a kickoff' }[m[3][0].toLowerCase()]} ${m[2]} yards for a touchdown`, size: +m[2] };
    return null;
  }
  if (sport === 'hockey') {
    const who = p.participants?.find(x => x.type === 'scorer')?.athlete?.displayName;
    return who ? { who, what: 'scored the goal', size: 0 } : null;
  }
  if ((m = t.match(/^(\S+(?: Jr\.)?) (homered|singled|doubled|tripled|hit sacrifice fly|walked)\b/))) {
    return { who: m[1], what: { homered: 'hit a home run', singled: 'hit a single', doubled: 'hit a double', tripled: 'hit a triple', walked: 'drew a walk' }[m[2]] || 'hit a sacrifice fly', size: m[2] === 'homered' ? 1 : 0 };
  }
  return null;
}

function when(g, p) {
  const k = p.period?.number, clock = p.clock?.displayValue || '';
  if (g.sport === 'baseball') return `In the ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'][k - 1] || `${k}th`} inning`;
  const part = periodName(g, k);
  if (g.sport !== 'hockey') { // hockey's clock isn't clearly time left, so it isn't quoted
    const m = clock.match(/^(\d+):(\d\d)/), secs = m ? m[1] * 60 + +m[2] : /^\d+(\.\d+)?$/.test(clock) ? Math.floor(clock) : null;
    if (secs != null && secs < 60 && secs > 0) return `With ${secs} ${secs === 1 ? 'second' : 'seconds'} left in ${part}`;
    if (secs != null && secs >= 60 && secs < 300) return `With under ${Math.floor(secs / 60) + 1} minutes left in ${part}`;
  }
  return `In ${part}`;
}

/** The play that put the winner ahead for good if it was a late one, otherwise the longest one. */
export function bigPlay(summary, g) {
  const f = facts(g);
  if (f.tie) return null;
  const all = (summary.scoringPlays?.length ? summary.scoringPlays : (summary.plays || []).filter(p => p.scoringPlay))
    .filter(p => p.homeScore != null && p.awayScore != null);
  const last = all.at(-1), home = f.win === g.home, winId = f.win.id.split(':')[1];
  // A log that doesn't end on the final score is missing something, so nothing is claimed from it.
  if (!last || last.homeScore !== g.home.score || last.awayScore !== g.away.score) return null;
  const edge = p => (home ? p.homeScore - p.awayScore : p.awayScore - p.homeScore);
  let i = all.length;
  while (i > 0 && edge(all[i - 1]) > 0) i--;
  const go = all[i], late = go && (g.sport === 'hockey' || g.sport === 'baseball' || go.period.number > g.reg
    || (go.period.number === g.reg && (g.sport === 'football' || /^([0-4]:|\d+(\.\d+)?$)/.test(go.clock?.displayValue || ''))));
  if (late && String(go.team?.id) === winId) {
    const d = describe(go, g.sport);
    if (d) return { who: d.who, what: d.what, when: when(g, go), lead: true };
  }
  if (g.sport === 'hockey') return null;
  const best = all.map(p => ({ p, d: describe(p, g.sport) })).filter(x => x.d?.size > 0).sort((a, b) => b.d.size - a.d.size);
  const top = best[0], big = { football: 20, basketball: 28, baseball: 1 }[g.sport];
  const mine = g.sport === 'basketball' ? (String(top?.p.team?.id) === winId ? top : null) : best.find(x => String(x.p.team?.id) === winId);
  return mine && mine.d.size >= big ? { who: mine.d.who, what: mine.d.what, when: when(g, mine.p), lead: false } : null;
}

export async function addPlays(games, fetcher = (...a) => fetch(...a)) {
  for (let i = 0; i < games.length; i += 6) {
    await Promise.all(games.slice(i, i + 6).map(async g => {
      try {
        const path = LEAGUES.find(l => l.id === g.league).path;
        const res = await fetcher(`https://site.api.espn.com/apis/site/v2/sports/${path}/summary?event=${g.id.split(':')[1]}`, { signal: AbortSignal.timeout(20000) });
        if (res.ok) g.play = bigPlay(await res.json(), g);
      } catch { /* the story runs without it */ }
    }));
  }
}
