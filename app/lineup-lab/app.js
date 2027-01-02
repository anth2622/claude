import { SPORTS, listSlates, loadSlate, loadInjuries, loadCollegeTeams, loadFinals, loadLines, loadRosterIds, loadGameLog, lastSeasonOf, findByName, normName, pool } from './sources.js';
import { gamesFromLog } from './scoring.js';
import { slateFromFile } from './salary-file.js';
import { canTrack, gradeRecord, isDue, makeRecord, summarize, trackingProblems, waitingFor } from './record.js';
import { mergeInjuries, project } from './project.js';
import { checkKey, hasProps, loadProps } from './props.js';
import { hasCeiling, lineupCeiling, playerCeiling } from './ceiling.js';
import { compare, keepLatest, snapshot } from './changes.js';
import { addStandings, lineupScore, makePast, matchContest, ownershipMiss, ownershipReport, pointsFor, readContest, realFor, recoverPast, scorePast, standingsText, trimPast, unscored } from './past.js';
import { crowdView } from './ownership.js';
import { loadTonight, loadUsualStarters } from './starters.js';

const VERSION = 22; // keep in step with the cache name in sw.js

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => `$${n.toLocaleString('en-US')}`;
const fmtTime = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDay = t => new Date(t).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

function load(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } }

const prefs = { sport: 'NBA', questionable: 'discount', count: 1, contest: 'cash', stack: '', ceiling: false, ...load('ll.prefs', {}) };
const state = {
  slates: null, error: '', slate: null, tab: 'lineup', open: null, search: '', pos: '', sort: 'proj',
  lineups: [], index: 0, solving: false, solveError: '', progress: null, loadedAt: 0, problems: [], injuriesFailed: '',
  view: 'slates', grading: false, pastId: null, pastIndex: 0,
  unsorted: [], contestNotes: [], // contest files waiting for the user to pick a slate, and ones that failed
  picks: {}, // playerId -> { mode: 'lock' | 'out', proj, sits: 'out' | 'in', role: 'start' | 'bench', min }
  entered: null, // { lineup, seen } the user entered
  seen: null, base: null, baseKind: 'check', // snapshots: the latest build, and the one to compare it with
};
const logCache = new Map(); // `${sport}:${espnId}` -> { at, games }
async function getGames(sport, id, fresh = false) {
  const key = `${sport}:${id}`, hit = logCache.get(key);
  if (hit && !fresh && Date.now() - hit.at < 2 * 36e5) return hit.games;
  const games = gamesFromLog(sport, await loadGameLog(sport, id));
  logCache.set(key, { at: Date.now(), games });
  return games;
}
let loadJob = 0;

// Last season never changes, so each player's average is fetched once and kept.
async function loadLastSeason(sport, wanted, stillWanted) {
  const season = lastSeasonOf(sport), key = `ll.last.${sport}`;
  const saved = load(key, {});
  const byId = saved.season === season ? saved.players : {};
  await pool(wanted.filter(([, id]) => !(id in byId)), 10, async ([, id]) => {
    if (!stillWanted()) return;
    try {
      const games = gamesFromLog(sport, await loadGameLog(sport, id, season), Date.now(), 900);
      byId[id] = [games.length, games.length ? Math.round(games.reduce((s, g) => s + g.pts, 0) / games.length * 10) / 10 : 0];
    } catch { /* no page for that season, or a blip: salary is used instead */ }
  });
  save(key, { season, players: byId });
  return Object.fromEntries(wanted.filter(([, id]) => byId[id]).map(([p, id]) => [p.id, { n: byId[id][0], avg: byId[id][1] }]));
}

// ---------- loading ----------

async function openList() {
  recoverPasts(); // before grading, which trims records
  gradeDue();
  loadJob++;
  stopSolver();
  Object.assign(state, { slate: null, slates: null, error: '' });
  render();
  try {
    const slates = await listSlates();
    state.slates = slates;
    state.listedAt = Date.now();
    if (!state.slates.some(s => s.sport === prefs.sport) && state.slates.length) prefs.sport = state.slates[0].sport;
  } catch (e) { state.error = `Couldn't load slates: ${e.message}`; }
  if (!state.slate) render();
}

async function openFile(file) {
  try {
    const info = slateFromFile(await file.text());
    loadJob++;
    await openSlate(info);
  } catch (e) { toast(e.message); }
}

async function openSlate(info) {
  state.picks = load('ll.picks', {})[info.id] || {};
  state.entered = load('ll.entered', {})[info.id] || null;
  Object.assign(state, { seen: null, base: load('ll.seen', {})[info.id] || null, baseKind: 'check' });
  Object.assign(state, { slate: { ...info, players: null }, tab: 'lineup', open: null, search: '', pos: '', lineups: [], index: 0, solveError: '' });
  scrollTo(0, 0);
  await refresh();
}

/** Pulls the player pool, injuries, lines and game logs, then rebuilds. */
async function refresh({ byHand = false, auto = false } = {}) {
  const job = ++loadJob;
  const info = state.slate, { sport } = info;
  const before = info.players ? new Map(info.players.map(p => [p.id, p])) : null;
  const problems = [];
  let injuriesFailed = '';
  const report = (label, done) => { if (job === loadJob) { state.progress = { label, done }; render(); } };
  const optional = (what, promise, empty) => promise.catch(e => { problems.push(`${what} (${e.message})`); return empty; });
  state.error = '';
  try {
    report('Getting players and injuries', 0.1);
    const [slate, fresh] = await Promise.all([
      info.file ? slateFromFile(info.file) : loadSlate(info),
      loadInjuries(sport).catch(() => null),
    ]);
    if (job !== loadJob) return;
    // A failed injury feed must never read as "everyone is healthy": keep the last good report and say so.
    const injuries = fresh || info.injuries || [];
    const injuriesAt = fresh ? Date.now() : info.injuriesAt;
    if (!fresh) {
      injuriesFailed = info.injuries ? `ESPN's injury report didn't load. Using the one from ${fmtTime(injuriesAt)}.`
        : "ESPN's injury report didn't load, so this lineup only knows about DraftKings' own injury tags. Refresh before you use it.";
    }
    if (sport === 'CFB') {
      slate.teamMap = await optional('ESPN team pages', loadCollegeTeams(slate.matchups), {});
      const lost = [...new Set(slate.players.map(p => p.team))].filter(t => !slate.teamMap[t]);
      if (lost.length && Object.keys(slate.teamMap).length) problems.push(`Game logs and betting lines for ${lost.join(', ')} (school not found on ESPN)`);
      if (job !== loadJob) return;
    }
    mergeInjuries(sport, slate.players, injuries, slate.teamMap);
    const teams = [...new Set(slate.players.map(p => p.team))];
    const wantsLogs = SPORTS[sport].logs;
    report(wantsLogs ? 'Getting game logs' : 'Getting betting lines', 0.25);
    const [lines, ids] = await Promise.all([
      optional('Betting lines', loadLines(sport, slate.players.map(p => p.start)), {}),
      wantsLogs ? optional('Game logs', loadRosterIds(sport, teams, slate.teamMap), {}) : {},
    ]);
    // The key is the user's own. Problems here don't stop anything else, including Track record.
    const key = hasProps(sport) && load('ll.oddsKey', '');
    let props = {}, propsNote = '';
    if (key) {
      const cache = load('ll.props', {});
      try {
        const got = await loadProps(sport, slate.matchups, key, cache, byHand ? 2 * 60e3 : auto ? 20 * 60e3 : 10 * 60e3);
        props = got.props;
        if (got.missing) propsNote = `No sportsbook props yet for ${got.missing} game${got.missing > 1 ? 's' : ''}. They're often posted later in the day.`;
      } catch (e) { propsNote = `Sportsbook props didn't load (${e.message}). Check your key on the slate list.`; }
      save('ll.props', cache);
      if (job !== loadJob) return;
    }
    const logs = {};
    let lastSeason = {};
    if (wantsLogs) {
      const wanted = slate.players.filter(p => p.fppg > 0 && p.pos !== 'DST')
        .map(p => [p, findByName(ids[p.team] || {}, p.name) || p.injury?.espnId]).filter(x => x[1]);
      let done = 0, failed = 0;
      await pool(wanted, 10, async ([p, id]) => {
        if (job !== loadJob) return;
        p.espnId = id;
        try {
          logs[p.id] = await getGames(sport, id);
        } catch { failed++; }
        if (++done % 10 === 0) report('Getting game logs', 0.25 + 0.5 * done / wanted.length);
      });
      report('Checking last season', 0.8);
      lastSeason = await loadLastSeason(sport, wanted, () => job === loadJob);
      if (!wanted.length || failed > wanted.length / 10) problems.push(`Some game logs (${failed || 'all'} missing)`);
    }
    let starters = {};
    if (sport === 'NBA') {
      report('Checking starting lineups', 0.9);
      try {
        const { teams: tonight } = await loadTonight(teams, slate.players.map(p => p.start));
        const cache = load('ll.starters', {});
        starters = { tonight, usual: await loadUsualStarters(slate.players, logs, tonight, cache) };
        save('ll.starters', cache);
      } catch (e) { problems.push(`Starting lineups (${e.message})`); }
    }
    if (job !== loadJob) return;
    if (!SPORTS[sport].espn) problems.push('ESPN injury reports (not offered for this sport, so only DraftKings\' own tags are used)');
    Object.assign(state, { slate: { ...slate, logs, lastSeason, lines, props, propsNote, starters, injuries: fresh || info.injuries, injuriesAt }, problems, injuriesFailed, loadedAt: Date.now(), progress: null });
    // Only save a fair record: everything loaded, before lock, and without the user's own changes.
    if (fresh && !problems.length && canTrack(sport) && Date.parse(slate.start) > Date.now()) {
      runModel(state.slate, {});
      track({ ...state.slate, players: state.slate.players.map(p => ({ ...p, model: p.proj })) });
    }
    // Automatic reruns keep comparing with the last time the user looked.
    if (before && state.seen && !(auto && state.base && state.baseKind === 'check')) Object.assign(state, { base: state.seen, baseKind: 'check' });
    rebuild();
    if (before && fresh) announceChanges(before, slate.players, auto);
  } catch (e) {
    if (job !== loadJob) return;
    Object.assign(state, { progress: null, error: `Couldn't load this slate: ${e.message}` });
    render();
  }
}

function announceChanges(before, players, quiet) {
  const inLineup = new Set(state.lineups.flat().map(x => x.id));
  const news = players.filter(p => before.has(p.id) && (before.get(p.id).status || '') !== (p.status || '') && (p.fppg >= 10 || inLineup.has(p.id)));
  const role = p => (p.starting === null || p.usualStart === null ? '' : p.starting && p.usualStart < 0.5 ? 'starting' : !p.starting && p.usualStart > 0.5 ? 'on the bench' : '');
  const moved = players.filter(p => before.has(p.id) && before.get(p.id).starting !== p.starting && role(p));
  const words = { OUT: 'out', D: 'doubtful', Q: 'questionable', '': 'cleared' };
  const all = [...news.map(p => `${p.name}: ${words[p.status]}`), ...moved.map(p => `${p.name}: ${role(p)}`)];
  if (all.length) toast(all.slice(0, 4).join(' · ') + (all.length > 4 ? ` · +${all.length - 4} more` : ''));
  else if (!quiet) toast('Updated. No status or starter changes.');
}

// ---------- optimizing ----------

// NFL: players who tend to have big games together. own = the quarterback's team, opp = the other side (the bring-back).
const STACKS = {
  'wr-back': ['QB + WR/TE + bring-back', { own: { 'WR/TE': 1 }, opp: { 'WR/TE': 1 } }],
  'wr2-back': ['QB + 2 WR/TE + bring-back', { own: { 'WR/TE': 2 }, opp: { 'WR/TE': 1 } }],
  'rbwr-back': ['QB + RB + WR/TE + bring-back', { own: { RB: 1, 'WR/TE': 1 }, opp: { 'WR/TE': 1 } }],
  wr: ['QB + WR/TE', { own: { 'WR/TE': 1 } }],
  wr2: ['QB + 2 WR/TE', { own: { 'WR/TE': 2 } }],
  rbwr: ['QB + RB + WR/TE', { own: { RB: 1, 'WR/TE': 1 } }],
};
const canStack = s => s.sport === 'NFL' && !s.showdown;
const stackFor = s => (canStack(s) && STACKS[prefs.stack]?.[1]) || null;

let worker = null, solveJob = 0;
function stopSolver() { worker?.terminate(); worker = null; state.solving = false; }

const runModel = (slate, manual) => project(slate, {
  logs: slate.logs, lastSeason: slate.lastSeason, lines: slate.lines, props: slate.props, starters: slate.starters, manual, questionable: prefs.questionable,
});

function rebuild() {
  const { slate } = state;
  runModel(slate, state.picks);
  const mine = new Map((state.entered?.lineup || []).map(x => [x.id, x.slot]));
  const now = Date.now();
  const players = [];
  for (const p of slate.players) {
    const pick = state.picks[p.id] || {};
    p.model = p.proj;
    if (pick.proj != null) p.proj = pick.proj;
    p.started = Date.parse(p.start) <= now;
    // Late swap: entered players whose games have started stay in their spots.
    const played = p.started && mine.has(p.id);
    const locked = pick.mode === 'lock' || played;
    if (!played && (p.started || p.disabled || (!locked && (pick.mode === 'out' || !(p.proj > 0))))) continue;
    players.push({
      id: p.id, team: p.team, opp: p.opp, pos: p.pos, game: p.game, start: p.start, proj: p.proj, locked,
      options: p.options.filter(o => !played || o.slot === mine.get(p.id)).map(o => ({ slot: o.slot, salary: o.salary, points: p.proj * slate.slots[o.slot].mult })),
    });
  }
  stopSolver();
  const job = ++solveJob;
  Object.assign(state, { solving: true, solveError: '', lineups: [], index: 0 });
  worker = new Worker('solver-worker.js', { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.job !== solveJob) return;
    if (data.own) { for (const p of slate.players) p.own = data.own.get(p.id) ?? null; render(); return; }
    if (data.lineups) state.lineups = data.lineups;
    if (data.done) {
      state.solving = false;
      if (data.lineups?.length) { remember(slate); keepPast(slate); }
      if (data.error) state.solveError = `The optimizer stopped: ${data.error}`;
      else if (!data.lineups.length) {
        state.solveError = stackFor(slate) ? 'No legal lineup fits that stack with the players left. Choose another stack, or None.' : players.some(p => p.locked) ? 'No legal lineup fits those locked players. Unlock one and it will try again.'
          : slate.players.some(p => p.started) ? 'Games on this slate have started, so there aren\'t enough players left for a full lineup.'
            : 'There aren\'t enough available players to fill a legal lineup.';
      }
    }
    render();
  };
  worker.onerror = e => { if (job === solveJob) { Object.assign(state, { solving: false, solveError: `The optimizer couldn't start: ${e.message || 'update your browser and try again'}` }); render(); } };
  const { cap, slots, order, minGames, minTeams } = slate;
  worker.postMessage({ job, count: prefs.count, crowd: crowdView(slate), tournament: prefs.contest === 'gpp', entered: state.entered?.lineup.map(x => ({ id: x.id, slot: x.slot })), ceiling: prefs.ceiling && hasCeiling(slate.sport), problem: { sport: slate.sport, showdown: slate.showdown, cap, slots, order, minGames, minTeams, players, stack: stackFor(slate) } });
  render();
}

// ---------- track record ----------

const MAX_RECORDS = 120; // about 2 MB; browsers allow around 5
let trackWorker = null;

/** Saves this slate's projections, replacing any earlier save, so the last look before lock counts. */
function track(slate) {
  trackWorker?.terminate();
  const problems = trackingProblems(slate), lineups = {};
  let own;
  const w = trackWorker = new Worker('solver-worker.js', { type: 'module' });
  w.onmessage = ({ data }) => {
    if (data.own) own = data.own;
    if (!data.done) return;
    lineups[data.job] = data.lineups?.[0];
    if (!('model' in lineups && 'average' in lineups)) return;
    w.terminate();
    if (!lineups.model || !lineups.average || Date.parse(slate.start) <= Date.now()) return;
    const all = load('ll.record', []).filter(r => r.id !== slate.id);
    save('ll.record', [...all, makeRecord(slate, lineups, Date.now(), own)].slice(-MAX_RECORDS));
  };
  for (const job of ['model', 'average']) w.postMessage({ job, count: 1, problem: problems[job], crowd: job === 'model' ? crowdView(slate) : null });
}

/** Scores finished slates. Runs when the app opens; anything not posted yet waits for next time. */
async function gradeDue() {
  if (state.grading) return;
  const due = load('ll.record', []).filter(r => isDue(r));
  const pasts = Object.values(load('ll.past', {})).filter(x => canTrack(x.sport) && Date.now() - Date.parse(x.start) < 8 * 864e5 && unscored(x).length);
  if (!due.length && !pasts.length) return;
  state.grading = true;
  state.gradeError = false;
  if (state.view === 'record') render();
  for (const r of due) {
    try {
      const finals = await loadFinals(r.sport, r.players.map(p => p.start));
      const logs = {};
      const ids = [...new Set(r.players.map(p => p.espn).filter(Boolean))];
      await pool(ids, 8, async id => { logs[id] = await getGames(r.sport, id, true); });
      const graded = gradeRecord(r, logs, finals);
      if (graded) save('ll.record', load('ll.record', []).map(x => (x.id === r.id ? graded : x)));
    } catch { state.gradeError = true; /* tries again next time */ }
  }
  for (const x of pasts) {
    try {
      const wanted = unscored(x), teams = [...new Set(wanted.map(p => p.team).filter(Boolean))];
      const finals = await loadFinals(x.sport, [...new Set(x.players.map(p => p.start || x.start))]);
      // Copies saved by older versions don't have ESPN ids.
      const ids = x.sport !== 'CFB' && wanted.some(p => !p.espn) && teams.length ? await loadRosterIds(x.sport, teams) : {};
      const logs = {};
      await pool(wanted, 8, async p => { const id = p.espn || findByName(ids[p.team] || {}, p.name); if (id) logs[p.id] = await getGames(x.sport, id, true); });
      const all = load('ll.past', {});
      if (all[x.id]) { all[x.id] = { ...all[x.id], actual: scorePast(x, logs, finals).actual }; save('ll.past', all); }
    } catch { state.gradeError = true; }
  }
  state.grading = false;
  if (state.view !== 'slates' && !state.slate) render();
}

function recordView() {
  const all = load('ll.record', []);
  const waiting = all.filter(r => !r.graded);
  const intro = `<p class="small muted">Open an NBA, NFL or college football slate before it locks and its projections are saved here, then scored after the games. Your locks and edits don't count, so this tests the app itself.</p>`;
  if (!all.length && !Object.values(load('ll.past', {})).some(x => Date.parse(x.start) <= Date.now())) return `${intro}<p>Nothing saved yet.</p>`;
  const VERDICT = {
    better: ['Beating the averages', 'The projections have been closer than DraftKings\' averages by more than luck would explain.'],
    same: ['No clear edge', 'So far you\'d have done about as well using DraftKings\' season averages.'],
    worse: ['Losing to the averages', 'DraftKings\' plain season averages have been closer than these projections.'],
  };
  const f = n => n.toFixed(1);
  const cards = ['NBA', 'NFL', 'CFB'].map(k => [k, summarize(all, k)]).filter(([, x]) => x.slates).map(([k, x]) => {
    const [title, text] = VERDICT[x.verdict] || ['Too early to tell', `${x.nights} of ${x.minNights} nights needed before the numbers mean much.`];
    return `<h2>${SPORTS[k].name}</h2><div class="list detail" style="padding:14px"><b>${title}</b><p style="margin-top:2px">${text}</p>
      <table class="cmp"><tr><td></td><td>This app</td><td>DK average</td></tr>
      ${x.players ? `<tr><td>Typical miss per player</td><td class="num">${f(x.missModel)}</td><td class="num">${f(x.missAverage)}</td></tr>` : ''}
      ${x.lineups ? `<tr><td>Average lineup score</td><td class="num">${f(x.lineupModel)}</td><td class="num">${f(x.lineupAverage)}</td></tr>
      <tr><td>Better lineup</td><td class="num">${x.wins}</td><td class="num">${x.lineups - x.wins - x.ties}</td></tr>` : ''}</table>
      <p class="small muted">${x.players} player games, ${x.slates} slate${x.slates > 1 ? 's' : ''}${x.ties ? `, ${x.ties} tied` : ''}.${x.players ? ` Projections run ${f(Math.abs(x.bias))} points too ${x.bias > 0 ? 'high' : 'low'} on average.` : ''}${k === 'NFL' ? ' Defenses and kickers aren\'t scored.' : ''}</p></div>`;
  }).join('');
  const past = load('ll.past', {}), started = Object.values(past).filter(x => Date.parse(x.start) <= Date.now());
  const list = [...all, ...started.filter(x => !all.some(r => r.id === x.id))].sort((a, b) => b.start.localeCompare(a.start));
  const line = (name, a, b) => `<span class="muted">${name}</span> <b>${a}</b>${b ? ` <span class="muted">${b}</span>` : ''}`;
  const side = r => {
    const mine = past[r.id]?.entered && lineupScore(past[r.id], past[r.id].entered);
    const yours = mine && mine.scored !== null ? [line('Yours', f(mine.scored) + (mine.missing.length ? '*' : ''), `of ${f(mine.projected)} proj.`)] : [];
    const tested = !('model' in r || r.graded) ? [] : !r.graded ? [`<span class="muted">${waitingFor(r)}</span>`]
      : r.lineup ? [line("App's", f(r.lineup.model), `of ${f(r.lineup.expected)} proj.`), line('DK avg', f(r.lineup.average))] : ['<span class="muted">App\'s lineup not scored</span>'];
    return [...yours, ...tested].join('<br>') || '<span class="muted">Not scored</span>';
  };
  const row = r => {
    const open = past[r.id] && Date.parse(r.start) <= Date.now();
    const body = `<span class="grow"><b>${r.sport} ${esc(r.label)}</b><br><span class="small muted">${r.type} · ${fmtDay(r.start)}</span>${open ? `<br><span class="small link">${past[r.id].real ? 'Lineups and real ownership' : 'Lineups and ownership'} ›</span>` : ''}</span>
      <span class="small num" style="text-align:right">${side(r)}</span>`;
    return open ? `<li><button class="tap" data-past="${r.id}">${body}</button></li>` : `<li class="tap">${body}</li>`;
  };
  return `${intro}${state.grading ? '<p class="muted">Checking results…</p>' : state.gradeError ? '<p class="note bad">ESPN\'s results didn\'t load. Open this page again to retry.</p>' : ''}${cards}
    ${started.length ? contestFiles() : ''}
    <h2>Slates</h2><p class="small muted">Tap a slate that has started to see its lineups and ownership. <b>Yours</b> is the lineup you marked as entered. <b>App's</b> is the highest-projected lineup before lock, without your locks, stacks or tournament settings. <b>DK avg</b> is the one DraftKings' season averages would pick. * means some players aren't scored.</p>
    <ul class="list">${list.map(row).join('')}</ul>
    ${waiting.length < all.length ? '<p><button class="btn" data-act="record-csv">Download results</button></p>' : ''}
    <p class="small muted">Saved only on this device, in this browser or installed app. Deleting the app or clearing site data erases it.</p>`;
}

// ---------- past slates ----------

/** Before lock, every build replaces the saved copy, so it ends up showing the last look before lock. */
function keepPast(s) {
  if (s.file || Date.parse(s.start) <= Date.now()) return;
  const all = load('ll.past', {}), mine = state.entered?.lineup;
  all[s.id] = makePast(s, state.lineups, { ...all[s.id], entered: mine ? mine.map(x => [x.id, x.slot]) : null });
  save('ll.past', trimPast(all));
}

/** Slates that started before copies were kept: save what's left of them. */
function recoverPasts() {
  const all = load('ll.past', {}), records = load('ll.record', []), entered = load('ll.entered', {}), seen = load('ll.seen', {});
  let found = false;
  for (const id of new Set([...records.map(r => String(r.id)), ...Object.keys(entered)])) {
    const record = records.find(r => String(r.id) === id), start = record?.start || entered[id]?.info.start;
    if (all[id] || !(Date.parse(start) <= Date.now())) continue;
    const past = recoverPast(record, entered[id], seen[id]);
    if (past) { all[id] = past; found = true; }
  }
  if (found) save('ll.past', trimPast(all));
}

function pastView() {
  const past = load('ll.past', {})[state.pastId];
  if (!past) return '<p>This slate is no longer saved.</p>';
  const players = new Map(past.players.map(p => [String(p.id), p]));
  const lineups = [...(past.entered ? [['Lineup you entered', past.entered]] : []), ...past.lineups.map((l, i) => [past.lineups.length > 1 ? `App's lineup ${i + 1} of ${past.lineups.length}` : "App's lineup", l])];
  const at = Math.min(state.pastIndex, Math.max(0, lineups.length - 1)), shown = lineups[at];
  const est = p => (p.own === null ? '–' : `${p.own.toFixed(p.own < 10 ? 1 : 0)}%`);
  const act = p => { const r = realFor(past, p); return r ? `${r.own.toFixed(r.own < 10 ? 1 : 0)}%` : ''; };
  const anyScored = past.players.some(p => pointsFor(past, p) !== null);
  const pts = p => { const v = pointsFor(past, p); return v == null ? '–' : v.toFixed(1); };
  const head = `<tr><th>Player</th><th>Proj.</th>${anyScored ? '<th>Scored</th>' : ''}<th>Est. own</th>${past.real ? '<th>Real own</th>' : ''}</tr>`;
  const line = (p, slot) => `<tr><td><b>${esc(p.name)}</b><br><span class="small muted">${esc([slot || p.pos, p.team].filter(Boolean).join(' · '))}</span></td><td class="num">${p.proj.toFixed(1)}</td>${anyScored ? `<td class="num">${pts(p)}</td>` : ''}<td class="num">${est(p)}</td>${past.real ? `<td class="num"><b>${act(p)}</b></td>` : ''}</tr>`;
  const total = shown && lineupScore(past, shown[1]);
  const miss = ownershipMiss(past);
  const rank = p => Math.max(p.own ?? 0, realFor(past, p)?.own ?? 0);
  const popular = past.players.filter(p => rank(p) >= 1).sort((a, b) => rank(b) - rank(a)).slice(0, 100);
  return `<p class="small muted">${past.savedAt ? `From your last look before lock, ${when(past.savedAt)}.` : 'From before lock.'} Ownership is the app's estimate${past.real ? ', next to the real numbers from your contest file' : ''}.</p>
    ${miss ? `<p class="note"><b>Estimates were off by ${miss.miss.toFixed(1)} points on average</b><br>Across ${miss.n} players at 5% or more, estimated or real.</p>` : ''}
    ${shown ? `<div class="pager">${lineups.length > 1 ? `<button class="btn icon" data-pstep="-1" aria-label="Previous lineup" ${at ? '' : 'disabled'}>‹</button>` : ''}<span><b>${shown[0]}</b></span>${lineups.length > 1 ? `<button class="btn icon" data-pstep="1" aria-label="Next lineup" ${at < lineups.length - 1 ? '' : 'disabled'}>›</button>` : ''}</div>
      <div class="list"><table class="cmp own">${head}${shown[1].map(([id, slot]) => (players.has(String(id)) ? line(players.get(String(id)), past.slots?.[slot]?.[0]) : '')).join('')}</table></div>
      <p><b>${total.scored === null ? 'Not scored yet' : `Scored ${total.scored.toFixed(1)}`}</b> <span class="muted">· projected ${total.projected.toFixed(1)}</span>${total.scored !== null && total.missing.length ? `<br><span class="small muted">No points yet for ${esc(total.missing.join(', '))}. Defenses and kickers need a contest file.</span>` : ''}${past.slots?.some(x => x[1] > 1) ? '<br><span class="small muted">The captain counts 1.5 times in these totals.</span>' : ''}</p>` : '<p class="muted">No lineup was saved for this slate.</p>'}
    <h2>Real ownership</h2><p class="small muted">DraftKings only shares this with people in the contest. After lock, open your contest's standings on the DraftKings website, export them to CSV, then open that file here (zipped is fine). Only player ownership and points are kept, on this device.</p>
    ${past.contests?.length ? `<p class="small muted">Loaded: ${past.contests.length} contest${past.contests.length > 1 ? 's, combined,' : ''} with ${past.contests.reduce((n, c) => n + c.entries, 0).toLocaleString('en-US')} entries.</p>` : ''}
    <label class="btn file">${past.real ? 'Add another contest file' : 'Open contest file'}<input id="standings" type="file" multiple accept=".csv,.zip,text/csv,application/zip"></label>
    <h2>Most owned</h2>${popular.length ? `<div class="list"><table class="cmp own">${head}${popular.map(p => line(p)).join('')}</table></div>` : '<p class="muted">No ownership estimates were saved for this slate.</p>'}`;
}

/** Adds contest files. slateId: the slate they belong to, or null to work it out from the files. */
async function openContests(files, slateId = null) {
  if (slateId === null) await gradeDue(); // fresh results help tell nights apart
  const added = [], notes = [];
  for (const file of files) {
    try {
      const contest = readContest(file.name, await standingsText(await file.arrayBuffer()));
      const all = load('ll.past', {}), started = Object.values(all).filter(x => Date.parse(x.start) <= Date.now());
      const found = slateId !== null ? { id: slateId, sure: true } : matchContest(contest, started, load('ll.record', []));
      if (found.sure) { putContest(found.id, contest); added.push(found.id); }
      else if (found.id !== null) state.unsorted = [...state.unsorted.filter(u => u.contest.id !== contest.id), { contest, name: file.name, options: found.options }];
      else notes.push(`${file.name}: no saved slate matches. The slate has to be opened here before it locks.`);
    } catch (e) { notes.push(`${file.name}: ${e.message}.`); }
  }
  state.contestNotes = notes;
  render();
  if (added.length) toast(files.length === 1 ? `Real ownership added${slateId === null ? ` to ${slateName(added[0])}` : ''}` : `Added ${added.length} of ${files.length} files`);
  else if (slateId !== null) toast(notes[0] || '');
}

function putContest(id, contest) {
  const all = load('ll.past', {});
  all[id] = addStandings(all[id], contest);
  save('ll.past', all);
  if (!load('ll.past', {})[id]?.contests?.some(c => c.id === contest.id)) throw new Error('This device is out of storage for the app');
}

const slateName = id => { const p = load('ll.past', {})[id]; return p ? `${p.sport} ${p.label}, ${new Date(p.start).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}` : 'Past slate'; };

// DraftKings opens most of its links in its own app, which can't export standings. Its sign-in page stays in the browser.
function contestFiles() {
  return `<h2>Real ownership</h2><p class="small muted">On DraftKings, open a finished contest's standings and export them. Then add the zips here, as many as you like. Each one is matched to its slate. No export link? Ask your browser for the desktop site: in Safari, the button beside the address; in Chrome, the ⋮ or … menu.</p>
    <div class="row"><label class="btn primary file">Add contest files<input id="contests" type="file" multiple accept=".csv,.zip,text/csv,application/zip"></label>
      <a class="btn" href="https://www.draftkings.com/account/sitelogin/True?returnurl=%2Fmycontests" target="_blank" rel="noopener noreferrer">My contests on the website</a></div>
    ${Object.values(load('ll.past', {})).some(x => x.real || x.actual) ? `<p class="small muted">Share what's here: projections, points and ownership for each player, plus your lineups' totals. Entrants' names aren't included.</p>
      <div class="row"><button class="btn" data-act="report-copy">Copy results summary</button><button class="btn" data-act="report-share">Send as file</button></div>` : ''}
    ${state.contestNotes.map(n => `<p class="note bad">${esc(n)}</p>`).join('')}
    ${state.unsorted.map((u, i) => `<div class="note"><b>Which slate is this from?</b><p>${esc(u.name)}: ${u.contest.entries.toLocaleString('en-US')} entries. Most picked: ${esc(topNames(u).join(', '))}.</p>
      <div class="row"><label class="field">Slate<select id="sort${i}">${u.options.map(id => `<option value="${esc(id)}">${esc(slateName(id))}</option>`).join('')}</select></label></div>
      <div class="row" style="margin-top:10px"><button class="btn primary" data-sortadd="${i}">Add</button><button class="btn" data-sortskip="${i}">Skip</button></div></div>`).join('')}`;
}

const report = () => ownershipReport(Object.values(load('ll.past', {})), VERSION);

async function copyReport() {
  try { await navigator.clipboard.writeText(report()); toast('Summary copied. Paste it wherever you like.'); } catch { toast('Your browser blocked copying. Use Send as file.'); }
}

async function shareReport() {
  const name = 'lineup-lab-ownership.txt', file = new File([report()], name, { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  saveFile(file, name);
}

/** The file's three most picked players, spelled as the slate spells them. */
function topNames({ contest, options }) {
  const names = new Map((load('ll.past', {})[options[0]]?.players || []).map(p => [normName(p.name), p.name]));
  return Object.entries(contest.real).sort((a, b) => b[1].own - a[1].own).slice(0, 3).map(([n]) => names.get(n) || n);
}

const compareEdit = () => { if (state.seen) Object.assign(state, { base: state.seen, baseKind: 'edit' }); };

function setPick(id, change) {
  const next = { ...state.picks[id], ...change };
  if (next.sits === 'out') { delete next.role; delete next.min; if (next.mode === 'lock') delete next.mode; }
  for (const k in next) if (next[k] == null) delete next[k];
  if (Object.keys(next).length) state.picks[id] = next; else delete state.picks[id];
  const slateId = state.slate.id, times = { ...load('ll.pickTimes', {}), [slateId]: Date.now() };
  const all = keepLatest(load('ll.picks', {}), slateId, Object.keys(state.picks).length ? state.picks : null, 30, (_, k) => times[k]);
  save('ll.picks', all);
  save('ll.pickTimes', Object.fromEntries(Object.keys(all).map(k => [k, times[k] || 0])));
  compareEdit();
  rebuild();
}

// ---------- late swap ----------

function saveEntered(lineup) {
  const { slate: s } = state, all = load('ll.entered', {});
  delete all[s.id];
  if (lineup) {
    const { id, sport, gameType, showdown, type, label, start, games } = s;
    all[id] = { info: { id, sport, gameType, showdown, type, label, start, games }, last: s.players.reduce((m, p) => (p.start > m ? p.start : m), ''), lineup, seen: state.seen && state.lineups[0] === lineup ? state.seen : { ...state.seen, lineup } };
  }
  save('ll.entered', Object.fromEntries(Object.entries(all).filter(([, x]) => Date.parse(x.last) > Date.now() - 864e5)));
  state.entered = lineup ? all[s.id] : null;
  const past = load('ll.past', {});
  if (past[s.id]) { past[s.id].entered = lineup ? lineup.map(x => [x.id, x.slot]) : null; save('ll.past', past); }
}

const settingsNow = s => [prefs.contest, canStack(s) ? prefs.stack : '', hasCeiling(s.sport) && prefs.ceiling, prefs.questionable].join('|');

/** Saved after every build, so the next visit can say what moved, even if the app was closed in between. */
function remember(s) {
  state.seen = snapshot(s, state.lineups[0], settingsNow(s), state.picks);
  save('ll.seen', keepLatest(load('ll.seen', {}), s.id, state.seen, 20));
}

const when = t => `${new Date(t).toDateString() === new Date().toDateString() ? '' : `${new Date(t).toLocaleDateString([], { weekday: 'short' })} `}${fmtTime(t)}`;

/** What changed from the lineup the user entered, or else from the last time they checked, and why. */
function changeNote(s) {
  const from = state.entered ? state.entered.seen || { lineup: state.entered.lineup, players: {} } : state.base;
  if (!from || !state.seen || state.solving || state.index) return '';
  const live = new Map(s.players.map(p => [String(p.id), p]));
  const c = compare(from, state.seen, live), edited = !state.entered && state.baseKind === 'edit';
  const captain = l => (s.showdown ? live.get(String(l.find(x => s.slots[x.slot].name === 'CPT')?.id)) : null), was = captain(from.lineup), now = captain(state.lineups[0]);
  if (!c.out.length && was && now && was !== now) return `<p class="note"><b>Same players, different captain</b><br>${esc(was.name)} → ${esc(now.name)}</p>`;
  if (!c.out.length) {
    return state.entered ? '<p class="note good">Keep the lineup you entered. No swap found that raises your projected score by half a point or more.</p>'
      : edited ? '' : `<p class="small muted">No lineup change since ${when(from.at)}.</p>`;
  }
  const total = l => l.reduce((n, x) => n + (live.get(String(x.id))?.proj || 0) * s.slots[x.slot].mult, 0);
  const then = total(from.lineup), next = total(state.lineups[0]);
  const row = r => `<li><b>${esc(r.name)}</b> ${r.from === null || Math.abs(r.from - r.to) < 0.05 ? r.to.toFixed(1) : `${r.from.toFixed(1)} → ${r.to.toFixed(1)}`}${
    r.why.length ? `: ${esc(r.why.join('; '))}` : from.at ? ' (projection about the same)' : ''}</li>`;
  const settled = from.at && [...c.out, ...c.in].some(r => !r.why.length);
  return `<div class="note"><b>${state.entered ? 'Changes from the lineup you entered' : edited ? 'What your change did' : `Lineup changed since ${when(from.at)}`}</b>
    ${c.main ? `<p>Main reason: ${esc(c.main.name)}, ${esc(c.main.why[0])}.</p>` : ''}
    <div style="margin-top:6px">Out</div><ul>${c.out.map(row).join('')}</ul><div>In</div><ul>${c.in.map(row).join('')}</ul>
    ${from.at && c.settings ? '<p>Your contest, stack, ceiling or questionable setting is different from last time.</p>' : ''}
    ${from.at && c.close && !c.settings ? '<p>Nobody here moved much. It was a close call that small changes tipped.</p>' : ''}
    ${c.main && settled ? '<p>The others were swapped to fit the salary cap and positions.</p>' : ''}
    <p>Old lineup would now project ${then.toFixed(1)}. This one projects ${next.toFixed(1)}.${next < then - 0.05 && settingsNow(s) !== 'cash||false|' + prefs.questionable ? ' It gives up some points because of your contest, stack, ceiling or player choices.' : ''}</p></div>`;
}

// ---------- views ----------

function render() {
  const s = state.slate;
  // Keep focus and typing position through re-renders.
  const active = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  $('top').innerHTML = s
    ? `<button class="btn icon" data-act="back" aria-label="Back to slates">‹</button>
       <div class="grow"><h1>${esc(s.sport)} ${esc(s.label)}</h1><div class="small muted">${s.type} · ${new Date(s.start).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}, ${fmtTime(s.start)}</div></div>
       ${s.players && !state.progress ? '<button class="btn" data-act="refresh">Refresh</button>' : ''}`
    : state.view === 'past' ? `<button class="btn icon" data-act="record" aria-label="Back to track record">‹</button><h1>${esc(((p => (p ? `${p.sport} ${p.label}` : 'Past slate'))(load('ll.past', {})[state.pastId])))}</h1>`
    : state.view === 'record' ? '<button class="btn icon" data-act="slates" aria-label="Back to slates">‹</button><h1>Track record</h1>'
      : '<h1 class="grow">Lineup Lab</h1><button class="btn" data-act="record">Track record</button>';
  $('view').innerHTML = s ? slateView(s) : state.view === 'past' ? pastView() : state.view === 'record' ? recordView() : listView();
  if (active && $(active)) { $(active).focus({ preventScroll: true }); if (caret != null && $(active).setSelectionRange) try { $(active).setSelectionRange(caret, caret); } catch { /* number input */ } }
}

const filePicker = primary => `<label class="btn ${primary ? 'primary' : ''} file">Open a salary file<input id="file" type="file" accept=".csv,text/csv"></label>`;

function listView() {
  if (state.error) {
    return `<p class="note bad">${esc(state.error)}</p>
      <p>DraftKings may be blocking this browser. You can still build a lineup from its salary file:</p>
      <ol><li>On draftkings.com, open the contest or slate you want and go to the screen where you pick players.</li>
      <li>Choose <b>Export to CSV</b>.</li><li>Open that file here. Injuries, game logs and betting lines still load live.</li></ol>
      <div class="row">${filePicker(true)}<button class="btn" data-act="reload">Try again</button></div>`;
  }
  if (!state.slates) return '<p class="muted">Loading DraftKings slates…</p>';
  const sports = Object.keys(SPORTS).filter(k => state.slates.some(s => s.sport === k));
  if (!sports.length) return '<p>DraftKings has no upcoming salary-cap slates right now.</p><button class="btn" data-act="reload">Check again</button>';
  const days = new Map();
  for (const s of state.slates.filter(x => x.sport === prefs.sport)) {
    const d = fmtDay(s.start);
    days.set(d, [...(days.get(d) || []), s]);
  }
  const live = Object.values(load('ll.entered', {})).filter(x => Date.parse(x.last) > Date.now());
  return `${live.length ? `<h2 style="margin-top:0">Your entered lineups</h2><ul class="list">${live.map(x => `<li><button class="tap" data-entered="${x.info.id}"><span class="grow"><b>${esc(x.info.sport)} ${esc(x.info.label)}</b><br><span class="small muted">Check for late swaps</span></span><span class="num">${fmtTime(x.info.start)}</span></button></li>`).join('')}</ul><p></p>` : ''}<div class="chips" role="group" aria-label="Sport">${sports.map(k => `<button class="btn ${k === prefs.sport ? 'on' : ''}" aria-pressed="${k === prefs.sport}" data-sport="${k}">${SPORTS[k].name}</button>`).join('')}</div>
    ${[...days].map(([d, list]) => `<h2>${esc(d)}</h2><ul class="list">${list.map(s => `<li><button class="tap" data-slate="${s.id}">
      <span class="grow"><b>${esc(s.label)}</b><br><span class="small muted">${s.showdown ? 'Showdown' : `Classic · ${s.games.length} games${s.games.length <= 4 ? `: ${s.games.map(esc).join(', ')}` : ''}`}</span></span>
      <span class="num">${fmtTime(s.start)}</span></button></li>`).join('')}</ul>`).join('')}
    <h2>Slate not listed?</h2><p class="small muted">Export its salary file (CSV) from the DraftKings website and open it here.</p>${filePicker(false)}
    ${propsSetup()}
    <p class="small muted" style="margin-top:20px">Lineup Lab isn't affiliated with DraftKings. It never signs in, enters contests or spends money. Projections are estimates. Version ${VERSION}.</p>`;
}

function propsSetup() {
  const on = !!load('ll.oddsKey', '');
  return `<h2>Sportsbook props</h2>${on
    ? `<p class="small muted">On for NBA, NFL and college football slates.${state.credits != null ? ` ${state.credits.toLocaleString('en-US')} credits left.` : ''}</p><button class="btn" data-act="key-remove">Remove key</button>`
    : `<p class="small muted">Add your key from the-odds-api.com to make NBA, NFL and college football projections more accurate. A big slate uses about 60 to 80 credits each time prices update. The key stays on this device.</p>
      <div class="row"><label class="field">API key<input id="oddskey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label><button class="btn primary" data-act="key-save">Save key</button></div>`}`;
}

async function saveKey() {
  const key = $('oddskey').value.trim();
  if (!key) return toast('Paste your key first');
  try {
    state.credits = await checkKey(key);
    save('ll.oddsKey', key);
    render();
    toast('Key saved. Open a slate to use it.');
  } catch (e) { toast(e.message); }
}

function slateView(s) {
  if (state.error) return `<p class="note bad">${esc(state.error)}</p><button class="btn primary" data-act="refresh">Try again</button>`;
  const bar = state.progress ? `<p class="muted">${esc(state.progress.label)}…</p><div class="bar"><i style="width:${Math.round(state.progress.done * 100)}%"></i></div>` : '';
  if (!s.players) return bar;
  const hurt = s.players.filter(p => p.status).length;
  return `${bar}<div class="small muted">Updated ${fmtTime(state.loadedAt)}</div>
    ${state.injuriesFailed ? `<p class="note bad">${esc(state.injuriesFailed)}</p>` : ''}
    ${state.problems.length ? `<p class="note">Built without: ${esc(state.problems.join('; '))}.</p>` : ''}
    ${s.propsNote ? `<p class="note">${esc(s.propsNote)}</p>` : ''}
    ${startersNote(s)}
    <div class="tabs" role="tablist">${[['lineup', 'Lineup'], ['injuries', `Injuries (${hurt})`], ['players', 'Players']].map(([k, l]) => `<button role="tab" aria-selected="${state.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>
    ${state.tab === 'lineup' ? lineupTab(s) : state.tab === 'injuries' ? injuriesTab(s) : playersTab(s)}`;
}

function startersNote(s) {
  const waiting = s.players.filter(p => Date.parse(p.start) > Date.now());
  const teams = [...new Set(waiting.map(p => p.team))].filter(t => s.starters?.tonight?.[t]);
  if (!teams.length) return '';
  const n = teams.filter(t => s.starters.tonight[t].starters).length;
  return `<div class="small muted">Starting lineups: ${n ? `in for ${n} of ${teams.length} teams` : 'not posted yet'}</div>`;
}

const TAGS = { OUT: 'OUT', D: 'DOUBTFUL', Q: 'Q' };
function tags(p) {
  const pick = state.picks[p.id] || {};
  return (p.status ? `<span class="tag ${p.status === 'Q' ? '' : 'out'}">${TAGS[p.status]}</span>` : '')
    + (p.limited ? '<span class="tag">LIMITED</span>' : '')
    + (p.starting && p.usualStart !== null && p.usualStart < 0.5 ? '<span class="tag lock">STARTING</span>' : p.starting === false && p.usualStart > 0.5 ? '<span class="tag">BENCH</span>' : '')
    + (pick.sits ? `<span class="tag lock">YOU: ${pick.sits === 'out' ? 'OUT' : 'PLAYING'}</span>` : '')
    + (pick.mode === 'lock' ? '<span class="tag lock">LOCKED</span>' : pick.mode === 'out' ? '<span class="tag">EXCLUDED</span>' : '')
    + (pick.proj != null || pick.min != null ? '<span class="tag lock">EDITED</span>' : '');
}
const perThousand = (points, salary) => (points / salary * 1000).toFixed(1);
const owned = own => (own < 0.01 ? '<1%' : `${Math.round(own * 100)}%`);
const matchup = p => `${esc(p.team)} ${p.home ? 'vs' : '@'} ${esc(p.opp)} · ${fmtTime(p.start)}`;

function playerRow(p, { slot, salary = p.salary, points = p.proj, key = `p${p.id}` } = {}) {
  const open = state.open === key;
  return `<li><button class="tap" data-open="${key}" aria-expanded="${open}">
    ${slot ? `<span class="slot">${esc(slot)}</span>` : ''}
    <span class="grow"><b>${esc(p.name)}</b>${tags(p)}<br><span class="small muted">${slot ? '' : `${esc(p.pos)} · `}${matchup(p)}${p.proj > 0 ? `<br>${[salary > 0 ? `${perThousand(points, salary)} pts per $1K` : '', p.own != null ? `~${owned(p.own)} owned` : ''].filter(Boolean).join(' · ')}` : ''}</span></span>
    <span class="cells num"><span>${money(salary)}</span><b>${points.toFixed(1)}</b></span></button>${open ? detail(p) : ''}</li>`;
}

function detail(p) {
  const pick = state.picks[p.id] || {};
  const steps = p.why.map((w, i) => `<tr><td>${esc(w.label)}</td><td class="num">${i && w.value >= 0 ? '+' : ''}${w.value.toFixed(1)}</td></tr>`).join('');
  return `<div class="detail">
    ${p.injury ? injuryNote(p) : ''}
    <table>${steps}${p.out ? '<tr><td>Not expected to play</td><td class="num">0</td></tr>' : ''}<tr><td>Projection</td><td class="num">${p.model.toFixed(1)}</td></tr></table>
    <p class="small muted">DraftKings average ${p.fppg}${p.last5 != null ? ` · last 5 games ${p.last5.toFixed(1)}` : ''}${p.oppRank ? ` · opponent ranks ${p.oppRank} vs position` : ''}${hasCeiling(state.slate.sport) && p.proj > 0 && !['DST', 'K'].includes(p.pos) ? ` · ceiling ${playerCeiling(state.slate.sport, p).toFixed(0)} (1 game in 10)` : ''}</p>
    ${p.minutes != null && !p.out ? `<p class="small"><b>Expected minutes ${Math.round(p.minutes)}</b> <span class="muted">· usually ${Math.round(p.usualMinutes)}${p.usualStart !== null ? ` · started ${Math.round(p.usualStart * 100)}% lately` : ''}</span></p>` : ''}
    ${p.started ? '<p class="small muted">Game started.</p></div>' : `${p.games?.length ? `<p class="small muted" style="margin-bottom:4px">Late news? Mark it and teammates adjust.</p><div class="row">
      ${toggle(p, 'sits', 'out', 'Out')}${p.status || pick.sits === 'in' ? toggle(p, 'sits', 'in', 'Playing') : ''}${s0().sport === 'NBA' && pick.sits !== 'out' && p.usualStart !== null ? `${toggle(p, 'role', 'start', 'Starting')}${toggle(p, 'role', 'bench', 'Bench')}<label class="small muted">Minutes <input id="min${p.id}" type="number" inputmode="numeric" min="0" max="48" step="1" data-min="${p.id}" value="${pick.min ?? ''}" placeholder="${p.minutes != null ? Math.round(p.minutes) : ''}"></label>` : ''}</div>` : ''}
    <div class="row">
      <button class="btn ${pick.mode === 'lock' ? 'on' : ''}" aria-pressed="${pick.mode === 'lock'}" data-lock="${p.id}">${pick.mode === 'lock' ? 'Locked' : 'Lock'}</button>
      <button class="btn ${pick.mode === 'out' ? 'on' : ''}" aria-pressed="${pick.mode === 'out'}" data-exclude="${p.id}">${pick.mode === 'out' ? 'Excluded' : 'Exclude'}</button>
      <label class="small muted">My projection <input id="proj${p.id}" type="number" inputmode="decimal" min="0" max="300" step="0.1" data-proj="${p.id}" value="${pick.proj ?? ''}" placeholder="${p.model.toFixed(1)}"></label>
    </div></div>`}`;
}

const s0 = () => state.slate;
const toggle = (p, kind, value, label) => {
  const on = state.picks[p.id]?.[kind] === value;
  return `<button class="btn ${on ? 'on' : ''}" aria-pressed="${on}" data-mark="${kind}:${value}" data-id="${p.id}">${label}</button>`;
};

function injuryNote(p) {
  const i = p.injury;
  return `<p>${i.part ? `<b>${esc(i.part)}.</b> ` : ''}${esc(i.note)}</p>
    <p class="small muted">${i.updated ? `ESPN, ${new Date(i.updated).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}${i.returns ? ` · expected back ${new Date(`${i.returns.slice(0, 10)}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' })}` : ''}${p.statusConflict ? `<br>${esc(p.statusConflict)}` : ''}</p>`;
}

/** Who is stacked with the quarterback, whether asked for or not. */
function stackNote(s, players) {
  const qb = canStack(s) && players.find(p => p.pos === 'QB');
  if (!qb) return '';
  const mates = players.filter(p => p !== qb && p.team === qb.team && p.pos !== 'DST'), back = players.filter(p => p.team === qb.opp && p.pos !== 'DST');
  if (!mates.length && !back.length) return '';
  return `<p class="small muted">Stack: ${[qb, ...mates].map(p => esc(p.name)).join(' + ')}${back.length ? ` · bring-back: ${back.map(p => esc(p.name)).join(', ')}` : ''}</p>`;
}

function lineupTab(s) {
  const controls = `<div class="row" style="margin-top:14px"><label class="field">Contest<select id="c" data-pref="contest">
      ${[['cash', '50/50 or head-to-head: highest projection'], ['gpp', 'Big tournament: fewer popular players']].map(([v, l]) => `<option value="${v}" ${prefs.contest === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    ${canStack(s) ? `<div class="row" style="margin-top:10px"><label class="field">Stack<select id="stack" data-pref="stack"><option value="">None</option>${Object.entries(STACKS).map(([k, [l]]) => `<option value="${k}" ${prefs.stack === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>` : ''}
    ${hasCeiling(s.sport) ? `<label class="switch"><input id="ceil" type="checkbox" role="switch" ${prefs.ceiling ? 'checked' : ''}><span><b>Go for the ceiling</b><br><span class="small muted">Aims for a top 1% score instead of the best average${prefs.contest === 'gpp' && prefs.ceiling ? '. Big tournament also avoids popular players, which can lower the ceiling number slightly' : ''}</span></span></label>` : ''}
    <div class="row" style="margin-top:10px">
    <label class="field">Questionable players<select id="q" data-pref="questionable">
      ${[['discount', 'Lower by 15%'], ['play', 'Assume they play'], ['out', 'Leave them out']].map(([v, l]) => `<option value="${v}" ${prefs.questionable === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field">Lineups<select id="n" data-pref="count">${[1, 3, 5, 10, 20].map(n => `<option value="${n}" ${prefs.count === n ? 'selected' : ''}>${n === 1 ? '1 (best)' : n}</option>`).join('')}</select></label></div>`;
  if (state.solveError) return `<p class="note bad">${esc(state.solveError)}</p>${controls}`;
  if (!state.lineups.length) return `<p class="muted">Finding the best lineup…</p>${controls}`;
  const byId = new Map(s.players.map(p => [p.id, p]));
  const rows = state.lineups[state.index].map((x, i) => ({ p: byId.get(x.id), x, key: `l${i}-${x.id}`, slot: s.slots[x.slot] }));
  const spent = rows.reduce((n, r) => n + r.x.salary, 0);
  const total = rows.reduce((n, r) => n + r.p.proj * r.slot.mult, 0);
  const crowd = rows.every(r => r.p.own != null) ? rows.reduce((n, r) => n + r.p.own, 0) : null;
  const risky = rows.filter(r => r.p.status === 'Q').map(r => r.p.name);
  const many = state.lineups.length > 1;
  const same = state.entered && state.entered.lineup.every(x => state.lineups[state.index].some(y => y.id === x.id && y.slot === x.slot));
  return `${changeNote(s)}${prefs.count > 1 ? `<div class="pager"><button class="btn icon" data-step="-1" aria-label="Previous lineup" ${state.index ? '' : 'disabled'}>‹</button>
      <span><b>Lineup ${state.index + 1}</b> of ${state.lineups.length}${state.solving ? '…' : ''}${state.index ? '' : ' (best)'}</span>
      <button class="btn icon" data-step="1" aria-label="Next lineup" ${state.index < state.lineups.length - 1 ? '' : 'disabled'}>›</button></div>` : ''}
    <ul class="list">${rows.map(r => playerRow(r.p, { slot: r.slot.name, salary: r.x.salary, points: r.p.proj * r.slot.mult, key: r.key })).join('')}
      <li class="totals"><span><b class="num">${total.toFixed(1)}</b> projected</span><span class="num">${money(s.cap - spent)} left of ${money(s.cap)}</span></li></ul>
    ${hasCeiling(s.sport) ? `<p class="small muted">Ceiling about ${lineupCeiling(s.sport, rows.map(r => ({ p: r.p, mult: r.slot.mult }))).toFixed(0)}: this lineup should beat that about 1 time in 100.</p>` : ''}
    ${stackNote(s, rows.map(r => r.p))}
    ${crowd !== null ? `<p class="small muted">Total ownership about ${Math.round(crowd * 100)}% (${Math.round(crowd * 100 / rows.length)}% per player). Ownership is an estimate, and can be 10 points or more off for popular players.</p>` : ''}
    ${risky.length ? `<p class="note">Questionable: ${esc(risky.join(', '))}. Refresh before lock to check.</p>` : ''}
    <div class="row" style="margin-top:12px"><button class="btn primary" data-act="copy">Copy lineup</button>
      ${s.file || same ? '' : `<button class="btn" data-act="entered" ${state.solving ? 'disabled' : ''}>I entered this</button>`}${state.entered ? '<button class="btn" data-act="unenter">Forget entered lineup</button>' : ''}
      <button class="btn" data-act="csv" ${state.solving ? 'disabled' : ''}>Download ${many ? `all ${state.lineups.length}` : 'CSV'}</button></div>
    ${controls}
    <p class="small muted">Tap a player to see why they were picked, lock or exclude them, or enter your own projection.${prefs.count > 1 ? ' Lineup 1 is the best fit for your contest type. The others vary the projections a little so you get different players.' : ''}</p>`;
}

function injuriesTab(s) {
  const hurt = s.players.filter(p => p.status).sort((a, b) => b.fppg - a.fppg);
  if (!hurt.length) return '<p class="muted">Nobody on this slate has an injury tag.</p>';
  const key = p => p.fppg >= (s.sport === 'NBA' || s.sport === 'CBB' ? 15 : s.sport === 'NHL' || s.sport === 'SOC' ? 8 : 6);
  const groups = [['Biggest names', hurt.filter(key)], ['Everyone else', hurt.filter(p => !key(p))]];
  return groups.filter(g => g[1].length).map(([title, list]) => `<h2>${title}</h2><ul class="list">${list.map(p => {
    const open = state.open === `i${p.id}`;
    return `<li><button class="tap" data-open="i${p.id}" aria-expanded="${open}"><span class="grow"><b>${esc(p.name)}</b>${tags(p)}<br><span class="small muted">${esc(p.pos)} · ${matchup(p)}${p.injury?.part ? ` · ${esc(p.injury.part)}` : ''}</span></span><span class="num muted small">${p.fppg} avg</span></button>${open ? detail(p) : ''}</li>`;
  }).join('')}</ul>`).join('');
}

const SORTS = {
  proj: ['Projection', p => p.proj],
  value: ['Points per $1K', p => (p.salary ? p.proj / p.salary : 0)],
  own: ['Ownership', p => (p.proj > 0 ? p.own ?? 0 : 0)],
};

function playersTab(s) {
  const positions = [...new Set(s.players.flatMap(p => p.pos.split('/')))];
  const q = normName(state.search);
  const list = s.players.filter(p => (!q || normName(p.name).includes(q) || p.team.toLowerCase() === q) && (!state.pos || p.pos.split('/').includes(state.pos)))
    .sort((a, b) => SORTS[state.sort][1](b) - SORTS[state.sort][1](a) || b.proj - a.proj || b.fppg - a.fppg);
  return `<div class="row"><label class="field" style="flex:2">Search<input id="search" type="search" value="${esc(state.search)}" placeholder="Name or team" autocomplete="off"></label>
    <label class="field">Position<select id="pos"><option value="">All</option>${positions.map(x => `<option ${x === state.pos ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
    <label class="field">Sort by<select id="sort">${Object.entries(SORTS).map(([k, [l]]) => `<option value="${k}" ${k === state.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    ${Object.keys(state.picks).length ? '<p><button class="btn" data-act="clear">Clear my locks, exclusions and edits</button></p>' : '<p></p>'}
    ${list.length ? `<ul class="list">${list.slice(0, 100).map(p => playerRow(p)).join('')}</ul>` : '<p class="muted">No players match.</p>'}
    ${list.length > 100 ? `<p class="small muted">Showing the top 100 of ${list.length}. Search to find others.</p>` : ''}`;
}

// ---------- export ----------

const byId = () => new Map(state.slate.players.map(p => [p.id, p]));

async function copyLineup() {
  const { slate: s } = state, players = byId();
  const lines = state.lineups[state.index].map(x => `${s.slots[x.slot].name} ${players.get(x.id).name} (${players.get(x.id).team}) ${money(x.salary)}`);
  try { await navigator.clipboard.writeText(`${s.sport} ${s.label} ${s.type}\n${lines.join('\n')}`); toast('Copied'); } catch { toast('Your browser blocked copying'); }
}

function downloadRecord() {
  const rows = [['sport', 'slate', 'start', 'player', 'projected', 'dk_average', 'actual', 'estimated_ownership', 'real_ownership']];
  const past = load('ll.past', {});
  for (const r of load('ll.record', []).filter(x => x.graded)) for (const p of r.players) rows.push([r.sport, `"${r.label.replace(/"/g, '""')}"`, p.night, `"${p.name.replace(/"/g, '""')}"`, p.proj, p.avg, p.actual, p.own ?? '', (past[r.id] && realFor(past[r.id], p)?.own) ?? '']);
  saveCsv(rows, 'lineup-lab-track-record.csv');
}

const saveCsv = (rows, name) => saveFile(new Blob([rows.map(r => r.join(',')).join('\r\n')], { type: 'text/csv' }), name);

function saveFile(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/** One row per lineup, one column per roster spot, using DraftKings' player IDs. */
function downloadCsv() {
  const { slate: s } = state, players = byId();
  const rows = [s.order.map(g => s.slots[g].name), ...state.lineups.map(l => l.map(x => {
    const p = players.get(x.id);
    return `"${p.name.replace(/"/g, '""')} (${p.options.find(o => o.slot === x.slot).draftableId})"`;
  }))];
  saveCsv(rows, `${s.sport}-${s.label}-lineups.csv`.replace(/[^\w.-]+/g, '-'));
}

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 5000);
}

// ---------- events ----------

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.sport) { prefs.sport = d.sport; save('ll.prefs', prefs); render(); }
  else if (d.slate) openSlate(state.slates.find(s => s.id === +d.slate));
  else if (d.past) { Object.assign(state, { view: 'past', pastId: d.past, pastIndex: 0 }); scrollTo(0, 0); render(); }
  else if (d.sortadd || d.sortskip) {
    const i = +(d.sortadd || d.sortskip), id = d.sortadd && $(`sort${i}`).value, { contest } = state.unsorted[i];
    state.unsorted = state.unsorted.filter((_, k) => k !== i);
    if (id) try { putContest(id, contest); toast(`Real ownership added to ${slateName(id)}`); } catch (e2) { toast(e2.message); }
    render();
  }
  else if (d.pstep) { state.pastIndex += +d.pstep; render(); }
  else if (d.entered) openSlate(load('ll.entered', {})[d.entered].info);
  else if (d.mark) {
    const [kind, value] = d.mark.split(':');
    setPick(d.id, { [kind]: state.picks[d.id]?.[kind] === value ? null : value });
  }
  else if (d.tab) { state.tab = d.tab; state.open = null; render(); }
  else if (d.open) { state.open = state.open === d.open ? null : d.open; render(); }
  else if (d.lock || d.exclude) {
    const id = d.lock || d.exclude, mode = d.lock ? 'lock' : 'out';
    setPick(id, { mode: state.picks[id]?.mode === mode ? null : mode });
  } else if (d.step) { state.index += +d.step; state.open = null; render(); }
  else if (d.act === 'back' || d.act === 'reload') openList();
  else if (d.act === 'record' || d.act === 'slates') { state.view = d.act; scrollTo(0, 0); render(); if (d.act === 'record') gradeDue(); }
  else if (d.act === 'record-csv') downloadRecord();
  else if (d.act === 'report-copy') copyReport();
  else if (d.act === 'report-share') shareReport();
  else if (d.act === 'refresh') refresh({ byHand: true });
  else if (d.act === 'key-save') saveKey();
  else if (d.act === 'key-remove') { localStorage.removeItem('ll.oddsKey'); state.credits = null; render(); }
  else if (d.act === 'entered') { saveEntered(state.lineups[state.index]); render(); toast('Saved. Refresh before each tip-off and the app will suggest swaps.'); }
  else if (d.act === 'unenter') { saveEntered(null); rebuild(); }
  else if (d.act === 'copy') copyLineup();
  else if (d.act === 'csv') downloadCsv();
  else if (d.act === 'clear') { for (const id of Object.keys(state.picks)) delete state.picks[id]; setPick('none', {}); }
});

document.addEventListener('input', e => { if (e.target.id === 'search') { state.search = e.target.value; render(); } });

document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'ceil') { prefs.ceiling = t.checked; save('ll.prefs', prefs); compareEdit(); rebuild(); }
  else if (t.id === 'file') { if (t.files[0]) openFile(t.files[0]); }
  else if (t.id === 'standings' || t.id === 'contests') { const files = [...t.files]; t.value = ''; if (files.length) openContests(files, t.id === 'standings' ? state.pastId : null); }
  else if (t.id === 'pos') { state.pos = t.value; render(); }
  else if (t.id === 'sort') { state.sort = t.value; render(); }
  else if (t.dataset.pref) { prefs[t.dataset.pref] = t.dataset.pref === 'count' ? +t.value : t.value; save('ll.prefs', prefs); compareEdit(); rebuild(); }
  else if (t.dataset.min) { const v = parseInt(t.value, 10); setPick(t.dataset.min, { min: v >= 0 ? Math.min(v, 48) : null }); }
  else if (t.dataset.proj) { const v = parseFloat(t.value); setPick(t.dataset.proj, { proj: Number.isFinite(v) && v >= 0 ? Math.min(v, 300) : null }); }
});

// Coming back to the app after a while (phones keep it open for days): get today's slates and injuries.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || state.progress) return;
  gradeDue();
  const old = t => Date.now() - (t || 0) > 5 * 60e3;
  if (!state.slate) { if (state.error || (state.slates && old(state.listedAt))) openList(); }
  else if (state.slate.players && old(state.loadedAt)) {
    // Every game has started, so there is nothing left to build here.
    if (state.slate.players.every(p => Date.parse(p.start) <= Date.now())) openList(); else refresh();
  }
});

// In the last half hour before any tip-off, keep checking while the app is open.
setInterval(() => {
  const s = state.slate;
  if (document.hidden || !s?.players || state.progress || state.solving || state.error || Date.now() - state.loadedAt < 5 * 60e3) return;
  if (/INPUT|SELECT/.test(document.activeElement?.tagName)) return;
  const wait = Math.min(...s.players.map(p => Date.parse(p.start) - Date.now()).filter(t => t > 0));
  if (wait < 30 * 60e3) refresh({ auto: true });
}, 60e3);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
openList();
