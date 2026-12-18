// Team Stat Tracker: rosters, live stat tracking with minutes and +/-, film tagging,
// and jersey-number reading from video with Claude.

import { SPORTS, gameNow, periodElapsed, teamScore, boxScore, seasonTotals, fmtClock, fmtMin, fmtVideo, OPP_POINTS } from './stats.js';
import { Film } from './film.js';
import { Analyzer } from './analyze.js';

const KEY = 'stat-tracker-v1';
const $app = document.getElementById('app');

// ---------- state ----------
let S = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.teams) return { settings: { apiKey: '', model: 'claude-opus-5-5' }, ...s };
  } catch { /* fresh start */ }
  return { teams: [], games: [], settings: { apiKey: '', model: 'claude-opus-5-5' } };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch { toast('Could not save: this device is out of storage.'); }
}
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const team = id => S.teams.find(t => t.id === id);
const game = id => S.games.find(g => g.id === id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const byNum = (a, b) => (parseInt(a.num, 10) || 0) - (parseInt(b.num, 10) || 0) || String(a.num).localeCompare(String(b.num));

/** Players who belong in a game: active roster plus anyone who already has stats in it. */
function gamePlayers(g) {
  const t = team(g.teamId);
  if (!t) return [];
  const used = new Set([...g.events.map(e => e.pid), ...g.stints.map(s => s.pid)]);
  return t.players.filter(p => !p.archived || used.has(p.id)).sort(byNum);
}
function playerUsed(pid) {
  return S.games.some(g => g.events.some(e => e.pid === pid) || g.stints.some(s => s.pid === pid));
}

// ---------- UI state (not saved) ----------
const ui = {
  tab: 'track', sel: null, pendStat: null, followUp: null, subMode: false,
  seasonAvg: false, editPid: null, filmOpen: true,
};
let film = null;          // Film controller for the open game
let analyzer = null;      // auto-tagger for the open game, while it runs
let tickTimer = null;

// ---------- routing ----------
window.addEventListener('hashchange', route);
function go(h) { if (location.hash === h) route(); else location.hash = h; }
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const [view, id, sub] = parts;
  if (analyzer && !(view === 'game' && id === analyzer.game.id)) { analyzer.close(); analyzer = null; }
  if (view !== 'game' && film) { film.destroy(); film = null; }
  clearInterval(tickTimer); tickTimer = null;
  if (view === 'team' && team(id)) return sub === 'new-game' ? renderNewGame(team(id)) : renderTeam(team(id));
  if (view === 'game' && game(id)) return renderGame(game(id));
  if (view === 'settings') return renderSettings();
  renderHome();
}

// ---------- toast ----------
let toastTimer;
function toast(msg, action) {
  const el = document.getElementById('toast');
  el.innerHTML = esc(msg) + (action ? ` <button class="toast-btn" id="toast-act">${esc(action.label)}</button>` : '');
  el.classList.add('show');
  if (action) document.getElementById('toast-act').onclick = () => { action.fn(); el.classList.remove('show'); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 5000 : 2500);
}

// ---------- home ----------
function renderHome() {
  const recent = [...S.games].sort((a, b) => b.created - a.created).slice(0, 8);
  $app.innerHTML = `
    <header class="top">
      <h1>📋 Stat Tracker</h1>
      <button class="icon" data-act="settings" aria-label="Settings">⚙️</button>
    </header>
    <section class="card">
      <div class="row between"><h2>Teams</h2><button class="btn small" data-act="new-team">+ New team</button></div>
      ${S.teams.length ? S.teams.map(t => `
        <button class="list-item" data-act="open-team" data-id="${t.id}">
          <span><b>${esc(t.name)}</b><br><small>${SPORTS[t.sport].name} · ${t.players.filter(p => !p.archived).length} players</small></span>
          <span class="chev">›</span>
        </button>`).join('') : `<p class="muted">Make a team, add your players and their jersey numbers, then start a game.</p>`}
    </section>
    ${recent.length ? `<section class="card"><h2>Recent games</h2>
      ${recent.map(g => gameRow(g, true)).join('')}</section>` : ''}
    <section class="card help">
      <h2>How it works</h2>
      <ol>
        <li><b>Roster:</b> add players with their jersey numbers.</li>
        <li><b>Live:</b> run the game clock, tap a number then a stat (or stat then number). Subs track minutes and +/- automatically.</li>
        <li><b>Film:</b> record in the app or open a video afterwards. Stats you tag are linked to that moment in the video, and the clock can follow the video so minutes come from the film.</li>
        <li><b>Jersey numbers:</b> add an Anthropic API key in ⚙️ Settings and the app reads the numbers on screen, so you tap a player in the video instead of finding them on the list.</li>
      </ol>
    </section>`;
}

function gameRow(g, showTeam) {
  const t = team(g.teamId);
  const { us, them } = teamScore(g);
  const res = g.final ? (us > them ? 'W' : us < them ? 'L' : 'T') : 'Live';
  return `<button class="list-item" data-act="open-game" data-id="${g.id}">
    <span><b>${showTeam && t ? esc(t.name) + ' ' : ''}vs ${esc(g.opponent)}</b><br>
    <small>${esc(g.date)} · <span class="res res-${res}">${res}</span> ${us}-${them}${g.video ? ' · 🎥' : ''}</small></span>
    <span class="chev">›</span></button>`;
}

// ---------- team ----------
function renderTeam(t) {
  const players = t.players.filter(p => !p.archived).sort(byNum);
  const games = S.games.filter(g => g.teamId === t.id).sort((a, b) => b.created - a.created);
  const edit = ui.editPid && t.players.find(p => p.id === ui.editPid);
  $app.innerHTML = `
    <header class="top">
      <button class="icon" data-act="home" aria-label="Back">‹</button>
      <h1>${esc(t.name)}</h1>
      <button class="icon" data-act="edit-team" aria-label="Edit team">✏️</button>
    </header>
    <button class="btn gold big" data-act="new-game" ${players.length ? '' : 'disabled'}>▶ Start a game</button>
    <section class="card">
      <h2>Roster (${players.length})</h2>
      <form id="player-form" class="player-form">
        <input name="num" placeholder="#" inputmode="numeric" maxlength="3" required value="${esc(edit?.num)}" aria-label="Jersey number">
        <input name="name" placeholder="Player name" required value="${esc(edit?.name)}" aria-label="Name">
        <input name="pos" placeholder="Pos" maxlength="4" value="${esc(edit?.pos)}" aria-label="Position">
        <button class="btn small gold">${edit ? 'Save' : 'Add'}</button>
        ${edit ? '<button type="button" class="btn small ghost" data-act="cancel-edit">Cancel</button>' : ''}
      </form>
      <div class="roster">
        ${players.map(p => `<div class="roster-row">
          <span class="jersey">${esc(p.num)}</span>
          <span class="grow">${esc(p.name)} <small class="muted">${esc(p.pos)}</small></span>
          <button class="icon" data-act="edit-player" data-id="${p.id}" aria-label="Edit">✏️</button>
          <button class="icon" data-act="del-player" data-id="${p.id}" aria-label="Remove">🗑</button>
        </div>`).join('') || '<p class="muted">No players yet. Add them above.</p>'}
      </div>
    </section>
    ${games.length ? `<section class="card">
      <div class="row between"><h2>Season stats</h2>
        <div class="seg"><button class="${ui.seasonAvg ? '' : 'on'}" data-act="season-tot">Totals</button><button class="${ui.seasonAvg ? 'on' : ''}" data-act="season-avg">Per game</button></div>
      </div>
      ${seasonTable(t, games)}
      <button class="btn small ghost" data-act="season-csv">⬇ Export season CSV</button>
    </section>
    <section class="card"><h2>Games (${games.length})</h2>
      ${games.map(g => gameRow(g, false)).join('')}
    </section>` : ''}`;

  document.getElementById('player-form').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const num = String(f.get('num')).trim(), name = String(f.get('name')).trim(), pos = String(f.get('pos')).trim();
    const dup = t.players.find(p => !p.archived && p.num === num && p.id !== ui.editPid);
    if (dup) return toast(`#${num} is already ${dup.name}.`);
    if (edit) Object.assign(edit, { num, name, pos });
    else t.players.push({ id: uid(), num, name, pos });
    ui.editPid = null;
    save(); renderTeam(t);
    if (!edit) document.querySelector('#player-form [name=num]').focus();
  };
}

function seasonTable(t, games) {
  const players = t.players.filter(p => !p.archived || playerUsed(p.id)).sort(byNum);
  const sp = SPORTS[t.sport];
  const tot = seasonTotals(games, players, t.sport);
  const avg = ui.seasonAvg;
  const rows = players.map(p => {
    const r = tot.get(p.id);
    const gp = r.gp || 0;
    const c = avg && gp ? Object.fromEntries(Object.entries(r.c).map(([k, v]) => [k, v / gp])) : r.c;
    const cells = sp.columns.map(([, fn]) => fmtCell(fn(c), avg));
    const min = avg && gp ? fmtMin(r.ms / gp) : fmtMin(r.ms);
    const pm = avg && gp ? (r.pm / gp).toFixed(1) : r.pm;
    return `<tr><td class="l">${esc(p.num)}</td><td class="l name">${esc(p.name)}</td><td>${gp}</td><td>${min}</td>${cells.map(v => `<td>${v}</td>`).join('')}<td>${pm > 0 ? '+' + pm : pm}</td></tr>`;
  }).join('');
  return `<div class="table-wrap"><table class="box">
    <thead><tr><th class="l">#</th><th class="l">Player</th><th>GP</th><th>MIN</th>${sp.columns.map(([h]) => `<th>${h}</th>`).join('')}<th>+/-</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}
function fmtCell(v, avg) {
  if (!avg) return v;
  if (typeof v === 'number') return v.toFixed(1);
  return String(v).replace(/\d+\.\d+/g, n => (+n).toFixed(1));
}

// ---------- new game ----------
function renderNewGame(t) {
  const sp = SPORTS[t.sport];
  const players = t.players.filter(p => !p.archived).sort(byNum);
  const today = new Date().toISOString().slice(0, 10);
  $app.innerHTML = `
    <header class="top"><button class="icon" data-act="open-team" data-id="${t.id}" aria-label="Back">‹</button><h1>New game</h1><span></span></header>
    <form id="game-form" class="card form">
      <label>Opponent <input name="opp" required placeholder="Opponent name"></label>
      <label>Date <input name="date" type="date" value="${today}"></label>
      <div class="row">
        <label class="grow">Periods <input name="periods" type="number" min="1" max="8" value="${sp.periods}"></label>
        <label class="grow">Minutes each <input name="min" type="number" min="1" max="60" step="0.5" value="${sp.periodMin}"></label>
      </div>
      <h2>Starters <small class="muted" id="starter-count">(pick ${sp.onCourt})</small></h2>
      <div class="starter-grid">
        ${players.map((p, i) => `<label class="starter"><input type="checkbox" name="st" value="${p.id}" ${i < sp.onCourt ? 'checked' : ''}>
          <span class="jersey">${esc(p.num)}</span><span>${esc(p.name)}</span></label>`).join('')}
      </div>
      <button class="btn gold big">Start game</button>
    </form>`;
  const form = document.getElementById('game-form');
  const count = () => { document.getElementById('starter-count').textContent = `(${form.querySelectorAll('[name=st]:checked').length} of ${sp.onCourt} picked)`; };
  form.onchange = count; count();
  form.onsubmit = e => {
    e.preventDefault();
    const f = new FormData(form);
    const g = {
      id: uid(), teamId: t.id, sport: t.sport, created: Date.now(),
      opponent: String(f.get('opp')).trim(), date: f.get('date') || today,
      periods: +f.get('periods') || sp.periods, periodMs: (+f.get('min') || sp.periodMin) * 60000,
      clock: { elapsed: 0, running: false, startedAt: 0, period: 1, periodStart: 0 },
      stints: f.getAll('st').map(pid => ({ pid, start: 0, end: null, startSeq: 0 })),
      seq: 0,
      events: [], final: false, syncClock: false, video: null,
    };
    S.games.push(g); save();
    Object.assign(ui, { tab: 'track', sel: null, pendStat: null, followUp: null, subMode: false });
    go(`#/game/${g.id}`);
  };
}

// ---------- live game ----------
const nextSeq = g => (g.seq = (g.seq || 0) + 1);
const onCourt = g => new Set(g.stints.filter(s => s.end == null).map(s => s.pid));
function periodLabel(g) {
  const sp = SPORTS[g.sport];
  const p = g.clock.period;
  return p > g.periods ? `OT${p - g.periods > 1 ? p - g.periods : ''}` : `${sp.periodName}${p}`;
}
function periodLen(g) {
  if (g.clock.period <= g.periods) return g.periodMs;
  return g.sport === 'basketball' ? 4 * 60000 : Math.min(g.periodMs, 10 * 60000);
}

function renderGame(g) {
  const t = team(g.teamId);
  $app.innerHTML = `
    <header class="top">
      <button class="icon" data-act="open-team" data-id="${t.id}" aria-label="Back">‹</button>
      <h1 class="small-title">${esc(t.name)} vs ${esc(g.opponent)}</h1>
      <button class="icon" data-act="game-menu" aria-label="Game options">⋯</button>
    </header>
    <div id="scoreboard"></div>
    <section class="card film ${ui.filmOpen ? '' : 'closed'}" id="film-card">
      <button class="film-toggle" data-act="toggle-film">🎥 Film ${g.video ? '· ' + esc(g.video.name) : ''}<span>${ui.filmOpen ? '▾' : '▸'}</span></button>
      <div class="film-body" id="film-body"></div>
    </section>
    <div id="an-status"></div>
    <nav class="tabs">
      <button data-act="tab" data-id="track" class="${ui.tab === 'track' ? 'on' : ''}">Track</button>
      <button data-act="tab" data-id="log" class="${ui.tab === 'log' ? 'on' : ''}">Log (<span id="log-count">${g.events.length}</span>)</button>
      <button data-act="tab" data-id="box" class="${ui.tab === 'box' ? 'on' : ''}">Box score</button>
      <button data-act="tab" data-id="review" class="${ui.tab === 'review' ? 'on' : ''}" id="review-tab" ${g.drafts?.length ? '' : 'hidden'}>Review (<span id="rev-count">0</span>)</button>
    </nav>
    <div id="gbody"></div>`;

  if (film && film.gameId !== g.id) { film.destroy(); film = null; }
  if (!film) {
    film = new Film({
      game: g, el: document.getElementById('film-body'), save, toast,
      settings: () => S.settings,
      teamInfo: () => ({ name: t.name, jerseyColor: t.jerseyColor || '', sport: SPORTS[g.sport].name }),
      players: () => gamePlayers(g),
      onPick: pid => pickPlayer(g, pid),
      onLineup: pids => setLineup(g, pids),
      onClock: run => setClock(g, run),
      onAutoTag: () => autoTagDialog(g),
      onChange: () => { document.querySelector('.film-toggle').innerHTML = `🎥 Film ${g.video ? '· ' + esc(g.video.name) : ''}<span>${ui.filmOpen ? '▾' : '▸'}</span>`; },
    });
  } else {
    film.mount(document.getElementById('film-body'));
  }
  drawScoreboard(g); drawBody(g); drawAnalysis(g);
  tickTimer = setInterval(() => tick(g), 200);
}

function drawScoreboard(g) {
  const t = team(g.teamId);
  const { us, them } = teamScore(g);
  const sp = SPORTS[g.sport];
  const left = periodLen(g) - periodElapsed(g);
  document.getElementById('scoreboard').innerHTML = `
    <div class="scoreboard">
      <div class="side"><div class="tname">${esc(t.name)}</div><div class="score">${us}</div></div>
      <div class="mid">
        <button class="period" data-act="period" aria-label="Next period">${periodLabel(g)}</button>
        <button class="clock ${g.clock.running ? 'running' : ''}" data-act="set-clock" id="clock">${fmtClock(left)}</button>
        <button class="btn ${g.clock.running ? 'stop' : 'go'}" data-act="clock">${g.clock.running ? '⏸ Stop' : '▶ Start'}</button>
      </div>
      <div class="side"><div class="tname">${esc(g.opponent)}</div><div class="score">${them}</div>
        <div class="opp-btns">${sp.oppButtons.map(b => `<button class="btn tiny" data-act="opp" data-id="${b.pts}">${b.label}</button>`).join('')}</div>
      </div>
    </div>
    ${g.final ? '<div class="final-banner">Final · <button class="link" data-act="reopen">reopen</button></div>' : ''}`;
}

function tick(g) {
  if (!document.getElementById('clock')) return;
  const len = periodLen(g);
  if (g.clock.running && periodElapsed(g) >= len) {
    // End of period: stop exactly at 0:00.
    g.clock.elapsed = g.clock.periodStart + len;
    g.clock.running = false;
    save();
    navigator.vibrate?.([200, 100, 200]);
    toast(`End of ${periodLabel(g)}`);
    film?.pauseIfSynced();
    drawScoreboard(g); drawBody(g);
    return;
  }
  document.getElementById('clock').textContent = fmtClock(len - periodElapsed(g));
  if (g.clock.running && ui.tab === 'track') {
    const now = gameNow(g);
    const ms = new Map();
    for (const s of g.stints) ms.set(s.pid, (ms.get(s.pid) || 0) + (s.end ?? now) - s.start);
    document.querySelectorAll('[data-min]').forEach(el => { el.textContent = fmtMin(ms.get(el.dataset.min) || 0); });
  }
}

const clockText = g => fmtClock(periodLen(g) - periodElapsed(g));

function setClock(g, run) {
  if (g.final) return;
  const c = g.clock;
  if (run === c.running) return;
  if (run) {
    if (periodElapsed(g) >= periodLen(g)) { toast('Period is over. Tap the period to start the next one.'); return; }
    c.startedAt = Date.now(); c.running = true;
  } else {
    c.elapsed = gameNow(g); c.running = false;
  }
  save(); drawScoreboard(g);
}

function drawBody(g) {
  const body = document.getElementById('gbody');
  document.getElementById('log-count').textContent = g.events.length;
  const pend = (g.drafts || []).filter(d => d.status === 'pending').length;
  document.getElementById('rev-count').textContent = pend;
  document.getElementById('review-tab').hidden = !g.drafts?.length;
  if (ui.tab === 'review' && !g.drafts?.length) ui.tab = 'track';
  if (ui.tab === 'review') body.innerHTML = reviewView(g);
  else if (ui.tab === 'log') body.innerHTML = logView(g);
  else if (ui.tab === 'box') body.innerHTML = boxView(g);
  else body.innerHTML = trackView(g);
}

function trackView(g) {
  const sp = SPORTS[g.sport];
  const players = gamePlayers(g);
  const on = onCourt(g);
  const box = boxScore(g, players);
  const btn = p => {
    const r = box.get(p.id);
    return `<button class="pl ${on.has(p.id) ? 'on' : 'bench'} ${ui.sel === p.id ? 'sel' : ''}" data-act="player" data-id="${p.id}">
      <span class="num">${esc(p.num)}</span><span class="pname">${esc(p.name.split(' ')[0])}</span>
      <span class="pmeta"><span data-min="${p.id}">${fmtMin(r.ms)}</span>${sp.points && r.c.PTS ? ` · ${r.c.PTS}${g.sport === 'basketball' ? 'p' : 'g'}` : ''}</span>
    </button>`;
  };
  const court = players.filter(p => on.has(p.id)), bench = players.filter(p => !on.has(p.id));
  const hint = ui.subMode ? 'Sub mode: tap players to move them on or off. Minutes update automatically.'
    : ui.followUp ? `${ui.followUp.label}? Tap a player, or <button class="link" data-act="skip-follow">skip</button>.`
    : ui.pendStat ? `Now tap the player for <b>${esc(sp.logLabel[ui.pendStat])}</b>.`
    : ui.sel ? 'Now tap a stat.' : 'Tap a player then a stat, or a stat then a player.';
  return `
    <div class="hint ${ui.followUp ? 'follow' : ''}">${hint}</div>
    <div class="row between"><h3>On ${g.sport === 'basketball' ? 'court' : 'field'} <small class="muted">(${court.length}/${sp.onCourt})</small></h3>
      <button class="btn small ${ui.subMode ? 'gold' : 'ghost'}" data-act="sub-mode">${ui.subMode ? '✓ Done subbing' : '⇄ Subs'}</button></div>
    <div class="pgrid">${court.map(btn).join('') || '<p class="muted">Nobody on. Tap ⇄ Subs to put players in.</p>'}</div>
    <h3>Bench</h3>
    <div class="pgrid bench-grid">${bench.map(btn).join('')}</div>
    <div class="stats ${ui.subMode ? 'dim' : ''}">
      ${sp.buttons.map(b => `<button class="stat ${b.cls || ''} ${ui.pendStat === b.k ? 'sel' : ''}" data-act="stat" data-id="${b.k}">${b.label}</button>`).join('')}
    </div>
    <button class="btn ghost undo" data-act="undo" ${g.events.length ? '' : 'disabled'}>↶ Undo last</button>`;
}

function pickPlayer(g, pid) {
  if (ui.subMode) return toggleCourt(g, pid);
  if (ui.followUp) {
    const f = ui.followUp; ui.followUp = null;
    if (pid !== f.from) record(g, pid, f.stat);
    else drawBody(g);
    return;
  }
  if (ui.pendStat) { const s = ui.pendStat; ui.pendStat = null; return record(g, pid, s); }
  ui.sel = ui.sel === pid ? null : pid;
  if (ui.tab !== 'track') { ui.tab = 'track'; renderTabs(g); }
  drawBody(g);
  if (ui.sel) { const p = gamePlayers(g).find(x => x.id === pid); toast(`#${p.num} ${p.name} selected. Tap a stat.`); }
}

function pickStat(g, stat) {
  if (ui.subMode) return;
  ui.followUp = null;
  if (ui.sel) { const p = ui.sel; ui.sel = null; return record(g, p, stat); }
  ui.pendStat = ui.pendStat === stat ? null : stat;
  drawBody(g);
}

function record(g, pid, stat) {
  const sp = SPORTS[g.sport];
  const p = gamePlayers(g).find(x => x.id === pid);
  const e = { id: uid(), seq: nextSeq(g), t: gameNow(g), period: g.clock.period, clk: clockText(g), pid, stat, vt: film?.videoTime() ?? null };
  g.events.push(e); save();
  navigator.vibrate?.(25);
  // After a made basket or goal, offer the assist.
  const scoring = (sp.points[stat] && stat !== 'FTM') && sp.buttons.some(b => b.k === 'AST' || b.k === 'A');
  ui.followUp = scoring ? { stat: sp.buttons.some(b => b.k === 'AST') ? 'AST' : 'A', label: 'Assist', from: pid } : null;
  drawScoreboard(g); drawBody(g);
  toast(`#${p.num} ${p.name}: ${sp.logLabel[stat]}`, { label: 'Undo', fn: () => undo(g, e.id) });
}

function undo(g, id) {
  const i = id ? g.events.findIndex(e => e.id === id) : g.events.length - 1;
  if (i < 0) return;
  const [e] = g.events.splice(i, 1);
  ui.followUp = null;
  save(); drawScoreboard(g); drawBody(g);
  toast(`Removed: ${describe(g, e)}`);
}

function describe(g, e) {
  if (e.pid === 'OPP') return `${g.opponent} +${e.pts}`;
  const p = gamePlayers(g).find(x => x.id === e.pid) || { num: '?', name: 'Unknown' };
  return `#${p.num} ${p.name} ${SPORTS[g.sport].logLabel[e.stat] || e.stat}`;
}

function toggleCourt(g, pid) {
  const now = gameNow(g);
  const open = g.stints.find(s => s.pid === pid && s.end == null);
  if (open) {
    const scoredSince = g.events.some(e => e.seq > (open.startSeq ?? -1));
    if (now - open.start < 500 && !scoredSince) g.stints.splice(g.stints.indexOf(open), 1);
    else { open.end = now; open.endSeq = nextSeq(g); }
  } else {
    const n = onCourt(g).size, max = SPORTS[g.sport].onCourt;
    if (n >= max) toast(`That's ${n + 1} on. Take someone off too.`);
    g.stints.push({ pid, start: now, end: null, startSeq: nextSeq(g) });
  }
  save(); drawBody(g);
}

function setLineup(g, pids) {
  const now = gameNow(g);
  const want = new Set(pids);
  const seq = nextSeq(g);
  for (const s of g.stints) if (s.end == null && !want.has(s.pid)) { s.end = now; s.endSeq = seq; }
  const on = onCourt(g);
  for (const pid of want) if (!on.has(pid)) g.stints.push({ pid, start: now, end: null, startSeq: seq });
  // Drop stints that lasted no time and saw no events.
  g.stints = g.stints.filter(s => s.end == null || s.end - s.start >= 500 || (s.endSeq ?? 0) - (s.startSeq ?? 0) > 1);
  save(); ui.tab = 'track'; renderTabs(g); drawBody(g);
  toast(`Lineup set: ${pids.length} players on.`);
}

function renderTabs(g) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.id === ui.tab));
}

function logView(g) {
  if (!g.events.length) return '<p class="muted center">No stats yet.</p>';
  const items = [...g.events].reverse().map(e => {
    const periodName = e.period > g.periods ? 'OT' : SPORTS[g.sport].periodName + e.period;
    const left = e.clk || '';
    return `<div class="log-row">
      <span class="when">${periodName} ${left}</span>
      <span class="grow">${e.auto ? '<span title="Auto-tagged from video">🤖</span> ' : ''}${esc(describe(g, e))}</span>
      ${e.vt != null ? `<button class="btn tiny" data-act="seek" data-id="${e.vt}" title="Jump to this moment in the video">▶ ${fmtVideo(e.vt)}</button>` : ''}
      <button class="icon" data-act="del-event" data-id="${e.id}" aria-label="Delete">✕</button>
    </div>`;
  }).join('');
  return `<div class="log">${items}</div>`;
}
// ---------- auto-tag review ----------
const isOppType = k => k in OPP_POINTS;
function draftPlayer(g, d) {
  if (d.pid !== undefined) return d.pid ? gamePlayers(g).find(p => p.id === d.pid) || null : null;
  if (!d.number || d.team === 'opponent') return null;
  const n = d.number.replace(/^0+(?=\d)/, '');
  return gamePlayers(g).find(p => !p.archived && String(p.num).replace(/^0+(?=\d)/, '') === n) || null;
}
/** Why a draft can't be accepted as-is ('' when it can). */
function needsReason(g, d) {
  const type = d.fixType || d.type;
  if (type === 'UNCLEAR') return 'Couldn’t tell what happened';
  if (isOppType(type)) return '';
  if (!draftPlayer(g, d)) return d.number ? `#${d.number} isn’t on your roster` : 'Couldn’t read the number';
  return '';
}
function isDup(g, d) {
  const type = d.fixType || d.type, p = draftPlayer(g, d);
  return g.events.some(e => !e.auto && e.vt != null && Math.abs(e.vt - d.t) < 4 &&
    (isOppType(type) ? e.pid === 'OPP' : p && e.pid === p.id && e.stat === type));
}
function draftLabel(g, k) {
  if (k === 'UNCLEAR') return 'Unclear play';
  if (isOppType(k)) return `${g.opponent} +${OPP_POINTS[k]}`;
  return SPORTS[g.sport].logLabel[k] || k;
}

function reviewView(g) {
  const th = S.settings.threshold ?? 80;
  const pending = g.drafts.filter(d => d.status === 'pending');
  const fixed = d => d.fixType || d.pid !== undefined;
  const needs = pending.filter(d => needsReason(g, d) || (d.confidence < th && !fixed(d)));
  const ready = pending.filter(d => !needs.includes(d));
  const acc = g.drafts.filter(d => d.status === 'accepted').length, rej = g.drafts.filter(d => d.status === 'rejected').length;
  const sp = SPORTS[g.sport];
  const typeOpts = d => [...sp.buttons.map(b => b.k), ...Object.keys(OPP_POINTS).filter(k => g.sport === 'basketball' ? k !== 'OPPG' : k === 'OPPG'), 'UNCLEAR']
    .map(k => `<option value="${k}" ${(d.fixType || d.type) === k ? 'selected' : ''}>${esc(draftLabel(g, k))}</option>`).join('');
  const playerOpts = d => {
    const cur = draftPlayer(g, d);
    return `<option value="">${d.number ? `#${esc(d.number)}?` : 'Who?'}</option>` +
      gamePlayers(g).filter(p => !p.archived).map(p => `<option value="${p.id}" ${cur?.id === p.id ? 'selected' : ''}>#${esc(p.num)} ${esc(p.name)}</option>`).join('');
  };
  const row = d => {
    const type = d.fixType || d.type, reason = needsReason(g, d);
    const low = !reason && d.confidence < th && !fixed(d);
    const conf = d.confidence >= 85 ? 'hi' : d.confidence >= 65 ? 'mid' : 'lo';
    return `<div class="rv-row ${reason ? 'needs' : ''}">
      <div class="rv-top">
        <button class="btn tiny" data-act="seek" data-id="${d.t}">▶ ${fmtVideo(d.t)}</button>
        <span class="conf ${conf}" title="How sure the auto-tagger was">${d.confidence}%</span>
        <select data-chg="rv-type" data-id="${d.id}" aria-label="Stat">${typeOpts(d)}</select>
        ${isOppType(type) ? '' : `<select data-chg="rv-player" data-id="${d.id}" aria-label="Player">${playerOpts(d)}</select>`}
      </div>
      <div class="rv-bot">
        <small class="muted grow">${reason ? `<b class="warn">${esc(reason)}.</b> ` : ''}${low ? '<b class="warn">Not sure. Check it.</b> ' : ''}${isDup(g, d) ? '<b class="warn">Maybe already tagged.</b> ' : ''}${esc(d.note)}</small>
        <button class="btn tiny gold" data-act="rv-accept" data-id="${d.id}" ${reason ? 'disabled' : ''}>✓ Add</button>
        <button class="btn tiny ghost" data-act="rv-reject" data-id="${d.id}">✕</button>
      </div>
    </div>`;
  };
  const a = g.analysis;
  return `
    <div class="card rv-head">
      <div class="row between wrap">
        <label class="check">Add automatically at
          <select data-chg="rv-threshold">${[60, 70, 80, 90].map(v => `<option value="${v}" ${v === th ? 'selected' : ''}>${v}%+</option>`).join('')}</select></label>
        <button class="btn small gold" data-act="rv-accept-all" ${ready.length ? '' : 'disabled'}>✓ Add ${ready.length} ready plays</button>
      </div>
      <small class="muted">${a && !a.done ? `Video analyzed through ${fmtVideo(a.nextT)} of ${fmtVideo(a.to)}. ` : ''}${acc} added · ${rej} rejected. Tap ▶ to watch any play. Change the stat or player before adding if it got it wrong.</small>
    </div>
    <h3>Needs you (${needs.length})</h3>
    ${needs.map(row).join('') || '<p class="muted small">Nothing. Every play it found is above your cutoff.</p>'}
    <h3>Ready to add (${ready.length})</h3>
    ${ready.map(row).join('') || '<p class="muted small">None right now.</p>'}
    ${acc + rej ? '<button class="btn small ghost" data-act="rv-clear">Clear reviewed plays from this list</button>' : ''}`;
}

/** Turn a reviewed draft into a real stat, slotted into the game in video-time order. */
function acceptDraft(g, d) {
  if (needsReason(g, d)) return false;
  const type = d.fixType || d.type;
  const p = draftPlayer(g, d);
  const withVt = g.events.filter(e => e.vt != null && e.seq != null).sort((a, b) => a.vt - b.vt);
  const prev = [...withVt].reverse().find(e => e.vt <= d.t), next = withVt.find(e => e.vt > d.t);
  let seq;
  if (prev && next) seq = (prev.seq + next.seq) / 2;
  else if (prev) seq = prev.seq + 0.5;
  else if (next) seq = next.seq - 0.5;
  else seq = nextSeq(g);
  const ref = prev || next;
  const e = {
    id: uid(), seq, auto: true, conf: d.confidence, vt: d.t,
    t: ref ? ref.t : gameNow(g), period: ref ? ref.period : g.clock.period, clk: ref ? ref.clk : '',
    ...(isOppType(type) ? { pid: 'OPP', pts: OPP_POINTS[type] } : { pid: p.id, stat: type }),
  };
  g.events.push(e);
  g.events.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  d.status = 'accepted'; d.eventId = e.id;
  return true;
}

function drawAnalysis(g) {
  const el = document.getElementById('an-status');
  if (!el) return;
  const a = g.analysis;
  if (!a || (a.done && !analyzer?.running)) { el.innerHTML = ''; return; }
  const running = analyzer?.running;
  const pct = a.to ? Math.min(100, Math.round(((a.nextT - (a.from || 0)) / (a.to - (a.from || 0))) * 100)) : 0;
  el.innerHTML = `<div class="an-card">
    <div class="row between">
      <span>${running ? '<span class="spinner"></span> ' : ''}🤖 ${running ? 'Auto-tagging' : 'Auto-tag paused'} · ${fmtVideo(a.nextT)} / ${fmtVideo(a.to)} · ${g.drafts.length} plays found</span>
      <button class="btn tiny ${running ? 'ghost' : 'gold'}" data-act="${running ? 'an-pause' : 'an-resume'}">${running ? 'Pause' : 'Resume'}</button>
    </div>
    <div class="bar"><div style="width:${pct}%"></div></div>
    ${running ? '<small class="muted">Keep this screen open. You can review plays it has already found in the Review tab.</small>' : ''}
  </div>`;
}

function startAnalyzer(g) {
  if (!film?.url) return toast('Open the game video first (📂 Open video).');
  if (analyzer && analyzer.game.id !== g.id) { analyzer.close(); analyzer = null; }
  if (!analyzer) {
    const t = team(g.teamId);
    analyzer = new Analyzer({
      src: film.url, game: g, toast,
      settings: () => S.settings,
      teamInfo: () => ({ name: t.name, jerseyColor: t.jerseyColor || '', sport: SPORTS[g.sport].name }),
      rosterNumbers: () => gamePlayers(g).filter(p => !p.archived).map(p => p.num),
      onUpdate: changed => {
        if (changed) save();
        if (location.hash !== `#/game/${g.id}`) return;
        drawAnalysis(g);
        if (changed && (ui.tab === 'review' || document.getElementById('review-tab')?.hidden)) drawBody(g);
        else if (changed) document.getElementById('rev-count').textContent = g.drafts.filter(d => d.status === 'pending').length;
      },
    });
  }
  analyzer.run();
  drawAnalysis(g);
}

async function autoTagDialog(g) {
  if (!S.settings.apiKey) return toast('Add your Anthropic API key in ⚙️ Settings first.');
  const { MODELS, frameTokens, PRICE_IN } = await import('./vision.js');
  const v = film?.video;
  if (!v?.duration) return toast('Open the game video first.');
  const a = g.analysis;
  const resumable = a && !a.done;
  const w = 768, h = Math.round(768 * (v.videoHeight / v.videoWidth || 9 / 16));
  const tok = frameTokens(w, h);
  const now = v.currentTime;
  const d = dialog(`
    <h2>🤖 Auto-tag this video</h2>
    <p class="muted small">It watches the video in 10-second chunks and drafts every play it sees, with the player's number and how sure it is.
      Nothing goes into your stats until you review it. Plays it can't pin down are listed under <b>Needs you</b>.</p>
    ${resumable ? `<p class="small"><b>Picks up where it stopped (${fmtVideo(a.nextT)}).</b> To start over, pick a start point below.</p>` : ''}
    <label>Start from <select name="from">
      ${resumable ? `<option value="resume">Where it stopped (${fmtVideo(a.nextT)})</option>` : ''}
      <option value="0">Beginning of the video</option>
      ${now > 1 ? `<option value="${now}">Here (${fmtVideo(now)})</option>` : ''}
    </select></label>
    <label>Frames per second <select name="fps">
      <option value="1">1: cheapest, misses quick plays</option>
      <option value="2" selected>2: recommended</option>
      <option value="3">3: catches more, costs more</option>
    </select></label>
    <label>Model <select name="model">${MODELS.map(m => `<option value="${m.id}" ${m.id === S.settings.model ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
    <p class="estimate" id="estimate"></p>
    <div class="row end">
      <button class="btn ghost" value="cancel" formnovalidate>Cancel</button>
      <button class="btn gold" value="ok">Start</button>
    </div>`, f => {
    const from = f.get('from');
    if (from === 'resume') { a.model = f.get('model'); a.fps = +f.get('fps'); }
    else {
      if (g.drafts?.some(x => x.status === 'pending') && !confirm('Start over? Plays not yet reviewed are cleared.')) return false;
      g.drafts = (g.drafts || []).filter(x => x.status !== 'pending');
      g.analysis = { model: f.get('model'), fps: +f.get('fps'), from: +from, nextT: +from, to: v.duration, done: false, frames: 0 };
    }
    save();
    startAnalyzer(g);
    drawBody(g);
  });
  const est = () => {
    const f = new FormData(d.querySelector('form'));
    const from = f.get('from') === 'resume' ? a.nextT : +f.get('from');
    const secs = Math.max(0, v.duration - from);
    const frames = secs * +f.get('fps');
    // Each frame is sent once, plus 2 context frames and ~800 tokens of instructions per 10-second chunk.
    const chunks = Math.ceil(secs / 10);
    const input = frames * tok + chunks * (2 * tok + 800);
    const cost = (input / 1e6) * PRICE_IN[f.get('model')] + chunks * 400 / 1e6 * PRICE_IN[f.get('model')] * 5;
    d.querySelector('#estimate').innerHTML = `${fmtVideo(secs)} of video, about ${Math.round(frames)} frames in ${chunks} chunks.
      Estimated cost: <b>${cost < 0.5 ? 'under $0.50' : '$' + cost.toFixed(2)}</b> on your Anthropic account. It takes a few minutes per 10 minutes of video.`;
  };
  d.querySelector('form').addEventListener('change', est); est();
}

function boxView(g) {
  const t = team(g.teamId);
  const sp = SPORTS[g.sport];
  const players = gamePlayers(g);
  const box = boxScore(g, players);
  const { us, them } = teamScore(g);
  const totals = { PTS: 0 }; for (const b of sp.buttons) totals[b.k] = 0;
  let totMs = 0;
  const rows = players.map(p => {
    const r = box.get(p.id);
    for (const k in r.c) totals[k] += r.c[k];
    totMs += r.ms;
    return `<tr class="${r.gp ? '' : 'dnp'}"><td class="l">${esc(p.num)}</td><td class="l name">${esc(p.name)}</td><td>${fmtMin(r.ms)}</td>
      ${sp.columns.map(([, fn]) => `<td>${fn(r.c)}</td>`).join('')}<td>${r.pm > 0 ? '+' + r.pm : r.pm}</td></tr>`;
  }).join('');
  return `
    <div class="final-line">${esc(t.name)} <b>${us}</b> – <b>${them}</b> ${esc(g.opponent)}</div>
    <div class="table-wrap"><table class="box">
      <thead><tr><th class="l">#</th><th class="l">Player</th><th>MIN</th>${sp.columns.map(([h]) => `<th>${h}</th>`).join('')}<th>+/-</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td class="l"></td><td class="l name">Team</td><td></td>${sp.columns.map(([, fn]) => `<td>${fn(totals)}</td>`).join('')}<td></td></tr></tfoot>
    </table></div>
    <div class="row wrap">
      <button class="btn small ghost" data-act="game-csv">⬇ Export CSV</button>
      <button class="btn small ghost" data-act="share-box">📤 Share box score</button>
    </div>`;
}

// ---------- CSV / sharing ----------
function gameCSV(g) {
  const sp = SPORTS[g.sport];
  const players = gamePlayers(g);
  const box = boxScore(g, players);
  const head = ['#', 'Player', 'MIN', ...sp.columns.map(c => c[0]), '+/-'];
  const lines = [head, ...players.map(p => {
    const r = box.get(p.id);
    return [p.num, p.name, fmtMin(r.ms), ...sp.columns.map(([, fn]) => fn(r.c)), r.pm];
  })];
  return lines.map(l => l.map(csvCell).join(',')).join('\n');
}
function seasonCSV(t) {
  const games = S.games.filter(g => g.teamId === t.id);
  const players = t.players.filter(p => !p.archived || playerUsed(p.id)).sort(byNum);
  const sp = SPORTS[t.sport];
  const tot = seasonTotals(games, players, t.sport);
  const lines = [['#', 'Player', 'GP', 'MIN', ...sp.columns.map(c => c[0]), '+/-'],
    ...players.map(p => { const r = tot.get(p.id); return [p.num, p.name, r.gp, fmtMin(r.ms), ...sp.columns.map(([, fn]) => fn(r.c)), r.pm]; })];
  return lines.map(l => l.map(csvCell).join(',')).join('\n');
}
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
async function download(name, text, type = 'text/csv') {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function boxText(g) {
  const t = team(g.teamId), sp = SPORTS[g.sport];
  const { us, them } = teamScore(g);
  const players = gamePlayers(g);
  const box = boxScore(g, players);
  const key = sp.columns.slice(0, 4);
  const lines = players.filter(p => box.get(p.id).gp).map(p => {
    const r = box.get(p.id);
    return `#${p.num} ${p.name}: ${fmtMin(r.ms)} min, ${key.map(([h, fn]) => `${fn(r.c)} ${h}`).join(', ')}`;
  });
  return `${t.name} ${us}, ${g.opponent} ${them} (${g.date})\n\n${lines.join('\n')}`;
}

// ---------- settings ----------
function renderSettings() {
  const s = S.settings;
  import('./vision.js').then(({ MODELS }) => {
    $app.innerHTML = `
      <header class="top"><button class="icon" data-act="home" aria-label="Back">‹</button><h1>Settings</h1><span></span></header>
      <section class="card form">
        <h2>Read jersey numbers from video</h2>
        <p class="muted">Uses Claude to read the numbers on screen. Needs your own Anthropic API key (from the Claude Console, console.anthropic.com → API keys). The key is stored only on this device and sent only to Anthropic. Each read costs a small amount on your Anthropic account.</p>
        <label>Anthropic API key <input id="api-key" type="password" autocomplete="off" placeholder="sk-ant-..." value="${esc(s.apiKey)}"></label>
        <label>Model <select id="model">${MODELS.map(m => `<option value="${m.id}" ${m.id === s.model ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
        <button class="btn gold" data-act="save-settings">Save</button>
      </section>
      <section class="card form">
        <h2>Backup</h2>
        <p class="muted">Teams, games and stats live on this device. Videos are not included in the backup.</p>
        <div class="row wrap">
          <button class="btn small ghost" data-act="backup">⬇ Save backup</button>
          <label class="btn small ghost file-btn">⬆ Restore backup<input type="file" id="restore" accept="application/json,.json" hidden></label>
        </div>
      </section>`;
    document.getElementById('restore').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!Array.isArray(data.teams) || !Array.isArray(data.games)) throw new Error();
        if (!confirm('Replace everything on this device with this backup?')) return;
        S = { ...data, settings: { ...S.settings, ...(data.settings || {}) } }; save(); toast('Backup restored.'); go('#/');
      } catch { toast('That file is not a Stat Tracker backup.'); }
    };
  });
}

// ---------- clicks ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  const hash = location.hash.split('/');
  const g = hash[1] === 'game' ? game(hash[2]) : null;
  const t = hash[1] === 'team' ? team(hash[2]) : g ? team(g.teamId) : null;
  const h = handlers[act];
  if (h) { e.preventDefault(); h({ el, id, g, t }); }
});

const handlers = {
  home: () => go('#/'),
  settings: () => go('#/settings'),
  'open-team': ({ id }) => { ui.editPid = null; go(`#/team/${id}`); },
  'open-game': ({ id }) => { Object.assign(ui, { tab: 'track', sel: null, pendStat: null, followUp: null, subMode: false }); go(`#/game/${id}`); },
  'new-team': () => teamDialog(),
  'edit-team': ({ t }) => teamDialog(t),
  'new-game': ({ t }) => go(`#/team/${t.id}/new-game`),
  'edit-player': ({ id, t }) => { ui.editPid = id; renderTeam(t); document.querySelector('#player-form [name=name]').focus(); },
  'cancel-edit': ({ t }) => { ui.editPid = null; renderTeam(t); },
  'del-player': ({ id, t }) => {
    const p = t.players.find(x => x.id === id);
    if (!confirm(`Remove #${p.num} ${p.name} from the roster?`)) return;
    if (playerUsed(id)) p.archived = true; // keep their stats in past games
    else t.players.splice(t.players.indexOf(p), 1);
    save(); renderTeam(t);
  },
  'season-tot': ({ t }) => { ui.seasonAvg = false; renderTeam(t); },
  'season-avg': ({ t }) => { ui.seasonAvg = true; renderTeam(t); },
  'season-csv': ({ t }) => download(`${t.name} season stats.csv`, seasonCSV(t)),

  tab: ({ id, g }) => { ui.tab = id; renderTabs(g); drawBody(g); },
  clock: ({ g }) => setClock(g, !g.clock.running),
  'set-clock': ({ g }) => {
    if (g.clock.running) return setClock(g, false);
    const v = prompt(`Time left in ${periodLabel(g)} (m:ss)`, fmtClock(periodLen(g) - periodElapsed(g)));
    if (v == null) return;
    const m = v.trim().match(/^(\d+)(?::(\d{1,2}(?:\.\d)?))?$/) || v.trim().match(/^()(\d+(?:\.\d)?)$/);
    if (!m) return toast('Use minutes:seconds, like 5:30');
    const ms = ((+m[1] || 0) * 60 + (+m[2] || 0)) * 1000;
    const want = Math.min(Math.max(periodLen(g) - ms, 0), periodLen(g));
    g.clock.elapsed = g.clock.periodStart + want;
    save(); drawScoreboard(g);
  },
  period: ({ g }) => {
    if (g.final) return;
    const over = periodElapsed(g) >= periodLen(g);
    const next = g.clock.period + 1;
    const name = next > g.periods ? 'overtime' : `${SPORTS[g.sport].periodName}${next}`;
    if (!confirm(over ? `Start ${name}?` : `Skip to ${name}? The rest of ${periodLabel(g)} is ended.`)) return;
    setClock(g, false);
    // Close out the current period at its full length so minutes add up.
    g.clock.elapsed = g.clock.periodStart + periodLen(g);
    g.clock.period = next;
    g.clock.periodStart = g.clock.elapsed;
    save(); drawScoreboard(g); drawBody(g);
  },
  opp: ({ id, g }) => {
    const e = { id: uid(), seq: nextSeq(g), t: gameNow(g), period: g.clock.period, clk: clockText(g), pid: 'OPP', pts: +id, vt: film?.videoTime() ?? null };
    g.events.push(e); save(); drawScoreboard(g); drawBody(g);
    toast(`${g.opponent} +${id}`, { label: 'Undo', fn: () => undo(g, e.id) });
  },
  player: ({ id, g }) => pickPlayer(g, id),
  stat: ({ id, g }) => pickStat(g, id),
  'skip-follow': ({ g }) => { ui.followUp = null; drawBody(g); },
  'sub-mode': ({ g }) => { ui.subMode = !ui.subMode; ui.sel = null; ui.pendStat = null; ui.followUp = null; drawBody(g); },
  undo: ({ g }) => undo(g),
  'del-event': ({ id, g }) => undo(g, id),
  'an-pause': ({ g }) => { analyzer?.pause(); drawAnalysis(g); },
  'an-resume': ({ g }) => startAnalyzer(g),
  'rv-accept': ({ id, g }) => {
    const d = g.drafts.find(x => x.id === id);
    if (d && acceptDraft(g, d)) { save(); drawScoreboard(g); drawBody(g); toast(`Added: ${draftLabel(g, d.fixType || d.type)}`, { label: 'Undo', fn: () => unaccept(g, d) }); }
  },
  'rv-reject': ({ id, g }) => {
    const d = g.drafts.find(x => x.id === id);
    if (d) { d.status = 'rejected'; save(); drawBody(g); }
  },
  'rv-accept-all': ({ g }) => {
    const th = S.settings.threshold ?? 80;
    const list = g.drafts.filter(d => d.status === 'pending' && !needsReason(g, d) && (d.confidence >= th || d.fixType || d.pid !== undefined));
    let n = 0; for (const d of list) if (acceptDraft(g, d)) n++;
    save(); drawScoreboard(g); drawBody(g);
    toast(`Added ${n} plays.`, { label: 'Undo', fn: () => { for (const d of list) unaccept(g, d); } });
  },
  'rv-clear': ({ g }) => { g.drafts = g.drafts.filter(d => d.status === 'pending'); save(); drawBody(g); },
  seek: ({ id }) => { ui.filmOpen = true; document.getElementById('film-card').classList.remove('closed'); film?.seek(+id); },
  'toggle-film': () => {
    ui.filmOpen = !ui.filmOpen;
    document.getElementById('film-card').classList.toggle('closed', !ui.filmOpen);
    document.querySelector('.film-toggle span').textContent = ui.filmOpen ? '▾' : '▸';
  },
  'game-csv': ({ g }) => download(`${team(g.teamId).name} vs ${g.opponent} ${g.date}.csv`, gameCSV(g)),
  'share-box': async ({ g }) => {
    const text = boxText(g);
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    await navigator.clipboard?.writeText(text); toast('Box score copied.');
  },
  'game-menu': ({ g }) => gameMenu(g),
  reopen: ({ g }) => { g.final = false; save(); drawScoreboard(g); },
  'save-settings': () => {
    S.settings.apiKey = document.getElementById('api-key').value.trim();
    S.settings.model = document.getElementById('model').value;
    save(); toast('Saved.');
  },
  backup: () => download(`stat-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify({ ...S, settings: { model: S.settings.model } }, null, 1), 'application/json'),
};

function unaccept(g, d) {
  g.events = g.events.filter(e => e.id !== d.eventId);
  d.status = 'pending'; delete d.eventId;
  save(); drawScoreboard(g); drawBody(g);
}

// Select boxes in the review list.
document.addEventListener('change', e => {
  const el = e.target.closest('[data-chg]');
  if (!el) return;
  const g = game(location.hash.split('/')[2]);
  if (el.dataset.chg === 'rv-threshold') { S.settings.threshold = +el.value; save(); return g && drawBody(g); }
  const d = g?.drafts?.find(x => x.id === el.dataset.id);
  if (!d) return;
  if (el.dataset.chg === 'rv-type') d.fixType = el.value;
  if (el.dataset.chg === 'rv-player') d.pid = el.value || null;
  save(); drawBody(g);
});

// ---------- dialogs ----------
function dialog(html, onSubmit) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.innerHTML = `<form method="dialog">${html}</form>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.querySelector('form').onsubmit = e => {
    const btn = e.submitter?.value;
    if (btn === 'cancel') return;
    if (onSubmit(new FormData(e.target), btn) === false) e.preventDefault();
  };
  d.showModal();
  return d;
}

function teamDialog(t) {
  const sportSel = Object.entries(SPORTS).map(([k, v]) => `<option value="${k}" ${t?.sport === k ? 'selected' : ''}>${v.name}</option>`).join('');
  dialog(`
    <h2>${t ? 'Edit team' : 'New team'}</h2>
    <label>Team name <input name="name" required value="${esc(t?.name)}" placeholder="e.g. Tigers 14U"></label>
    <label>Sport <select name="sport">${sportSel}</select></label>
    <label>Jersey color <input name="color" value="${esc(t?.jerseyColor)}" placeholder="e.g. white with blue numbers"></label>
    <p class="muted small">Jersey color helps the app tell your players from the other team when it reads numbers from video.</p>
    <div class="row end">
      ${t ? '<button class="btn ghost danger" value="delete">Delete team</button>' : ''}
      <button class="btn ghost" value="cancel" formnovalidate>Cancel</button>
      <button class="btn gold" value="ok">Save</button>
    </div>`, (f, btn) => {
    if (btn === 'delete') {
      if (!confirm(`Delete ${t.name} and all of its games?`)) return false;
      S.games = S.games.filter(g => g.teamId !== t.id);
      S.teams = S.teams.filter(x => x.id !== t.id);
      save(); go('#/'); return;
    }
    const data = { name: String(f.get('name')).trim(), sport: f.get('sport'), jerseyColor: String(f.get('color')).trim() };
    if (t) { Object.assign(t, data); save(); renderTeam(t); }
    else { const nt = { id: uid(), players: [], ...data }; S.teams.push(nt); save(); go(`#/team/${nt.id}`); }
  });
}

function gameMenu(g) {
  dialog(`
    <h2>Game options</h2>
    <label>Opponent <input name="opp" value="${esc(g.opponent)}"></label>
    <label>Date <input name="date" type="date" value="${esc(g.date)}"></label>
    <div class="col">
      <button class="btn ${g.final ? 'ghost' : 'gold'}" value="final">${g.final ? 'Reopen game' : '🏁 End game (final)'}</button>
      <button class="btn ghost" value="save">Save changes</button>
      <button class="btn ghost danger" value="delete">Delete game</button>
      <button class="btn ghost" value="cancel" formnovalidate>Close</button>
    </div>`, (f, btn) => {
    g.opponent = String(f.get('opp')).trim() || g.opponent;
    g.date = f.get('date') || g.date;
    if (btn === 'final') {
      if (!g.final) {
        g.clock.elapsed = gameNow(g); g.clock.running = false;
        const end = g.clock.elapsed, seq = nextSeq(g);
        for (const s of g.stints) if (s.end == null) { s.end = end; s.endSeq = seq; }
      }
      g.final = !g.final;
    }
    if (btn === 'delete') {
      if (!confirm('Delete this game and its stats?')) return false;
      S.games = S.games.filter(x => x.id !== g.id);
      import('./videodb.js').then(m => m.deleteVideo(g.id)).catch(() => {});
      save(); go(`#/team/${g.teamId}`); return;
    }
    save(); renderGame(g);
  });
}

// ---------- start ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
window.addEventListener('pagehide', save);
route();
