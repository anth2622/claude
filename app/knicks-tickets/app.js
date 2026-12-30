import { GAME_SORTS, LEVELS, LEVEL_ORDER, addSnapshot, bridgeOf, byLevel, dayOf, gameView, isBarStool, levelOf, levelsOf, parsePasted, stats } from './core.js';
import { loadSchedule } from './schedule.js';
import { loadAll, saveHistory } from './store.js';
import { sampleHistory } from './sample.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const money = n => n == null ? '–' : `$${Math.round(n).toLocaleString('en-US')}`;
const NY = { timeZone: 'America/New_York' };
const fmtDate = t => new Date(t).toLocaleDateString('en-US', { ...NY, weekday: 'short', month: 'short', day: 'numeric' });
const fmtTime = t => new Date(t).toLocaleTimeString('en-US', { ...NY, hour: 'numeric', minute: '2-digit' });
const shortDay = t => new Date(t).toLocaleDateString('en-US', { ...NY, month: 'short', day: 'numeric' });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

const prefs = { sort: 'date', bridgeSort: 'price', ...load('kt.prefs', {}) };
const state = {
  tab: 'games', gameId: null, games: load('kt.games', []), history: {}, lows: {}, sample: false, loading: true, error: '',
  bridge: { game: '', side: '', row: '', qty: '' }, updates: { game: '', kind: '', level: '' }, seats: { q: '', level: '', sort: 'price', limit: 40 },
  add: { game: '', text: '', scope: 'bridge' },
};

// ---------- data ----------

const upcoming = () => state.games.filter(g => g.date > Date.now() - 4 * 36e5);
const cache = new Map();
function historyOf(g) {
  if (!state.sample) return state.history[g.id] || [];
  if (!cache.has(g.id)) cache.set(g.id, sampleHistory(g));
  return cache.get(g.id);
}
const viewOf = g => gameView(g, historyOf(g), state.sample ? [] : state.lows[g.id]);
const views = () => upcoming().map(viewOf);
const hasListings = () => state.sample || upcoming().some(g => state.history[g.id]?.length);
const hasPrices = () => hasListings() || upcoming().some(g => state.lows[g.id]?.length);

async function start() {
  try { state.history = await loadAll(); } catch (e) { state.error = `Saved prices couldn't be opened: ${e.message}`; }
  render();
  // Checks published with the app, so every device has them. Prices added on this device are kept alongside.
  try {
    const r = await fetch('data/prices.json', { signal: AbortSignal.timeout(8000) });
    if (r.ok) for (const snap of Object.values(await r.json()).flat()) state.history[snap.gameId] = addSnapshot(state.history[snap.gameId] || [], snap);
  } catch { /* offline, and never loaded before */ }
  try {
    state.games = await loadSchedule();
    save('kt.games', state.games);
  } catch (e) { state.error = `Couldn't update the schedule: ${e.message}`; }
  // Only there when the app runs from server/knicks-tickets.mjs.
  try { const r = await fetch('api/lows', { signal: AbortSignal.timeout(8000) }); if (r.ok) state.lows = await r.json(); } catch { /* no helper */ }
  state.loading = false;
  render();
}

async function record(snap) {
  const history = addSnapshot(state.history[snap.gameId] || [], snap);
  await saveHistory(snap.gameId, history);
  state.history[snap.gameId] = history;
}

// ---------- pieces ----------

// Down is good for a buyer. The arrow carries the direction, so color is never the only cue.
function moveText(n, since) {
  if (n == null) return '';
  if (Math.abs(n) < 1) return '<span class="muted">no change</span>';
  return `<span class="${n < 0 ? 'down' : 'up'}">${n < 0 ? '▼' : '▲'} ${money(Math.abs(n))}</span>${since ? ` <span class="muted">since ${since}</span>` : ''}`;
}

const options = (list, value) => list.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('');
const select = (label, path, list, value) => `<label class="field">${label}<select data-set="${path}">${options(list, value)}</select></label>`;
const gameOptions = first => [['', first], ...upcoming().map(g => [g.id, `${shortDay(g.date)} · ${g.short}`])];

function spark(series, key) {
  const v = series.map(s => s[key].low).filter(x => x != null);
  if (v.length < 2) return '<svg class="spark" aria-hidden="true"></svg>';
  const lo = Math.min(...v), hi = Math.max(...v);
  const pts = v.map((x, i) => `${2 + i / (v.length - 1) * 68},${hi === lo ? 15 : 26 - (x - lo) / (hi - lo) * 22}`).join(' ');
  return `<svg class="spark" viewBox="0 0 72 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--${key})" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

const LINES = [['low', 'Cheapest'], ['median', 'Median'], ['mean', 'Mean']];
const CHARTS = { all: 'All seats', bridge: 'Bridge seats' };
const plots = {};
// One chart for each group: the mean of all seats is far above the bridge prices, and would flatten those lines.
function charts(series, groups = Object.keys(CHARTS)) {
  if (series.length < 2) return '<div class="card"><p class="muted small">The price chart starts after a second day of prices.</p></div>';
  const shown = groups.filter(k => series.some(s => s[k].low != null));
  return shown.map(k => `<div class="card">${chart(series, k)}</div>`).join('') || '<div class="card"><p class="muted small">No prices to chart.</p></div>';
}

function chart(series, group) {
  const lines = LINES.filter(([k]) => series.some(s => s[group][k] != null));
  const W = Math.min(728, document.documentElement.clientWidth - 32) - 30, H = 210, L = 48, R = 54, T = 12, B = 24;
  const values = series.flatMap(s => lines.map(([k]) => s[group][k])).filter(v => v != null);
  let lo = Math.min(...values), hi = Math.max(...values);
  const rough = Math.max((hi - lo) / 3, 1), mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(m => m * mag).find(m => m >= rough);
  lo = Math.floor(lo / step) * step; hi = Math.max(Math.ceil(hi / step) * step, lo + step);
  // Days are spaced by date, so a skipped day shows as a wider gap.
  const t = series.map(s => Date.parse(s.day)), x = i => L + (t[i] - t[0]) / (t.at(-1) - t[0]) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  let svg = '';
  for (let v = lo; v <= hi + step / 2; v += step) svg += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${money(v)}</text>`;
  svg += `<text x="${L}" y="${H - 4}">${shortDay(series[0].at)}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${shortDay(series.at(-1).at)}</text>`;
  const ends = [];
  for (const [k] of lines) {
    let d = '', pen = false;
    series.forEach((s, i) => { const v = s[group][k]; if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i)} ${y(v)}`; pen = true; });
    svg += `<path d="${d}" fill="none" stroke="var(--${k})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const v = series.at(-1)[group][k];
    if (v == null) continue;
    svg += `<circle cx="${x(series.length - 1)}" cy="${y(v)}" r="4" fill="var(--${k})" stroke="var(--card)" stroke-width="2"/>`;
    ends.push({ y: y(v) + 4, v });
  }
  // Labels that would overlap are spread 14 apart, from the top, then moved up if the last one falls off the bottom.
  ends.sort((a, b) => a.y - b.y);
  ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 14); });
  for (let i = ends.length - 1, max = H - B + 4; i >= 0; i--, max -= 14) ends[i].y = Math.min(ends[i].y, max);
  svg += ends.map(e => `<text class="end" x="${W - R + 9}" y="${e.y}">${money(e.v)}</text>`).join('');
  plots[group] = { series, xs: series.map((_, i) => x(i)), W, lines };
  return `<b>${CHARTS[group]}</b><div class="legend">${lines.map(([k, n]) => `<span><i style="background:var(--${k})"></i>${n}</span>`).join('')}</div>
    <div class="chart" data-chart="${group}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${CHARTS[group]}: ${lines.map(([, n]) => n.toLowerCase()).join(', ')} price by day. The same numbers are in the table below.">${svg}<line class="cross" y1="${T}" y2="${H - B}" stroke="var(--muted)" visibility="hidden"/></svg><div class="tip" hidden></div></div>
    <details><summary>Day by day</summary><table><tr><th>Day</th>${LINES.map(([, n]) => `<th>${n}</th>`).join('')}<th>Listings</th></tr>
    ${series.toReversed().map(s => `<tr><td>${shortDay(s.at)}</td>${LINES.map(([k]) => `<td>${money(s[group][k])}</td>`).join('')}<td>${s[group].count || '–'}</td></tr>`).join('')}</table></details>`;
}

function hover(e) {
  const over = e.target.closest?.('.chart');
  for (const box of document.querySelectorAll('.chart')) {
    const tip = box.querySelector('.tip'), cross = box.querySelector('.cross');
    tip.hidden = box !== over;
    cross.setAttribute('visibility', box === over ? 'visible' : 'hidden');
    if (box !== over) continue;
    const { series, xs, W, lines } = plots[box.dataset.chart];
    const rect = box.getBoundingClientRect(), scale = rect.width / W, at = (e.clientX - rect.left) / scale;
    const i = xs.reduce((best, v, j) => Math.abs(v - at) < Math.abs(xs[best] - at) ? j : best, 0), s = series[i];
    cross.setAttribute('x1', xs[i]); cross.setAttribute('x2', xs[i]);
    tip.innerHTML = `<b>${shortDay(s.at)}</b>${lines.map(([k, n]) => s[box.dataset.chart][k] == null ? '' : `<br>${n} ${money(s[box.dataset.chart][k])}`).join('')}`;
    const px = xs[i] * scale;
    tip.style.left = `${px > rect.width / 2 ? px - tip.offsetWidth - 10 : px + 10}px`;
  }
}

const seatName = l => `${/^\d/.test(l.section) ? 'Section ' : ''}${esc(l.section)}${isBarStool(l) ? ', bar stools' : l.row ? `, row ${esc(l.row)}` : ''}`;
// `kind`: fresh, drops, rises, gone, or '' for a plain listing
function seatRow(l, { kind = '', game = null } = {}) {
  const side = bridgeOf(l), tags = [side && 'Bridge', kind === 'fresh' && 'New'].filter(Boolean);
  const sub = [game && `${game.short}, ${shortDay(game.date)}`, plural(l.qty, 'ticket'), /\dWC$/i.test(l.section) && 'wheelchair accessible', side && side !== 'bridge' && `${side} side`].filter(Boolean).join(' · ');
  return `<li class="item"><span class="grow"><b>${seatName(l)}</b>${tags.map(t => `<span class="tag">${t}</span>`).join('')}<span class="sub">${esc(sub)}</span></span>
    <span class="price num"><b>${money(l.price)}</b><span class="sub">${l.change ? moveText(l.change) : kind === 'gone' ? 'sold or removed' : 'each'}</span></span></li>`;
}

const KINDS = { fresh: 'New listings', drops: 'Price drops', rises: 'Price rises', gone: 'Gone' };
const empty = (title, text) => `<div class="card"><b>${title}</b><p class="muted">${text}</p>${state.sample ? '' : '<div class="row"><button class="btn primary" data-tab="add">Add prices</button><button class="btn" data-act="sample">Look around with sample prices</button></div>'}</div>`;
const noPrices = () => empty('No prices yet', 'StubHub doesn’t share its listings with other apps, so you copy a game’s page and paste it here. Do it again another day to see what moved.');

// ---------- screens ----------

function gamesScreen() {
  const list = views().sort((a, b) => GAME_SORTS[prefs.sort][1](a, b) || a.game.date - b.game.date);
  if (!list.length) return state.loading ? '<p class="muted">Loading the Knicks schedule…</p>' : '<p class="muted">No Knicks home games are scheduled.</p>';
  return `${hasPrices() ? '' : noPrices()}
    <div class="filters">${select('Sort games by', 'prefs.sort', Object.entries(GAME_SORTS).map(([k, [t]]) => [k, t]), prefs.sort)}</div>
    <ul class="list">${list.map(v => `<li><button class="item" data-game="${v.game.id}">
      <span class="grow"><b>${esc(v.game.short)}</b>${v.fresh ? `<span class="tag">${v.fresh} new</span>` : ''}
        <span class="sub">${fmtDate(v.game.date)}${v.game.timeKnown ? `, ${fmtTime(v.game.date)}` : ''}</span>
        ${v.now?.bridge.low != null ? `<span class="sub">Bridge from ${money(v.now.bridge.low)} ${v.bridgeMove ? moveText(v.bridgeMove) : ''}</span>` : ''}</span>
      ${spark(v.series, v.series.some(s => s.all.low != null) ? 'all' : 'bridge')}
      <span class="price num"><b>${money(v.low)}</b><span class="sub">${v.lowAt ? moveText(v.move) || (v.low == null ? 'bridge only' : shortDay(v.lowAt)) : 'no prices'}</span></span></button></li>`).join('')}</ul>
    <p class="muted small">Prices are the cheapest listing, per ticket. Moves compare with the last earlier day you have.</p>`;
}

function gameScreen() {
  const g = state.games.find(x => x.id === state.gameId), v = viewOf(g), since = v.prev && shortDay(v.prev.at);
  const head = `<p class="muted">${fmtDate(g.date)}${g.timeKnown ? `, ${fmtTime(g.date)}` : ''}, Madison Square Garden</p>`;
  const add = state.sample ? '' : `<button class="btn" data-act="add-game">Add prices</button>`;
  const link = v.url && /^https:\/\/www\.stubhub\.com\//.test(v.url) ? `<a class="btn" href="${esc(v.url)}" target="_blank" rel="noopener">Open on StubHub</a>` : '';
  const lowTile = `<div class="tile"><span class="small muted">Cheapest seat</span><b>${money(v.low)}</b><span class="small">${moveText(v.move, v.moveSince && shortDay(v.moveSince))}</span></div>`;
  if (!v.now) return `${head}${v.lowAt ? `<div class="tiles">${lowTile}</div><div class="row">${link}${add}</div><h2>Price by day</h2>${charts(v.series)}<p class="muted">Add listings to see bridge seats, new listings and price changes by seat.</p>` : noPrices()}`;
  const countMove = v.before && v.next.complete && `${v.next.complete}` === `${v.prev.complete}` ? v.next.listings.length - v.prev.listings.length : null;
  const levels = byLevel(v.prev, v.next), partial = levelsOf(v.next);
  const q = state.seats.q.trim().toLowerCase();
  const fresh = new Set(v.changes.fresh || []);
  const seats = v.next.listings.filter(l => (!state.seats.level || levelOf(l) === state.seats.level) && (!q || `${l.section}`.toLowerCase().includes(q) || (q === 'bridge' && bridgeOf(l))))
    .sort(state.seats.sort === 'section' ? (a, b) => `${a.section}`.localeCompare(`${b.section}`, 'en', { numeric: true }) || a.price - b.price : (a, b) => a.price - b.price);
  return `${head}
    <div class="tiles">
      ${lowTile}
      <div class="tile"><span class="small muted">Cheapest bridge seat</span><b>${money(v.now.bridge.low)}</b><span class="small">${moveText(v.bridgeMove, since)}</span></div>
      <div class="tile"><span class="small muted">Median price</span><b>${money(v.now.all.median)}</b><span class="small">${v.now.all.median != null && v.before?.all.median != null ? moveText(v.now.all.median - v.before.all.median, since) : ''}</span></div>
      <div class="tile"><span class="small muted">${v.next.complete === 'bridge' ? 'Bridge listings' : v.next.complete ? 'Listings' : 'Listings you added'}</span><b>${v.next.listings.length}</b><span class="small muted">${countMove ? `${countMove > 0 ? '+' : ''}${countMove} since ${since}` : ''}</span></div>
    </div>
    ${partial?.length > 1 ? `<p class="muted small">Covers only the ${partial.map(k => LEVELS[k].replace('Bridge', 'bridge')).join(', ').replace(/, ([^,]*)$/, ' and $1')}.</p>` : ''}
    <div class="row">${link}${add}</div>
    ${levels.length > 1 ? `<h2>By level</h2><ul class="list">${levels.map(x => `<li><button class="item" data-level="${x.level}"><span class="grow"><b>${LEVELS[x.level]}</b><span class="sub">${plural(x.count, 'listing')}</span></span><span class="price num"><b>${money(x.low)}</b><span class="sub">${moveText(x.move) || 'cheapest'}</span></span></button></li>`).join('')}</ul>` : ''}
    <h2>Price by day</h2>${charts(v.series)}
    <h2>What changed ${since ? `<span class="muted">since ${since}</span>` : ''}</h2>${changesBlock([v])}
    <h2 id="seats">${v.next.complete === 'bridge' ? 'Bridge listings' : 'All listings'} <span class="muted">from ${shortDay(v.next.at)}, ${fmtTime(v.next.at)}</span></h2>
    <div class="filters three">${select('Level', 'seats.level', [['', 'All'], ...levels.map(x => [x.level, LEVELS[x.level]])], state.seats.level)}<label class="field">Section<input data-set="seats.q" value="${esc(state.seats.q)}" placeholder="310" autocapitalize="off"></label>
      ${select('Sort by', 'seats.sort', [['price', 'Price'], ['section', 'Section']], state.seats.sort)}</div>
    ${seats.length ? `<ul class="list">${seats.slice(0, state.seats.limit).map(l => seatRow(l, { kind: fresh.has(l) ? 'fresh' : '' })).join('')}</ul>` : '<p class="muted">No listings match.</p>'}
    ${seats.length > state.seats.limit ? `<p><button class="btn" data-act="more">Show all ${seats.length}</button></p>` : ''}`;
}

function changesBlock(list, kinds = Object.keys(KINDS), keep = () => true, showGame = false) {
  const compared = list.filter(v => v.prev);
  if (!compared.length) return '<p class="muted">Changes show up after prices from a second day are in.</p>';
  const parts = kinds.map(k => {
    const rows = compared.flatMap(v => (v.changes[k] || []).filter(keep).map(l => ({ l, v })));
    const blind = compared.filter(v => v.changes[k] == null).length;
    if (k === 'drops') rows.sort((a, b) => a.l.pct - b.l.pct); else if (k === 'rises') rows.sort((a, b) => b.l.pct - a.l.pct); else rows.sort((a, b) => a.l.price - b.l.price);
    const key = `${k}${showGame}`, max = state.openKinds?.has(key) ? Infinity : 6;
    if (!rows.length && !blind) return `<p class="muted">${KINDS[k]}: none.</p>`;
    return `<h2>${KINDS[k]} <span class="muted">${rows.length || ''}</span></h2>
      ${rows.length ? `<ul class="list">${rows.slice(0, max).map(({ l, v }) => seatRow(l, { kind: k, game: showGame && v.game })).join('')}</ul>` : ''}
      ${rows.length > max ? `<p><button class="btn" data-kind="${key}">Show all ${rows.length}</button></p>` : ''}
      ${blind ? `<p class="muted small">${showGame ? `Not known for ${plural(blind, 'game')}` : 'Not known'}: that takes a full list of listings${k === 'fresh' ? ' from the earlier day' : ''}.</p>` : ''}`;
  });
  return parts.join('');
}

function bridgeScreen() {
  const f = state.bridge, all = views(), list = all.filter(v => !f.game || v.game.id === f.game);
  if (!hasListings()) return noPrices();
  const rows = list.flatMap(v => {
    const fresh = new Set(v.changes.fresh || []), was = new Map([...v.changes.drops, ...v.changes.rises].map(l => [`${l.id}|${l.section}|${l.row}|${l.qty}|${l.price}`, l.change]));
    return (v.next?.listings || []).filter(bridgeOf).map(l => ({ v, l: { ...l, change: was.get(`${l.id}|${l.section}|${l.row}|${l.qty}|${l.price}`) }, fresh: fresh.has(l) }));
  }).filter(({ l }) => (!f.side || bridgeOf(l) === f.side) && (!f.qty || l.qty >= Number(f.qty)) && (!f.row || (f.row === 'BS' ? isBarStool(l) : !isBarStool(l) && String(l.row) === f.row)));
  const sorts = { price: ['Price', (a, b) => a.l.price - b.l.price], fresh: ['New first', (a, b) => b.fresh - a.fresh || a.l.price - b.l.price], drop: ['Biggest drop', (a, b) => (a.l.change || 0) - (b.l.change || 0) || a.l.price - b.l.price], date: ['Game date', (a, b) => a.v.game.date - b.v.game.date || a.l.price - b.l.price] };
  rows.sort(sorts[prefs.bridgeSort][1]);
  const s = stats(rows.map(r => r.l)), shown = rows.slice(0, state.bridgeAll ? Infinity : 40);
  const one = f.game && list[0];
  return `<p class="muted">The Chase Bridges hang over the court on the 300 level: sections 310 to 316 on the north side, 324 to 328 on the south. Row 1 is at the rail and bar stools are in back.</p>
    <div class="filters">${select('Game', 'bridge.game', gameOptions('All games'), f.game)}${select('Sort by', 'prefs.bridgeSort', Object.entries(sorts).map(([k, [t]]) => [k, t]), prefs.bridgeSort)}</div>
    <div class="filters three">${select('Side', 'bridge.side', [['', 'Both'], ['north', 'North'], ['south', 'South']], f.side)}${select('Row', 'bridge.row', [['', 'Any'], ['1', 'Row 1'], ['2', 'Row 2'], ['BS', 'Bar stools']], f.row)}${select('Tickets', 'bridge.qty', [['', 'Any'], ['2', '2 or more'], ['4', '4 or more']], f.qty)}</div>
    <div class="tiles"><div class="tile"><span class="small muted">Cheapest</span><b>${money(s.low)}</b><span class="small">${one && !f.side && !f.row && !f.qty ? moveText(one.bridgeMove, one.prev && shortDay(one.prev.at)) : ''}</span></div>
      <div class="tile"><span class="small muted">Median price</span><b>${money(s.median)}</b></div>
      <div class="tile"><span class="small muted">Bridge listings</span><b>${s.count}</b><span class="small muted">${list.some(v => v.changes.fresh) ? `${rows.filter(r => r.fresh).length || 'none'} new` : ''}</span></div></div>
    ${one ? `${charts(one.series, ['bridge'])}` : ''}
    <h2>Bridge listings</h2>
    ${rows.length ? `<ul class="list">${shown.map(r => seatRow(r.l, { kind: r.fresh ? 'fresh' : '', game: !f.game && r.v.game })).join('')}</ul>` : '<p class="muted">No bridge seats match.</p>'}
    ${rows.length > shown.length ? `<p><button class="btn" data-act="bridge-all">Show all ${rows.length}</button></p>` : ''}`;
}

function updatesScreen() {
  if (!hasListings()) return noPrices();
  const f = state.updates, list = views().filter(v => !f.game || v.game.id === f.game);
  return `<div class="filters">${select('Game', 'updates.game', gameOptions('All games'), f.game)}${select('Show', 'updates.kind', [['', 'Everything'], ...Object.entries(KINDS)], f.kind)}${select('Level', 'updates.level', [['', 'All'], ...LEVEL_ORDER.map(k => [k, LEVELS[k]])], f.level)}</div>
    ${changesBlock(list, f.kind ? [f.kind] : undefined, f.level ? l => levelOf(l) === f.level : undefined, !f.game)}`;
}

function addScreen() {
  const a = state.add, read = a.text ? parsePasted(a.text) : null;
  if (state.sample) return '<p class="muted">Turn off sample prices to add real ones.</p>';
  return `<ol><li>Open the game on <a href="https://www.stubhub.com/" target="_blank" rel="noopener">StubHub</a> and scroll through the listings.</li><li>Select everything on the page and copy it.</li><li>Pick the game here and paste.</li></ol>
    <div class="filters">${select('Game', 'add.game', gameOptions('Choose a game'), a.game)}${select('What you copied', 'add.scope', Object.entries(SCOPES), a.scope)}</div>
    <label class="field">Copied StubHub page<textarea data-set="add.text" placeholder="Section 310&#10;Row 1&#10;2 tickets&#10;$245 incl. fees">${esc(a.text)}</textarea></label>
    <p class="muted small">Pick “every” only if you scrolled through them all. That’s how the app knows which seats are new or gone.</p>
    <div id="read">${readNote(read)}</div>
    <p><button class="btn primary" data-act="save-paste">Save prices</button></p>
    <h2>Backup</h2><p class="muted">Prices you add here are kept only on this device.</p>
    <div class="row"><button class="btn" data-act="backup">Download backup</button><label class="btn">Restore backup<input type="file" accept="application/json,.json" data-act-file="restore"></label></div>`;
}
const SCOPES = { bridge: 'Every bridge listing', all: 'Every listing', some: 'Some listings' };
const readNote = read => !read ? '' : read.listings.length
  ? `<div class="note plain">Found ${plural(read.listings.length, 'listing')} from ${money(stats(read.listings).low)}, ${read.listings.filter(bridgeOf).length} on the bridge.${read.skipped ? ` Skipped ${read.skipped} with no price.` : ''}</div>`
  : '<div class="note">No listings found. The text needs lines like “Section 310” followed by a price.</div>';

const TABS = { games: ['Games', gamesScreen], bridge: ['Bridge', bridgeScreen], updates: ['Updates', updatesScreen], add: ['Add', addScreen] };

function render() {
  const g = state.gameId && state.games.find(x => x.id === state.gameId);
  $('top').innerHTML = g ? `<button class="btn icon" data-act="back" aria-label="Back to games">‹</button><h1>${esc(g.opponent)}</h1>` : '<h1>Knicks Tickets</h1>';
  $('view').innerHTML = `<nav class="tabs">${Object.entries(TABS).map(([k, [t]]) => `<button data-tab="${k}"${k === state.tab ? ' aria-current="page"' : ''}>${t}</button>`).join('')}</nav>
    ${state.sample ? '<div class="note">These prices are made up, to show how the app works. <button data-act="real">Turn off sample prices</button></div>' : ''}
    ${state.error ? `<div class="note">${esc(state.error)}</div>` : ''}${g ? gameScreen() : TABS[state.tab][1]()}`;
}

let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500); }

// ---------- actions ----------

const actions = {
  back() { state.gameId = null; },
  sample() { state.sample = true; if (state.tab === 'add') state.tab = 'games'; },
  real() { state.sample = false; },
  more() { state.seats.limit = Infinity; },
  'bridge-all'() { state.bridgeAll = true; },
  'add-game'() { state.add.game = state.gameId; state.gameId = null; state.tab = 'add'; },
  async 'save-paste'() {
    const a = state.add, read = parsePasted(a.text).listings, listings = a.scope === 'bridge' ? read.filter(bridgeOf) : read;
    if (!a.game) return toast('Choose a game first.');
    if (!listings.length) return toast(read.length ? 'No bridge seats found in that text.' : 'No listings found in that text.');
    await record({ gameId: a.game, at: Date.now(), source: 'pasted', complete: { bridge: 'bridge', all: true, some: false }[a.scope], listings });
    Object.assign(state, { gameId: a.game, tab: 'games', seats: { q: '', level: '', sort: 'price', limit: 40 }, add: { game: '', text: '', scope: 'bridge' } });
    toast(`Saved ${plural(listings.length, 'listing')}.`);
  },
  backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'knicks-tickets', history: state.history })], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `knicks-tickets-${dayOf(Date.now())}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1e4);
  },
};

async function restore(file) {
  const data = JSON.parse(await file.text());
  const good = s => s && typeof s.gameId === 'string' && Number.isFinite(s.at) && Array.isArray(s.listings) && s.listings.every(l => Number.isFinite(l.price) && l.section != null);
  const snaps = data.app === 'knicks-tickets' ? Object.values(data.history || {}).flat() : [];
  if (!snaps.length || !snaps.every(good)) throw new Error("That isn't a Knicks Tickets backup.");
  for (const s of snaps) await record(s);
  toast(`Restored ${plural(snaps.length, 'price check')}.`);
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { tab, game, act, kind, level } = b.dataset;
  if (!tab && !game && !act && !kind && !level) return;
  const before = `${state.tab}${state.gameId}`;
  if (tab) Object.assign(state, { tab, gameId: null });
  if (game) Object.assign(state, { gameId: game, seats: { q: '', level: '', sort: 'price', limit: 40 } });
  if (level) Object.assign(state.seats, { level, q: '' });
  if (kind) (state.openKinds ||= new Set()).add(kind);
  if (act) try { await actions[act](); } catch (err) { toast(`Couldn't save: ${err.message}`); }
  render();
  if (before !== `${state.tab}${state.gameId}`) scrollTo(0, 0);
  if (level) $('seats').scrollIntoView();
});

function setValue(e) {
  const path = e.target.dataset?.set;
  if (!path) return false;
  const [obj, key] = path.split('.');
  (obj === 'prefs' ? prefs : state[obj])[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (obj === 'prefs') save('kt.prefs', prefs);
  return path;
}
document.addEventListener('change', async e => {
  if (e.target.dataset.actFile) {
    try { await restore(e.target.files[0]); } catch (err) { toast(err.message); }
    return render();
  }
  if (setValue(e) && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') {
    const { set } = e.target.dataset;
    render();
    document.querySelector(`[data-set="${set}"]`)?.focus();
  }
});
document.addEventListener('input', e => {
  const path = setValue(e);
  if (path === 'add.text') $('read').innerHTML = readNote(state.add.text ? parsePasted(state.add.text) : null);
  if (path === 'seats.q') {
    const at = e.target.selectionStart;
    render();
    const box = document.querySelector('[data-set="seats.q"]');
    box.focus(); box.setSelectionRange(at, at);
  }
});
document.addEventListener('pointermove', hover);
document.addEventListener('pointerdown', hover);
addEventListener('resize', () => { if (document.querySelector('.chart')) render(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
start();
