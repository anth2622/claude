// Keeps a copy of each slate from the last look before lock, because DraftKings delists slates once they start.
// Also reads real ownership from a DraftKings contest standings file. Pure functions; storage lives in app.js.

import { normName } from './sources.js';

export const MAX_PAST = 20; // about 20 KB each

const pct = v => (v == null ? null : Math.round(v * 1000) / 10);
const tenth = v => Math.round((v || 0) * 10) / 10;

/** old: an earlier copy of the same slate, whose entered lineup and real ownership are kept. */
export function makePast(slate, lineups, old, now = Date.now()) {
  const used = new Set([...lineups, old?.entered || []].flat().map(x => String(x.id)));
  return {
    id: slate.id, sport: slate.sport, label: slate.label, type: slate.type, start: slate.start, savedAt: now,
    slots: slate.slots.map(s => [s.name, s.mult]),
    players: slate.players.filter(p => p.proj > 0 || used.has(String(p.id))).map(p => ({ id: p.id, name: p.name, pos: p.pos, team: p.team, proj: tenth(p.proj), own: pct(p.own), avg: p.fppg || 0, espn: p.espnId || null, game: p.game, start: p.start })),
    lineups: lineups.map(l => l.map(x => [x.id, x.slot])),
    entered: old?.entered || null, real: old?.real || null, contests: old?.contests || [],
  };
}

/** For slates looked at before copies were kept: whatever can be recovered from the other saved data, or null. */
export function recoverPast(record, entered, seen) {
  const info = record || entered?.info, snap = entered?.seen?.players ? entered.seen : seen;
  if (!info) return null;
  const players = new Map();
  for (const [id, p] of Object.entries(snap?.players || {})) if (p.proj > 0) players.set(id, { id, name: p.name, pos: '', team: '', proj: p.proj, own: null });
  for (const p of record?.graded ? [] : record?.players || []) players.set(String(p.id), { id: p.id, name: p.name, pos: p.pos, team: '', proj: tenth(p.proj), own: p.own ?? null });
  const known = l => (l?.length && l.every(x => players.has(String(x.id))) ? l.map(x => [x.id, x.slot]) : null);
  const mine = known(entered?.lineup), built = known(seen?.lineup);
  if (!mine && !built && ![...players.values()].some(p => p.own !== null)) return null;
  return { id: info.id, sport: info.sport, label: info.label, type: info.type, start: info.start, savedAt: record?.savedAt || snap?.at || null, slots: null, players: [...players.values()], lineups: built ? [built] : [], entered: mine, real: null };
}

/** Newest slates first, up to the limit. */
export const trimPast = all => Object.fromEntries(Object.values(all).sort((a, b) => b.start.localeCompare(a.start)).slice(0, MAX_PAST).map(x => [x.id, x]));

function cells(line) {
  const out = [];
  let cur = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) { if (c !== '"') cur += c; else if (line[i + 1] === '"') { cur += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  return [...out, cur].map(x => x.trim());
}

/** The CSV text of a standings file, whether it's zipped (as DraftKings sends it) or not. */
export async function standingsText(buffer) {
  const view = new DataView(buffer), bytes = new Uint8Array(buffer);
  if (buffer.byteLength < 22 || view.getUint32(0, true) !== 0x04034b50) return new TextDecoder().decode(bytes);
  try {
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    let at = view.getUint32(end + 16, true);
    for (let i = view.getUint16(end + 10, true); i > 0; i--) {
      const size = view.getUint32(at + 20, true), nameLength = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true);
      if (/\.csv$/i.test(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)))) {
        const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = new Blob([bytes.subarray(from, from + size)]);
        return await (view.getUint16(at + 10, true) ? new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : data).text();
      }
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
  } catch { /* damaged, or a browser too old to unzip */ }
  throw new Error("Couldn't read that zip. Unzip it in your Files app, then choose the CSV inside");
}

/** Real ownership and points by player name. Entrants' names in the file are never kept. */
export function parseStandings(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const head = cells(lines[0]).map(x => x.toLowerCase().replace(/[^a-z%]/g, ''));
  const at = { name: head.indexOf('player'), own: head.findIndex(x => x === '%drafted' || x === 'drafted'), pts: head.indexOf('fpts') };
  if (at.name < 0 || at.own < 0) throw new Error("That isn't a DraftKings contest standings file");
  const real = {};
  for (const line of lines.slice(1)) {
    const c = cells(line), name = normName(c[at.name] || ''), own = parseFloat(c[at.own]);
    if (!name || !Number.isFinite(own)) continue;
    const pts = parseFloat(c[at.pts]);
    const hit = real[name] ??= { own: 0, pts: null };
    hit.own = tenth(hit.own + own); // Showdown lists captain and flex separately
    // A captain's row can show 1.5x points, so the smaller one is the player's own score.
    if (Number.isFinite(pts)) hit.pts = hit.pts === null ? pts : Math.min(hit.pts, pts);
  }
  if (!Object.keys(real).length) throw new Error('That file has no ownership in it yet. It appears after the contest locks');
  return real;
}

/** One contest file: { id, entries, showdown, real }. id: the contest number in DraftKings' file name, so reloading a file replaces it. */
export function readContest(fileName, text) {
  const real = parseStandings(text), lines = text.split(/\r?\n/);
  const entries = lines.slice(1).filter(l => /^"?\d+"?,"?\d+/.test(l)).length;
  return { id: fileName.match(/\d{6,}/)?.[0] || `${entries}-${Object.keys(real).length}-${lines[1]?.split(',')[1]}`, entries, showdown: /,CPT,/.test(text), real };
}

const mostPicked = real => {
  const popular = Object.keys(real).filter(n => real[n].own >= 5);
  return popular.length ? popular : Object.keys(real);
};
/** Share of the file's popular players who are on this slate. */
function coverage(past, real) {
  const names = new Set(past.players.map(p => normName(p.name))), top = mostPicked(real);
  return top.filter(n => names.has(n)).length / top.length;
}

/** The saved slate with a contest file added. Several contests on one slate are combined, bigger ones counting more. */
export function addStandings(past, contest) {
  if (coverage(past, contest.real) < 0.6) throw new Error("That file's players don't match this slate");
  const names = new Set(past.players.map(p => normName(p.name)));
  const kept = { ...contest, real: Object.fromEntries(Object.entries(contest.real).filter(([n]) => names.has(n))) };
  const contests = [...(past.contests || []).filter(c => c.id !== kept.id), kept];
  const total = contests.reduce((n, c) => n + (c.entries || 1), 0), real = {};
  for (const c of contests) for (const [n, r] of Object.entries(c.real)) {
    const hit = real[n] ??= { own: 0, pts: null };
    hit.own += r.own * (c.entries || 1) / total;
    hit.pts ??= r.pts;
  }
  for (const r of Object.values(real)) r.own = tenth(r.own);
  return { ...past, contests, real };
}

/**
 * Which saved slate a contest file is from: { id, sure, options }, options best first. Player names alone can't tell two
 * nights apart, so it's only sure when the points in the file match results already scored for that slate.
 */
export function matchContest(contest, pasts, records) {
  const names = Object.keys(contest.real), options = [];
  for (const past of pasts) {
    const covered = coverage(past, contest.real);
    if (covered < 0.6 || contest.showdown !== (past.type === 'Showdown')) continue;
    const scored = (records.find(r => r.id === past.id && r.graded)?.players || []).filter(p => contest.real[normName(p.name)]?.pts != null);
    const same = scored.filter(p => Math.abs(p.actual - contest.real[normName(p.name)].pts) < 1).length / (scored.length || 1);
    const checked = scored.length >= 4;
    if (checked && same < 0.5) continue; // another night
    // A smaller slate's file also fits a bigger slate, but leaves teams nobody picked.
    const teams = new Map();
    for (const p of past.players) if (p.team) teams.set(p.team, teams.get(p.team) || names.includes(normName(p.name)));
    const used = teams.size ? [...teams.values()].filter(Boolean).length / teams.size : 1;
    options.push({ id: past.id, fit: covered * used, confirmed: checked && same >= 0.7 });
  }
  options.sort((a, b) => b.confirmed - a.confirmed || b.fit - a.fit);
  const [top, next] = options;
  return { id: top?.id ?? null, sure: !!top?.confirmed && top.fit >= 0.6 && !(next?.confirmed && next.fit > top.fit - 0.15), options: options.map(o => o.id) };
}

/** Real numbers for one player, or null when no file is loaded. Anyone missing from the file was on no rosters. */
export const realFor = (past, p) => (past.real ? past.real[normName(p.name)] || { own: 0, pts: null } : null);

/** How close the estimates were, over players that mattered (5% or more, estimated or real). */
export function ownershipMiss(past) {
  const rows = past.players.filter(p => p.own !== null).map(p => ({ est: p.own, real: realFor(past, p)?.own ?? null })).filter(r => r.real !== null && Math.max(r.est, r.real) >= 5);
  return rows.length ? { n: rows.length, miss: rows.reduce((s, r) => s + Math.abs(r.est - r.real), 0) / rows.length } : null;
}

/** Every slate with contest files, as compact text to share: estimates next to each contest's real ownership. No entrants; lineups only as totals. */
export function ownershipReport(pasts, version) {
  const clean = v => String(v ?? '').replace(/[|\n]/g, ' ');
  // Before version 17 only the combined numbers were kept, not which contest they came from.
  const slates = pasts.map(p => (p.real && !p.contests?.length ? { ...p, contests: [{ id: 'unknown', entries: 0, real: p.real }] } : p))
    .map(p => ({ ...p, contests: p.contests || [] })).filter(p => p.contests.length || (p.actual && Object.keys(p.actual).length)).sort((a, b) => a.start.localeCompare(b.start));
  if (!slates.length) return null;
  const lines = [`Lineup Lab ownership summary, version ${version}, ${slates.length} slate${slates.length > 1 ? 's' : ''}`];
  for (const s of slates) {
    const miss = ownershipMiss(s);
    lines.push('', `# ${s.sport} ${clean(s.label)} | ${s.type} | ${s.start.slice(0, 16)}Z | slate ${s.id}${miss ? ` | typical miss ${miss.miss.toFixed(1)} over ${miss.n}` : ''}`,
      `contests: ${s.contests.map(c => `${c.id} (${c.entries} entries)`).join(', ') || 'none loaded'}`);
    for (const [name, l] of [...(s.entered ? [['entered', s.entered]] : []), ...(s.lineups || []).slice(0, 1).map(l => ['app', l])]) {
      const t = lineupScore(s, l);
      lines.push(`${name} lineup total: projected ${t.projected.toFixed(1)}, scored ${t.scored === null ? '?' : t.scored.toFixed(1)}${t.missing.length ? ` without ${t.missing.map(clean).join(', ')}` : ''}`);
    }
    lines.push(['player', 'pos', 'team', 'proj', 'avg', 'scored', 'est', ...s.contests.map((_, i) => `real${i + 1}`)].join('|'));
    const own = (c, p) => c.real[normName(p.name)]?.own ?? 0;
    const top = p => Math.max(p.own ?? 0, ...s.contests.map(c => own(c, p)));
    for (const p of s.players.filter(x => top(x) >= 1).sort((a, b) => top(b) - top(a))) {
      lines.push([clean(p.name), clean(p.pos), clean(p.team), p.proj, p.avg ?? '', pointsFor(s, p) ?? '', p.own ?? '', ...s.contests.map(c => own(c, p))].join('|'));
    }
  }
  return lines.join('\n');
}

const HOUR = 36e5;
const lastStart = past => past.players.reduce((m, p) => Math.max(m, Date.parse(p.start) || 0), Date.parse(past.start));
const inLineups = past => new Set([...(past.entered || []), ...past.lineups.flat()].map(x => String(x[0])));

/** Players in this slate's saved lineups who still need a score, once its games should be over. */
export function unscored(past, now = Date.now()) {
  if (now < lastStart(past) + 2 * HOUR) return [];
  const ids = inLineups(past);
  return past.players.filter(p => ids.has(String(p.id)) && !['DST', 'K'].includes(p.pos) && past.actual?.[p.id] == null);
}

/**
 * Adds real points from ESPN game logs: { ...past, actual: { player id: points } }. logs: player id -> games. finals: finished game ids.
 * Someone with no line in a finished game their team played scored 0; until the team's results are posted, they're left for next time.
 */
export function scorePast(past, logs, finals) {
  const gameOf = p => {
    const from = Date.parse(p.start || past.start);
    return (logs[p.id] || []).find(g => finals.has(String(g.event)) && Math.abs(g.date - from) < (p.start ? 6 : 14) * HOUR);
  };
  const posted = new Set(past.players.filter(p => p.start && gameOf(p)).map(p => p.game));
  const actual = { ...past.actual };
  for (const p of past.players) {
    const g = gameOf(p);
    if (g) actual[p.id] = g.pts; else if (actual[p.id] == null && logs[p.id] && p.start && posted.has(p.game)) actual[p.id] = 0;
  }
  return { ...past, actual };
}

/** A player's real points: DraftKings' own number if a contest file has it, or else ours from the box score. */
export const pointsFor = (past, p) => realFor(past, p)?.pts ?? past.actual?.[p.id] ?? null;

/** { projected, scored, missing } for one saved lineup. scored is null until at least one player has a result. */
export function lineupScore(past, lineup) {
  const byId = new Map(past.players.map(p => [String(p.id), p]));
  let projected = 0, scored = 0, known = 0;
  const missing = [];
  for (const [id, slot] of lineup) {
    const p = byId.get(String(id)), mult = past.slots?.[slot]?.[1] ?? 1;
    if (!p) continue;
    projected += p.proj * mult;
    const pts = pointsFor(past, p);
    if (pts === null) missing.push(p.name); else { scored += pts * mult; known++; }
  }
  return { projected, scored: known ? scored : null, missing };
}
