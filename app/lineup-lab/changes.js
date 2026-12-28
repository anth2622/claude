// Remembers what a slate looked like the last time the user checked it, and explains what moved since.

const KINDS = [
  [/out, compared with|teammates available/, 'teammates'],
  [/^(Team|Opponent) expected to score/, 'line'],
  [/^Sportsbook props/, 'props'],
  [/^Form over|^Season average|^No games|^Few games/, 'form'],
  [/minutes lately$/, 'minutes'],
  [/^Starting tonight|^Coming off the bench|^Not the expected starter|^Starter not named|^Priced behind/, 'starter'],
  [/^Backup to|^Expected to start|^Backups who start/, 'qb'],
  [/^Questionable$/, 'status'],
];
const kindOf = label => KINDS.find(([r]) => r.test(label))?.[1] || label;
const round = v => Math.round(v * 10) / 10;

/**
 * all (slate id -> value) with one more added, keeping the latest `limit`. at(value, id): when it was saved.
 * Sorted by time on purpose: browsers list number-like keys lowest first, whatever order they were added in.
 */
export function keepLatest(all, id, value, limit, at = v => v.at) {
  const rest = Object.entries(all).filter(([k]) => k !== String(id)).sort((a, b) => (at(b[1], b[0]) || 0) - (at(a[1], a[0]) || 0));
  return Object.fromEntries([...(value ? [[id, value]] : []), ...rest].slice(0, limit));
}

/** A small copy of everything needed to compare later. picks: the user's own edits. */
export function snapshot(slate, lineup, settings, picks = {}, now = Date.now()) {
  const players = {};
  for (const p of slate.players) {
    if (!(p.proj > 0 || p.fppg > 0)) continue;
    const steps = {};
    for (const w of p.why || []) { const k = kindOf(w.label); steps[k] = round((steps[k] || 0) + w.value); }
    players[p.id] = {
      name: p.name, proj: round(p.proj), status: p.status || '', starting: p.starting ?? null, props: p.propsSay != null ? round(p.propsSay) : null,
      implied: p.implied ?? null, games: p.games?.length || 0, gone: !!p.disabled, steps, pick: picks[p.id] ? JSON.stringify(picks[p.id]) : '',
    };
  }
  return { at: now, settings, lineup, players };
}

/** Why one player's projection moved, biggest reason first. now: the live player, for up-to-date wording. */
export function reasons(before, after, now) {
  if (!before) return ['new to this slate'];
  const out = [];
  if (before.pick !== after.pick) return ['you changed this player'];
  if (after.gone && !before.gone) return ['removed by DraftKings'];
  if (before.status !== after.status) {
    out.push({ OUT: 'ruled out', D: 'now doubtful', Q: 'now questionable', '': 'no longer on the injury list' }[after.status]);
    if (after.status === 'OUT' || after.status === 'D') return out;
  }
  if (before.starting !== after.starting && after.starting !== null) out.push(after.starting ? 'confirmed starter' : 'not in the starting lineup');
  const label = kind => now?.why?.find(w => kindOf(w.label) === kind)?.label;
  const delta = k => (after.steps[k] || 0) - (before.steps[k] || 0);
  const moved = [];
  if (before.props === null && after.props !== null) moved.push([Math.abs(delta('props')) + 0.3, `sportsbook props posted, pointing to ${after.props.toFixed(1)}`]);
  else if (before.props !== null && after.props === null) moved.push([Math.abs(delta('props')) + 0.3, 'sportsbook props taken down']);
  else if (Math.abs((after.props || 0) - (before.props || 0)) >= 0.3) moved.push([Math.abs(after.props - before.props), `sportsbook props moved from ${before.props.toFixed(1)} to ${after.props.toFixed(1)}`]);
  for (const k of new Set([...Object.keys(before.steps), ...Object.keys(after.steps)])) {
    const d = delta(k);
    if (Math.abs(d) < 0.3 || k === 'props' || k === 'status' || (k === 'starter' && before.starting !== after.starting)) continue;
    if (k === 'line') moved.push([Math.abs(d), before.implied > 0 && after.implied > 0 ? `team's expected score moved from ${before.implied.toFixed(1)} to ${after.implied.toFixed(1)}` : after.implied > 0 ? 'betting line posted' : 'betting line taken down']);
    else if (k === 'teammates') moved.push([Math.abs(d), / out, /.test(label(k) || '') ? label(k).replace(/, compared.*/, '') : d > 0 ? 'fewer teammates available' : 'more teammates available']);
    else if (k === 'form') moved.push([Math.abs(d), after.games > before.games ? 'new game added to recent form' : 'updated stats']);
    else if (k === 'minutes') moved.push([Math.abs(d), d > 0 ? 'recent minutes up' : 'recent minutes down']);
    else moved.push([Math.abs(d), label(k) ? label(k)[0].toLowerCase() + label(k).slice(1) : k === 'qb' ? 'quarterback order changed' : 'an earlier adjustment no longer applies']);
  }
  moved.sort((a, b) => b[0] - a[0]);
  return [...out, ...moved.map(m => m[1])].slice(0, 2);
}

/**
 * What changed between two snapshots: { out, in: [{ name, from, to, why }], main, settings, close }.
 * main: whoever's projection moved most, for a stated reason.
 * close: nobody involved moved much, so small differences decided it. live: Map id -> player.
 */
export function compare(before, after, live = new Map()) {
  const ids = l => new Set(l.map(x => String(x.id)));
  const a = ids(before.lineup), b = ids(after.lineup);
  const row = id => {
    const old = before.players[id], cur = after.players[id];
    const from = old?.proj ?? null, to = cur?.proj ?? 0;
    const why = cur ? reasons(old, cur, live.get(id)) : ['no longer on this slate'];
    return { name: cur?.name || old?.name || 'Unknown player', from, to, why: from !== null && cur && Math.abs(to - from) < 0.3 && !/you|ruled|doubtful/.test(why[0] || '') ? [] : why };
  };
  const out = [...a].filter(x => !b.has(x)).map(row), into = [...b].filter(x => !a.has(x)).map(row);
  const size = r => Math.abs(r.to - (r.from ?? 0));
  const main = [...out, ...into].filter(r => r.why.length).sort((x, y) => size(y) - size(x))[0] || null;
  return { out, in: into, main, settings: before.settings !== after.settings, close: !main };
}
