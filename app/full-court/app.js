import { MOVES, byId, SPORTS, skillsFor } from './moves.js';
import { LEVELS, STAGES, POINTS, STREAK_BONUS, WEEK_BONUS, MAX_TIMEOUTS, BALLS, BADGES, dayKey, addDays, weekStart,
  startOf, planOn, target, gateFor, fresh, isDone, replay, finish, undo, tryGate, restore } from './game.js';
import { animate, still, ballSvg } from './figure.js';
import { openCamera } from './camera.js';
import { RULES } from './coach.js';

const $ = id => document.getElementById(id), main = $('main'), KEY = 'full-court';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nf = n => n.toLocaleString();
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

let state = fresh(), voice = true, find = '', sport = 'All', skill = 'All';
try { state = restore(localStorage.getItem(KEY)) || state; voice = localStorage.getItem(KEY + '-voice') !== 'off'; } catch { /* private mode: play without saving */ }
if (!Object.keys(state.days).length) { try { state.setup = localStorage.getItem(KEY + '-setup') === 'done'; } catch { /* as above */ } }
/** Remember which day the plans count from. */
function begin(old) {
  if (state.start) return;
  // Someone who set up earlier but hasn't finished anything has already seen the first workout.
  state.start = old && !Object.keys(state.days).length ? addDays(dayKey(), -1) : startOf(state);
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); if (state.setup) localStorage.setItem(KEY + '-setup', 'done'); } catch { /* as above */ } }
begin(state.setup); save();
const ball = () => BALLS.find(b => b.id === state.ball) || BALLS[0];
const ballIcon = b => `<svg viewBox="-11 -11 22 22" aria-hidden="true">${ballSvg(0, 0, 10, b)}</svg>`;
const speak = text => { if (!voice || !('speechSynthesis' in window)) return; speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); };
const amount = it => { const m = byId[it.id]; return `${it.sets > 1 ? it.sets + ' × ' : ''}${it.target} ${m.unit === 'secs' ? 'seconds' : m.score ? 'shots' : 'reps'}${m.note ? ', ' + m.note : ''}`; };

// ---- the court: 30 workouts from one hoop to the other ----
const SPOTS = [[62, 165], [118, 78], [222, 92], [250, 226], [392, 246], [430, 92], [578, 165]];
function place(n) {
  let from = 0;
  for (let i = 0; i < STAGES.length; i++) {
    const to = STAGES[i].at;
    if (n <= to) {
      const t = (n - from) / (to - from), p = [SPOTS[Math.max(0, i - 1)], SPOTS[i], SPOTS[i + 1], SPOTS[Math.min(6, i + 2)]];
      return [0, 1].map(k => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3));
    }
    from = to;
  }
}
const LABEL = [[118, 44], [226, 58], [250, 268], [400, 288], [430, 58], [570, 132]];
function court(r) {
  const half = `<rect x="22" y="112" width="112" height="106" fill="var(--key)"/><path d="M22 112H134V218H22M134 129a36 36 0 0 1 0 72M22 26H70A150 150 0 0 1 70 304H22" /><path d="M38 150v30"/><circle cx="48" cy="165" r="8" stroke="var(--ball)"/>`;
  const dots = Array.from({ length: 30 }, (_, i) => i + 1).filter(n => !STAGES.some(s => s.at === n)).map(n => { const [x, y] = place(n); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${n <= r.spot ? 'var(--ball)' : '#ffffffa6'}"/>`; }).join('');
  const marks = STAGES.map((s, i) => { const [x, y] = SPOTS[i + 1], won = i < r.stage, next = i === r.stage; return `<circle cx="${x}" cy="${y}" r="17" fill="${won ? 'var(--ball)' : 'var(--court)'}" stroke="#fff" stroke-width="4"/>${won ? `<path d="M${x - 7} ${y}l5 6 9-11" fill="none" stroke="#2b1200" stroke-width="4"/>` : `<path d="M${x - 6} ${y - 1}h12v9h-12zM${x - 4} ${y - 1}v-3a4 4 0 0 1 8 0v3" fill="${next && r.gateOpen ? 'var(--ball)' : '#fff'}" stroke="${next && r.gateOpen ? 'var(--ball)' : '#fff'}" stroke-width="2"/>`}<text x="${LABEL[i][0]}" y="${LABEL[i][1]}" text-anchor="middle">${s.name}</text>`; }).join('');
  const [bx, by] = place(r.spot);
  return `<svg class="map" viewBox="0 0 640 330" role="img" aria-label="Court map. ${r.stage} of 6 milestones passed, ${plural(r.workouts, 'workout')} finished."><g fill="none" stroke="#ffffff99" stroke-width="3"><rect x="22" y="14" width="596" height="302"/><path d="M320 14V316"/><circle cx="320" cy="165" r="42"/>${half}<g transform="matrix(-1 0 0 1 640 0)">${half}</g></g>${dots}${marks}${ballSvg(bx, by - (r.spot ? 20 : 0), 17, ball())}</svg>`;
}
const arena = r => `<section class="arena">${court(r)}
  <div class="stats"><div><span class="num">${r.streak}</span>day streak</div><div><span class="num">${nf(r.points)}</span>points</div><div><span class="num">${r.timeouts} of ${MAX_TIMEOUTS}</span>timeouts left</div></div>
  <div class="bar"><i style="width:${Math.round((r.points - r.level.from) / (r.level.to - r.level.from) * 100)}%"></i></div>
  <div class="lvl"><span>Level ${r.level.n}</span><span>${nf(r.level.to - r.points)} points to level ${r.level.n + 1}</span></div></section>`;

function gateCard(r) {
  if (!r.gateOpen) return '';
  const g = gateFor(r.stage, state), tries = state.tries[r.stage] || [];
  return `<section class="gate"><h2>${STAGES[r.stage].name} challenge</h2><p><b>${g.ask}</b> Pass it to move up the court and earn ${nf(POINTS.gate * (r.stage + 1))} points.${tries.length ? ` Your best so far: ${Math.max(...tries)}.` : ''}</p><button type="button" data-gate>Take the challenge</button></section>`;
}
const setupCard = () => `<section class="setup"><h2>Set up your challenge</h2>
  <div><p>How active are you?</p><div class="seg">${LEVELS.map((l, i) => `<button type="button" data-level="${i}" aria-pressed="${state.level === i}">${l.name}</button>`).join('')}</div><p class="small">${LEVELS[state.level].about}</p></div>
  <div><p>Do you have a hoop?</p><div class="seg"><button type="button" data-hoop="1" aria-pressed="${state.hoop}">Yes</button><button type="button" data-hoop="" aria-pressed="${!state.hoop}">No, just a ball</button></div></div>
  <button type="button" class="go" data-ready>Lock it in</button></section>`;

// ---- the week: tap a day to look at it ----
let picked = null, week = 0; // picked: a day other than today. week: 0 is this week, -1 last week
const longDay = k => new Date(k + 'T12:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
function weekCard(r, key) {
  const mon = addDays(weekStart(key), week * 7), first = [state.start, ...Object.keys(state.days)].sort()[0];
  const cells = 'MTWTFSS'.split('').map((l, i) => {
    const k = addDays(mon, i), ok = isDone(state.days[k]), t = r.used.includes(k), some = state.days[k];
    const label = `${longDay(k)}${k === key ? ', today' : ''}${ok ? ', worked out' : t ? ', timeout used' : some ? ', started' : ''}`;
    return `<button type="button" data-day="${k}" aria-pressed="${k === (picked || key)}" aria-label="${label}">${l}<i class="${ok ? 'on' : t ? 'off' : ''}${k === key ? ' now' : ''}">${ok ? '✓' : t ? 'T' : +k.slice(8)}</i></button>`;
  }).join('');
  const name = week === 0 ? 'This week' : week === 1 ? 'Next week' : week === -1 ? 'Last week' : `Week of ${new Date(mon + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}`;
  return `<section><div class="head weekhead"><h2>${name}</h2><div><button type="button" data-week="-1" aria-label="Week before" ${mon <= first ? 'disabled' : ''}>‹</button><button type="button" data-week="1" aria-label="Week after" ${week >= 1 ? 'disabled' : ''}>›</button></div></div><div class="week">${cells}</div></section>`;
}
function otherDay(r, key) {
  const k = picked, day = state.days[k], past = k < key, began = day && Object.keys(day.done).length;
  const back = '<button type="button" data-day="today" style="margin-top:14px">Back to today</button>';
  const practise = it => { const m = byId[it.id], d = past && day?.done[it.id]; return `<li><button type="button" class="item${d ? ' done' : ''}" data-move="${m.id}" data-ctx="extra">${still(m.id, '', ball())}<div><b>${m.name}</b><span>${amount(it)}${Number.isFinite(d?.score) ? `. Made ${d.score}` : ''}</span></div><em>${past ? (d ? 'Done' : 'Missed') : 'See how'}</em></button></li>`; };
  const list = p => `<ul class="plan">${p.items.map(practise).join('')}</ul>`;
  const extras = Object.keys(day?.extra || {}).map(id => byId[id].name);
  let title = longDay(k), note, body = '';
  if (!past) { const p = planOn(state, k); note = `Coming up: ${p.focus.toLowerCase()}. You can finish it on the day. Tap a drill to see how it’s done.`; body = list(p); }
  else if (began) { note = isDone(day) ? `Workout finished, ${nf(r.byDay[k].points)} points.` : `You finished ${Object.keys(day.done).length} of ${day.plan.items.length}, so this day didn’t count toward your streak.`; body = list(day.plan); }
  else note = k < state.start ? 'This was before you started.' : r.used.includes(k) ? 'You missed this day, and a timeout kept your streak alive.' : 'No workout this day.';
  if (extras.length) note += ` Extra practice: ${extras.join(', ')}.`;
  return `<section><div class="head"><h2>${title}</h2></div><p style="margin-bottom:12px">${note}</p>${body}${back}</section>`;
}

function today() {
  const r = replay(state), key = dayKey(), day = state.days[key];
  if (picked === key) picked = null;
  const plan = planOn(state, key), done = day?.done || {};
  const finished = isDone(day), left = plan.items.filter(it => !done[it.id]).length;
  const nextStreak = Object.keys(STREAK_BONUS).map(Number).find(n => n > r.streak);
  const line = finished ? `Done for today. Come back tomorrow to make it ${r.streak + 1} in a row.`
    : r.pending ? `You missed ${plural(r.pending, 'day')}. Finish today and ${r.pending === 1 ? 'a timeout keeps' : 'timeouts keep'} your ${r.streak}-day streak alive.`
    : r.streak ? `Finish all ${plan.items.length} to make it ${r.streak + 1} days in a row.` : `Finish all ${plan.items.length} to start a streak.`;
  const row = it => {
    const m = byId[it.id], must = m.kind === 'Basketball', d = done[it.id];
    return `<li><button type="button" class="item${must ? ' must' : ''}${d ? ' done' : ''}" data-move="${m.id}" data-ctx="plan">${still(m.id, '', ball())}<div>${must ? '<span>Must do: basketball challenge</span>' : ''}<b>${m.name}</b><span>${amount(it)}</span></div><em>${d ? 'Done' : `+${must ? POINTS.basketball : POINTS.exercise}`}</em></button></li>`;
  };
  main.innerHTML = arena(r) + `<div class="wrap">${state.setup ? '' : setupCard()}${gateCard(r)}${weekCard(r, key)}<div class="two">${picked ? otherDay(r, key) : `<section><div class="head"><h2>${finished ? 'Workout finished' : `Today: ${plan.focus.toLowerCase()}`}</h2><span>${finished ? `${nf(r.byDay[key].points)} points today` : `${left} to go`}</span></div>
    <p style="margin-bottom:12px">${line}</p><ul class="plan">${plan.items.map(row).join('')}</ul></section>`}
    <section><div class="head"><h2>Bonuses</h2><span>${plural(r.week, 'day')} this week</span></div>
      <div class="steps">${Object.entries(WEEK_BONUS).map(([n, p]) => `<div><span>${n} days this week</span><span class="${r.week >= n ? 'hit' : ''}">${r.week >= n ? 'Earned' : `+${p}`}</span></div>`).join('')}
      ${nextStreak ? `<div><span>${nextStreak} days in a row</span><span>+${nf(STREAK_BONUS[nextStreak])}</span></div>` : ''}</div></section></div></div>`;
}

function season() {
  const r = replay(state);
  main.innerHTML = arena(r) + `<div class="wrap">${gateCard(r)}<section><div class="head"><h2>Six milestones to the title</h2></div>
    <p>Workouts move your ball up the court. At each milestone you must pass a basketball challenge before you can go on.</p>
    <ol class="stages">${STAGES.map((s, i) => { const g = gateFor(i, state), won = i < r.stage, open = i === r.stage && r.gateOpen, left = s.at - r.workouts;
      return `<li><span class="num${won ? ' on' : ''}">${won ? '✓' : i + 1}</span><h3>${s.name}</h3><div><p>${g.ask}</p>${won ? `<p class="small">Passed ${new Date(state.gates[i] + 'T12:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}. Earned ${nf(POINTS.gate * (i + 1))} points.</p>`
        : `<div class="meter"><i style="width:${Math.min(100, r.workouts / s.at * 100)}%"></i></div><p class="small">${open ? 'Open now' : left > 0 ? `${plural(left, 'more workout')} to open it` : `Pass ${STAGES[r.stage].name} first`}. Worth ${nf(POINTS.gate * (i + 1))} points.</p>`}</div></li>`; }).join('')}</ol>
    ${r.stage === 6 ? '<p><b>You won the season.</b> Workouts keep coming, and your streak keeps counting.</p>' : ''}</section></div>`;
}

const chips = (name, list, now) => list.map(k => `<button type="button" data-${name}="${k}" aria-pressed="${k === now}">${k}</button>`).join('');
function library() {
  const skills = ['All', ...skillsFor(sport)];
  if (!skills.includes(skill)) skill = 'All';
  $('sports').innerHTML = chips('sport', ['All', ...SPORTS], sport); $('skills').innerHTML = chips('skill', skills, skill);
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = MOVES.filter(m => (sport === 'All' || m.sport === sport) && (skill === 'All' || m.skill === skill))
    .filter(m => { const text = `${m.name} ${m.why} ${m.sport} ${m.skill}`.toLowerCase(); return words.every(w => text.includes(w)); });
  $('found').textContent = list.length === 1 ? '1 drill' : `${list.length} drills`;
  $('lib').innerHTML = list.map(m => `<button type="button" data-move="${m.id}" data-ctx="extra">${still(m.id, '', ball())}<b>${m.name}</b><span>${m.sport}, ${m.skill.toLowerCase()}</span>${m.coach ? `<span>${RULES[m.id].kind === 'tips' ? 'Camera tips' : 'Camera coach'}</span>` : ''}</button>`).join('')
    || '<p>No drills match that. Try another skill, or clear the search.</p>';
}
function learn() {
  main.innerHTML = `<div class="wrap"><section><div class="head"><h2>Drill library</h2><span>${MOVES.length} drills, ${MOVES.length * 2} videos</span></div>
    <p style="margin-bottom:14px">Practise any of these for ${POINTS.extra} extra points each, up to 3 a day. Your daily workout stays the same.</p>
    <div class="find"><input id="find" type="search" placeholder="Search drills" aria-label="Search drills" value="${esc(find)}">
      <div><b id="sport-label">Sport</b><div class="chips" id="sports" role="group" aria-labelledby="sport-label"></div></div>
      <div><b id="skill-label">Skill</b><div class="chips" id="skills" role="group" aria-labelledby="skill-label"></div></div></div>
    <p id="found" role="status" style="margin-bottom:10px;font-weight:700"></p><div class="lib" id="lib"></div></section></div>`;
  $('find').oninput = e => { find = e.target.value; library(); };
  library();
}

function rewards() {
  const r = replay(state), key = dayKey(), first = addDays(weekStart(key), -21);
  const cal = Array.from({ length: 28 }, (_, i) => addDays(first, i)).map(k => { const ok = isDone(state.days[k]), t = r.used.includes(k); return `<i class="${ok ? 'on' : t ? 'off' : ''}${k === key ? ' now' : ''}">${t ? 'T' : +k.slice(8)}</i>`; }).join('');
  main.innerHTML = `<div class="wrap"><div class="two"><section><div class="head"><h2>${r.streak ? `${plural(r.streak, 'day')} in a row` : 'Start a streak'}</h2><span>Best: ${r.best}</span></div>
      <div class="cal">${'MTWTFSS'.split('').map(d => `<b>${d}</b>`).join('')}${cal}</div>
      <p class="small" style="margin-top:12px">Every day in a row adds 5% to your workout points, up to 50%. A timeout (T) covers one missed day. You get one to start and another every 7 days in a row, and can hold ${MAX_TIMEOUTS}.</p></section>
    <section><h2>Streak prizes</h2><p class="small" style="margin:6px 0 10px">Add a real prize for each one, such as “new socks” or “pick the movie”.</p>
      ${Object.entries(STREAK_BONUS).slice(0, 5).map(([n, p]) => `<div class="prize"><label for="prize-${n}"><b>${n} days</b>, +${nf(p)} points${r.best >= n ? '. <b>Earned</b>' : ''}</label><input type="text" id="prize-${n}" data-prize="${n}" maxlength="80" placeholder="Your prize" value="${esc(state.prizes[n] || '')}"></div>`).join('')}</section></div>
    <section><div class="head"><h2>Ball rack</h2><span>${BALLS.filter(b => b.ok(r)).length} of ${BALLS.length}</span></div><div class="balls">${BALLS.map(b => `<button type="button" data-ball="${b.id}" aria-pressed="${state.ball === b.id}" ${b.ok(r) ? '' : 'disabled'}>${ballIcon(b)}${b.name}<span class="small">${b.ok(r) ? (state.ball === b.id ? 'In play' : 'Tap to use') : b.how}</span></button>`).join('')}</div></section>
    <section><div class="head"><h2>Badges</h2><span>${BADGES.filter(b => b.of(r) >= b.at).length} of ${BADGES.length}</span></div><div class="badges">${BADGES.map(b => { const v = Math.min(b.of(r), b.at); return `<div class="${v >= b.at ? 'got' : ''}"><b>${b.name}</b><p class="small">${b.how}</p>${v < b.at ? `<div class="meter"><i style="width:${v / b.at * 100}%"></i></div>` : ''}</div>`; }).join('')}</div></section></div>`;
  main.querySelectorAll('[data-prize]').forEach(i => { i.onchange = () => { state.prizes[i.dataset.prize] = i.value.trim(); save(); }; });
}

const VIEWS = { today, season, learn, rewards };
function render(focus) {
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
  document.querySelectorAll('nav a').forEach(a => { if (a.hash === '#' + name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  VIEWS[name]();
  if (focus) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
}
addEventListener('hashchange', () => render(true));

main.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset, again = sel => { save(); render(); main.querySelector(sel)?.focus({ preventScroll: true }); };
  if (d.move) openPlayer(d.move, d.ctx);
  else if (d.day) { if (d.day === 'today') { picked = null; week = 0; } else picked = d.day; render(); main.querySelector(`[data-day="${picked || dayKey()}"]`)?.focus({ preventScroll: true }); }
  else if (d.week) { week += +d.week; render(); (main.querySelector(`[data-week="${d.week}"]:enabled`) || main.querySelector('[data-week]:enabled'))?.focus({ preventScroll: true }); }
  else if ('gate' in d) openPlayer(gateFor(replay(state).stage, state).move, 'gate');
  else if (d.level) { state.level = +d.level; again(`[data-level="${d.level}"]`); }
  else if ('hoop' in d) { state.hoop = !!d.hoop; again(`[data-hoop="${d.hoop}"]`); }
  else if ('ready' in d) { state.setup = true; save(); render(); }
  else if (d.sport || d.skill) {
    const row = d.sport ? 'sport' : 'skill', x = $('skills').scrollLeft;
    if (d.sport) sport = d.sport; else skill = d.skill;
    library();
    if (d.skill) $('skills').scrollLeft = x; // keep the row where it was
    main.querySelector(`[data-${row}="${d[row]}"]`).focus({ preventScroll: true });
  }
  else if (d.ball) { state.ball = d.ball; again(`[data-ball="${d.ball}"]`); }
});

// ---- doing a move ----
const player = $('player');
let run = null, lock = null;
const pic = name => player.querySelector(name);

function openPlayer(id, ctx) {
  const m = byId[id], r = replay(state), day = state.days[dayKey()];
  const plan = planOn(state, dayKey());
  const gate = ctx === 'gate' ? gateFor(r.stage, state) : null;
  const it = ctx === 'plan' ? plan.items.find(x => x.id === id) : { id, sets: m.note?.startsWith('one set each') ? 2 : 1, target: target(id, state.level, r.stage) };
  const already = ctx === 'gate' ? null : day?.done[id] || day?.extra?.[id];
  run = { day: dayKey(), m, ctx, it, gate, sets: 0, cam: null, usedCam: false, timer: 0, best: 0 };
  const shots = gate ? gate.of || gate.need * 2 : it.sets * it.target;
  const asks = !!gate || m.score;
  player.innerHTML = `<div class="top"><h2 id="player-title">${gate ? `${STAGES[r.stage].name} challenge` : m.name}</h2><button type="button" class="plain" data-act="close">Close</button></div>
    <div class="stage" id="stage"></div>
    <div class="in"><div class="seg" id="tabs"><button type="button" data-show="demo" aria-pressed="true">Demo</button><button type="button" data-show="0" aria-pressed="false">Video 1</button><button type="button" data-show="1" aria-pressed="false">Video 2</button>${m.coach ? '<button type="button" data-show="cam" aria-pressed="false">Camera ' + (RULES[m.id].kind === 'tips' ? 'tips' : 'coach') + '</button>' : ''}</div>
    <div class="do"><h3>${gate ? gate.ask : amount(it)}</h3><div id="work"></div></div>
    <div class="cols"><section><h3>How to do it</h3><ol>${m.steps.map(s => `<li>${s}</li>`).join('')}</ol></section><section><h3>Common mistakes</h3><ul>${m.fixes.map(s => `<li>${s}</li>`).join('')}</ul><h3 style="margin-top:16px">Why it helps</h3><p>${m.why}</p></section></div></div>`;
  const work = $('work');
  if (already) work.innerHTML = `<p>Done today${Number.isFinite(already.score) ? `: ${already.score} made` : ''}.</p><button type="button" data-act="undo">Undo</button>`;
  else {
    const timed = gate ? gate.secs : m.unit === 'secs' && it.target;
    work.innerHTML = `<div style="display:grid;gap:14px">${timed ? `<div class="clock num" id="clock" role="timer">${clock(timed)}</div><button type="button" class="go" data-act="timer" id="timer">${gate ? 'Start the clock' : `Start set 1${it.sets > 1 ? ` of ${it.sets}` : ''}`}</button>` : ''}
      ${gate ? '' : `<div class="sets">${Array.from({ length: it.sets }, (_, i) => `<button type="button" data-set="${i}" aria-pressed="false">Set ${i + 1}</button>`).join('')}</div><p class="small" id="hint">Tap a set when you finish it.</p>`}
      ${asks ? `<div><label for="score">${gate ? 'How many did you get?' : m.unit === 'secs' ? 'How many did you make?' : `How many of ${shots} went in?`}</label><div class="stepper"><button type="button" data-step="-1" aria-label="One less">−</button><input id="score" type="number" inputmode="numeric" min="0" ${gate?.of || !gate && m.unit === 'reps' ? `max="${shots}"` : 'max="500"'} value="0"><button type="button" data-step="1" aria-label="One more">+</button></div></div>` : ''}
      <button type="button" class="go" data-act="finish" id="finish" ${gate ? '' : 'disabled'}>${gate ? 'Submit result' : ctx === 'plan' ? `Finish and earn ${m.kind === 'Basketball' ? POINTS.basketball : POINTS.exercise} points` : `Finish and earn ${POINTS.extra} points`}</button><p id="result" role="status"></p></div>`;
  }
  show('demo');
  player.showModal(); player.scrollTop = 0;
}
const clock = s => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);

function show(what) {
  stopCam(); offVideo();
  const stage = $('stage'), m = run.m;
  $('tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.show === what));
  stage.className = 'stage'; stage.innerHTML = '';
  if (what === 'demo') return animate(stage, m.id, m.name, ball());
  if (what === 'cam') return camIntro();
  playVideo(stage, m, what);
}

/**
 * A how-to video, made for kids to use without ending up on YouTube. The sandbox has no allow-popups or allow-top-navigation,
 * so links inside the player can't open YouTube. When the video ends the player is taken away, before it can suggest others.
 */
const TUBE = 'https://www.youtube-nocookie.com';
let offVideo = () => {};
function playVideo(stage, m, what) {
  offVideo();
  const say = (text, again) => { offVideo(); if (stage.isConnected) stage.innerHTML = `<div class="away"><p role="status">${text}</p><div class="seg">${again ? `<button type="button" class="go" data-show="${what}">${again}</button>` : ''}<button type="button" data-show="demo">See the demo</button></div></div>`; };
  if (!navigator.onLine) return say('Videos need an internet connection. The demo works offline.', 'Try again');
  stage.innerHTML = `<iframe src="${TUBE}/embed/${m.videos[+what]}?playsinline=1&rel=0&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(location.origin)}" title="${esc(m.name)} how-to video" sandbox="allow-scripts allow-same-origin" allow="autoplay; encrypted-media; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  const frame = stage.firstChild, send = o => frame.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), TUBE);
  let hello = 0;
  const heard = e => {
    if (e.origin !== TUBE || e.source !== frame.contentWindow) return;
    let d; try { d = JSON.parse(e.data); } catch { return; }
    if (hello) { clearInterval(hello); hello = 0; for (const x of ['onStateChange', 'onError']) send({ event: 'command', func: 'addEventListener', args: [x] }); }
    if ((d.event === 'onStateChange' ? d.info : d.info?.playerState) === 0) say('That’s the end of the video. Your turn.', 'Watch again');
    else if (d.event === 'onError') say('This video won’t play right now. Try the other one, or use the demo.');
  };
  // Some places this app can be shown in don't allow YouTube inside the page.
  const blocked = e => { if (/youtube/.test(e.blockedURI)) say('Videos can’t play in this copy of the app. Use the demo and the steps below.'); };
  offVideo = () => { clearInterval(hello); removeEventListener('message', heard); document.removeEventListener('securitypolicyviolation', blocked); offVideo = () => {}; };
  addEventListener('message', heard); document.addEventListener('securitypolicyviolation', blocked);
  frame.onload = () => { clearInterval(hello); hello = setInterval(() => send({ event: 'listening' }), 250); };
}

// ---- camera coach ----
function stopCam() { run?.cam?.stop(); if (run) { run.cam = null; run.camTicket = (run.camTicket || 0) + 1; if (run.clipUrl) { URL.revokeObjectURL(run.clipUrl); run.clipUrl = null; } } }
function camIntro(note = '') {
  $('stage').innerHTML = `<div class="away">${note ? `<p role="alert"><b>${note}</b></p>` : ''}<p>${run.m.side} ${{ reps: 'It counts your reps and gives form tips.', hold: 'The clock runs only while your form is right.', tips: 'It gives form tips. It can’t count this one, so tap each set yourself. Record a clip to check it in slow motion.' }[RULES[run.m.id].kind]} The picture stays on this device.</p><div class="seg"><button type="button" class="go" data-cam="user">Front camera</button><button type="button" data-cam="environment">Back camera</button></div></div>`;
}
async function startCam(facing) {
  stopCam();
  if (run.timer) timer();
  const mine = run, ticket = mine.camTicket, stage = $('stage');
  stage.classList.add('big');
  stage.innerHTML = `<div class="cam${facing === 'user' ? ' flip' : ''}"><video class="live"></video><canvas></canvas><div class="count num"></div><div class="cue" role="status">Starting the camera…</div></div>`;
  const cue = stage.querySelector('.cue'), count = stage.querySelector('.count');
  let said = 0, last = '';
  const tell = (text, now, loud) => { if (text === last && now - said < 4000) return; if (now - said < (loud ? 0 : 1500)) return; last = text; said = now; speak(text); };
  try {
    const cam = await openCamera({
      move: mine.m.id, video: stage.querySelector('video'), canvas: stage.querySelector('canvas'), facing,
      progress: p => { if (cue.isConnected) cue.textContent = `Getting the coach ready, ${p}%`; },
      onFrame(rep, type) {
        const n = type === 'hold' ? rep.seconds : rep.count, now = performance.now(), goal = mine.it.target;
        const shown = type === 'tips' ? '' : type === 'hold' ? clock(n) : String(n);
        if (type === 'tips' && rep.seen && rep.good) mine.usedCam = true;
        if (count.textContent !== shown) count.textContent = shown;
        if (rep.cue) { cue.textContent = rep.cue; cue.dataset.at = now; tell(rep.cue, now); }
        else if (now - (cue.dataset.at || 0) > 2500) cue.textContent = type === 'tips' ? (rep.good ? 'Looking good' : 'I’m watching your form') : type === 'hold' ? (rep.good ? 'Good. Hold it there' : 'Get into position') : n ? 'Looking good' : 'I can see you. Go when ready';
        if (rep.rep && !rep.cue) tell(String(n), now, true);
        if (n > mine.best) mine.usedCam = true;
        mine.best = Math.max(mine.best, n);
        if (type !== 'tips' && !mine.gate && n >= goal * (mine.camSets || 0) + goal && mine.sets < mine.it.sets) { mine.camSets = (mine.camSets || 0) + 1; markSet(mine.sets, true); cue.textContent = 'Set done'; cue.dataset.at = now; tell('Set done', now, true); }
      },
    });
    if (run !== mine || mine.camTicket !== ticket) return cam.stop();
    mine.cam = cam; wake();
    cue.textContent = 'Step back so I can see all of you';
    const bar = document.createElement('div'); bar.style.cssText = 'position:absolute;top:10px;right:10px;display:grid;gap:8px'; bar.id = 'cambar';
    bar.innerHTML = `${cam.canRecord ? '<button type="button" data-act="clip">Record a clip</button>' : ''}<button type="button" data-show="demo">Stop camera</button>`;
    stage.append(bar);
  } catch (e) {
    if (run !== mine || mine.camTicket !== ticket) return;
    stage.className = 'stage';
    camIntro(e.name === 'NotAllowedError' ? 'The camera is turned off for this page. Allow it in your browser settings, or carry on without it.' : e.name === 'NotFoundError' ? 'No camera was found here. You can carry on without it.' : 'The camera coach couldn’t start. Check your connection and try again, or carry on without it.');
  }
}
async function clip(button) {
  const cam = run.cam, mine = run; if (!cam) return;
  if (button.dataset.on) {
    const blob = await cam.stopClip(); if (run !== mine || !blob) return;
    stopCam();
    const stage = $('stage'), url = mine.clipUrl = URL.createObjectURL(blob);
    stage.innerHTML = `<div class="cam"><video controls playsinline loop src="${url}"></video></div><div id="cambar" style="position:absolute;top:10px;right:10px;display:grid;gap:8px"><button type="button" data-act="slow" aria-pressed="false">Slow motion</button><button type="button" data-show="cam">Back to camera</button></div>`;
    const v = stage.querySelector('video'); v.play().catch(() => {});
  } else { cam.startClip(); button.dataset.on = 1; button.textContent = 'Stop and watch it'; }
}
async function wake() { try { lock ||= await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } catch { /* the screen may dim */ } }

// ---- sets, clock, finishing ----
function markSet(i, on) {
  const b = pic(`[data-set="${i}"]`); if (!b) return;
  b.setAttribute('aria-pressed', on);
  const all = [...player.querySelectorAll('[data-set]')]; run.sets = all.filter(x => x.getAttribute('aria-pressed') === 'true').length;
  $('finish').disabled = run.sets < all.length;
  $('hint').textContent = run.sets < all.length ? (run.sets ? `${run.sets} of ${all.length} sets done. Rest up to a minute, then go again.` : 'Tap a set when you finish it.') : 'All sets done.';
  const t = $('timer'); if (t) { t.disabled = run.sets >= all.length; t.textContent = t.disabled ? 'All sets done' : `Start set ${run.sets + 1} of ${all.length}`; }
}
function stopTimer() { clearInterval(run?.timer); if (run) run.timer = 0; }
function timer() {
  const secs = run.gate ? run.gate.secs : run.it.target, face = $('clock'), b = $('timer'), mine = run;
  const reset = () => { face.textContent = clock(secs); b.textContent = run.gate ? 'Start the clock' : `Start set ${run.sets + 1}`; };
  if (run.timer) { stopTimer(); return reset(); }
  if (run.cam) show('demo'); // the clock and the camera must not both count the same hold
  wake();
  const go = Date.now() + 3000, end = go + secs * 1000; let was = null;
  b.textContent = 'Stop';
  const tick = () => {
    if (run !== mine) return clearInterval(mine.timer);
    const now = Date.now(), lead = now < go, n = Math.max(0, Math.ceil(((lead ? go : end) - now) / 1000));
    if (n === was && now < end) return;
    if (lead) { face.textContent = `Ready ${n}`; if (n !== was) speak(String(n)); } else {
      face.textContent = clock(n);
      if (was !== null && n === secs) speak('Go');
      if (n <= 3 && n > 0) speak(String(n));
    }
    was = n;
    if (now >= end) {
      stopTimer(); speak('Time'); navigator.vibrate?.(300);
      if (mine.gate) { b.textContent = 'Start the clock again'; $('score').focus(); } else {
        const next = [...player.querySelectorAll('[data-set]')].findIndex(x => x.getAttribute('aria-pressed') !== 'true');
        if (next >= 0) markSet(next, true);
        if (mine.sets < mine.it.sets) face.textContent = clock(secs);
      }
    }
  };
  tick(); run.timer = setInterval(tick, 100);
}
const scoreValue = () => { const i = $('score'); return Math.min(+i.max, Math.max(0, Math.round(+i.value) || 0)); };

function done() {
  const { m, ctx, it, gate, usedCam, day } = run, before = replay(state, day); // it counts for the day it was opened, even past midnight
  if (gate) {
    if (run.timer) return;
    const score = scoreValue(), res = tryGate(state, score);
    state = res.state; save();
    if (!res.passed) { $('result').textContent = `${score}. You need ${gate.need}, so ${gate.need - score} more. Practise it and try again.`; render(); return; }
    const after = replay(state), n = after.stage;
    player.close(); render();
    return party(`${STAGES[n - 1].name} passed`, n < 6 ? `Next stop: ${STAGES[n].name}.` : 'You finished the season. That’s the title.', [{ label: 'Milestone challenge', pts: POINTS.gate * n }], before, after);
  }
  const result = {};
  if (m.score) { result.score = scoreValue(); result.of = it.sets * it.target; }
  if (usedCam) result.cam = true;
  state = finish(state, m.id, result, day); save();
  const after = replay(state, day);
  player.close(); render();
  if (ctx === 'plan' && !before.doneToday && after.doneToday) {
    const prize = STREAK_BONUS[after.streak] && state.prizes[after.streak];
    party(after.streak > 1 ? `${after.streak} days in a row` : 'Workout finished', prize ? `You earned your prize: ${prize}` : after.gateOpen && !before.gateOpen ? `The ${STAGES[after.stage].name} challenge is open.` : 'See you tomorrow.', after.byDay[day].rows, before, after);
  }
}
function party(title, text, rows, before, after) {
  const fresh = [...BALLS.filter(b => b.ok(after) && !b.ok(before)).map(b => `New ball: ${b.name}`), ...BADGES.filter(b => b.of(after) >= b.at && b.of(before) < b.at).map(b => `New badge: ${b.name}`), ...(after.level.n > before.level.n ? [`Level ${after.level.n}`] : [])];
  $('party').innerHTML = `<div class="pic" style="padding:0">${ballIcon(ball())}</div><div><h2 id="party-title">${esc(title)}</h2><p>${esc(text)}</p><p><span class="num">+${nf(rows.reduce((t, x) => t + x.pts, 0))}</span> points</p>
    <div class="tally">${rows.map(x => `<div><span>${esc(x.label)}</span><b>${x.pts ? '+' + nf(x.pts) : 'Saved'}</b></div>`).join('')}${fresh.map(x => `<div><b>${esc(x)}</b></div>`).join('')}</div><button type="button" class="go" id="party-ok">Keep going</button></div>`;
  $('party').showModal(); $('party-ok').onclick = () => $('party').close(); speak(title);
}

player.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.show) show(d.show);
  else if (d.cam) startCam(d.cam);
  else if (d.set) markSet(+d.set, b.getAttribute('aria-pressed') !== 'true');
  else if (d.step) { const i = $('score'); i.value = Math.min(+i.max, Math.max(0, (+i.value || 0) + +d.step)); }
  else if (d.act === 'close') player.close();
  else if (d.act === 'timer') timer();
  else if (d.act === 'finish') done();
  else if (d.act === 'clip') clip(b);
  else if (d.act === 'slow') { const v = pic('video'), slow = b.getAttribute('aria-pressed') !== 'true'; v.playbackRate = slow ? 0.35 : 1; b.setAttribute('aria-pressed', slow); }
  else if (d.act === 'undo') { state = undo(state, run.m.id, run.day); save(); player.close(); render(); }
});
player.addEventListener('close', () => { stopTimer(); stopCam(); offVideo(); run = null; player.innerHTML = ''; lock?.release(); if ('speechSynthesis' in window) speechSynthesis.cancel(); newDay(); });

// ---- settings ----
$('open-settings').onclick = () => {
  $('set-level').innerHTML = '<legend>Your level</legend>' + LEVELS.map((l, i) => `<label class="pick"><input type="radio" name="level" id="level-${i}" value="${i}" ${state.level === i ? 'checked' : ''}><span><b>${l.name}</b>${l.about}</span></label>`).join('');
  $(state.hoop ? 'hoop-yes' : 'hoop-no').checked = true; $('voice').checked = voice; $('backup').value = ''; $('backup-note').textContent = '';
  $('settings').showModal();
};
$('settings').addEventListener('change', e => {
  if (e.target.name === 'level') state.level = +e.target.value;
  else if (e.target.name === 'hoop') state.hoop = !!e.target.value;
  else if (e.target.id === 'voice') { voice = e.target.checked; try { localStorage.setItem(KEY + '-voice', voice ? 'on' : 'off'); } catch { /* not saved */ } return; }
  else return;
  state.setup = true; save(); render();
});
$('copy').onclick = async () => {
  const text = JSON.stringify(state);
  try { await navigator.clipboard.writeText(text); $('backup-note').textContent = 'Copied.'; } catch { $('backup').value = text; $('backup').select(); $('backup-note').textContent = 'Select the text above and copy it.'; }
};
$('restore').onclick = () => {
  const s = restore($('backup').value.trim());
  $('backup-note').textContent = s ? 'Your progress is back.' : 'That isn’t a Full Court backup. Nothing was changed.';
  if (s) { state = s; begin(true); save(); picked = null; week = 0; render(); }
};

// A new day brings a new workout, also when the app was left open overnight. Phones differ in which event they send.
let shownDay = dayKey();
function newDay() {
  if (shownDay === dayKey()) return;
  if (player.open) { if (!(run.timer || run.cam || run.sets)) player.close(); return; } // in the middle of a drill: wait. Closing calls this again
  shownDay = dayKey(); picked = null; week = 0; render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); });
addEventListener('pageshow', newDay); addEventListener('focus', newDay); setInterval(newDay, 20000);
render();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
