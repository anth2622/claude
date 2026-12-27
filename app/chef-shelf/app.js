import { CHEFS, RECIPES } from './recipes.js';
import { ART_FOR, drawDish } from './art.js';
import { DIETS, GROUPS, LEVELS, SORTS, TIMES, countFor, filterRecipes, findTimers, has, missing, prepare, showLine, showAmount, showTime, sortRecipes, total } from './kitchen.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('cs.' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('cs.' + k, JSON.stringify(v)); return true; } catch { return false; } };

const S = {
  q: '', picks: {}, onlySaved: false, sort: 'title', reverse: false, ...load('view', {}),
  pantry: load('pantry', []), saved: load('saved', []), stars: load('stars', {}), notes: load('notes', {}),
  mine: load('mine', []), shop: load('shop', []), draft: load('draft', {}),
};
const embedded = window.self !== window.top;
const cook = { id: '', serves: 0, done: new Set() }; // the recipe that's open
let all = [];
const rebuild = () => { all = [...S.mine, ...RECIPES].map(prepare); };
const uniq = key => [...new Set(all.map(r => r[key]))].sort((a, b) => a.localeCompare(b));
const picture = r => drawDish(r.id, r.art || ART_FOR[r.main] || ART_FOR.Vegetables);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const keepView = () => save('view', { q: S.q, picks: S.picks, onlySaved: S.onlySaved, sort: S.sort, reverse: S.reverse });

let undo = null;
function toast(msg, onUndo) {
  undo = onUndo || null;
  $('#toast').innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-do="undo">Undo</button>' : ''}`;
  $('#toast').className = 'show';
  clearTimeout(toast.t); toast.t = setTimeout(() => { $('#toast').className = ''; }, undo ? 7000 : 3500);
}
// Redraw part of the page without losing keyboard focus.
function draw(el, html) {
  const key = document.activeElement?.dataset?.key, inside = el.contains(document.activeElement);
  el.innerHTML = html;
  if (inside && key) el.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

// ---------- browsing ----------

const NAMES = { course: 'Course', time: 'Time', diet: 'Diet', main: 'Main ingredient', cuisine: 'Cuisine', level: 'Difficulty' };
const choices = g => g === 'diet' ? DIETS : g === 'level' ? LEVELS : g === 'time' ? Object.keys(TIMES)
  : g === 'course' ? ['Breakfast', 'Starter', 'Soup', 'Main', 'Side', 'Dessert'] : uniq(g);
const view = () => ({ q: S.q, picks: S.picks, saved: S.onlySaved ? S.saved : null });
const initials = n => n.replace(/^J\. /, '').split(' ').map(w => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('');
const heart = r => `<button class="heart" data-do="save" data-id="${esc(r.id)}" data-key="save-${esc(r.id)}" aria-pressed="${S.saved.includes(r.id)}" aria-label="Save ${esc(r.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.5 2.8 12.2 2.8 8.7A4.9 4.9 0 0 1 12 6.4a4.9 4.9 0 0 1 9.2 2.3c0 3.5-2.2 6.8-9.2 11.8z"/></svg></button>`;

function drawBrowse() {
  const f = view(), chefs = [...uniq('chef')].sort((a, b) => (b in CHEFS ? 0 : 1) - (a in CHEFS ? 0 : 1) || a.localeCompare(b));
  const picked = g => S.picks[g] || [];
  const box = $('#chefs'), x = box.scrollLeft;
  draw(box, chefs.map(c => `<button data-do="pick" data-group="chef" data-value="${esc(c)}" data-key="chef-${esc(c)}" aria-pressed="${picked('chef').includes(c)}"><i aria-hidden="true">${esc(initials(c))}</i><span>${esc(c)}</span></button>`).join(''));
  box.scrollLeft = x;

  draw($('#pantry'), S.pantry.map(p => `<button data-do="unpantry" data-value="${esc(p)}" aria-label="Remove ${esc(p)}">${esc(p)} <span aria-hidden="true">×</span></button>`).join(''));
  draw($('#filters'), `<fieldset><legend>Saved</legend><button data-do="onlysaved" data-key="onlysaved" aria-pressed="${S.onlySaved}">My saved recipes <small>${S.saved.length}</small></button></fieldset>`
    + Object.keys(NAMES).map(g => `<fieldset><legend>${NAMES[g]}</legend>${choices(g).map(v => {
      const on = picked(g).includes(v), n = countFor(all, f, g, v);
      return `<button data-do="pick" data-group="${g}" data-value="${esc(v)}" data-key="${g}-${esc(v)}" aria-pressed="${on}" ${n || on ? '' : 'disabled'}>${esc(v)} <small>${n}</small></button>`;
    }).join('')}</fieldset>`).join(''));

  const on = GROUPS.flatMap(g => picked(g).map(v => [g, v]));
  const n = on.length + S.onlySaved;
  $('#open-filters').textContent = n ? `Filters (${n} on)` : 'Filters';
  draw($('#active'), n || S.q ? on.map(([g, v]) => `<button data-do="pick" data-group="${g}" data-value="${esc(v)}" aria-label="Remove filter ${esc(v)}">${esc(v)} <span aria-hidden="true">×</span></button>`).join('')
    + (S.onlySaved ? '<button data-do="onlysaved" aria-label="Remove filter saved">Saved <span aria-hidden="true">×</span></button>' : '') + '<button class="plain" data-do="clear">Clear all</button>' : '');

  draw($('#sort'), Object.entries(SORTS).map(([k, [label]]) => `<option value="${k}" ${k === S.sort ? 'selected' : ''}>${label}</option>`).join(''));
  $('#reverse').setAttribute('aria-pressed', S.reverse);

  const list = sortRecipes(filterRecipes(all, f), S.sort, S, S.reverse), one = picked('chef').length === 1 && CHEFS[picked('chef')[0]];
  $('#count').innerHTML = `<strong>${plural(list.length, 'recipe')}</strong>${one ? ` <span>${esc(picked('chef')[0])}: ${esc(one)}</span>` : ''}`;
  draw($('#grid'), list.map(card).join('') || `<div class="empty"><h2>Nothing matches all of that</h2><p>Remove a filter, or clear them and start again.</p><button class="go" data-do="clear">Clear all</button></div>`);
}

function card(r) {
  const need = S.pantry.length ? missing(r, S.pantry) : null, stars = S.stars[r.id];
  return `<article>${heart(r)}<a href="#${esc(r.id)}">${picture(r)}<h2>${esc(r.title)}</h2></a>
    <p class="by">${esc(r.chef)}</p>
    <p class="facts">${showTime(total(r))}, ${LEVELS[r.level - 1].toLowerCase()}, serves ${r.serves}${stars ? `, you gave it ${stars}/5` : ''}</p>
    ${need ? `<p class="need">${need.length ? `<b>Buy ${need.length}:</b> ${esc(need.slice(0, 3).map(i => i.name).join(', '))}${need.length > 3 ? ' and more' : ''}` : '<b>You have everything</b>'}</p>` : ''}</article>`;
}

// ---------- one recipe ----------

function drawRecipe(r) {
  if (cook.id !== r.id) Object.assign(cook, { id: r.id, serves: r.serves, done: new Set() });
  const scale = cook.serves / r.serves, own = S.mine.some(m => m.id === r.id);
  const times = [['Prep', r.prep], ['Cook', r.cook], ['Wait', r.wait]].filter(t => t[1]);
  const tick = (key, html) => `<li class="${cook.done.has(key) ? 'done' : ''}"><button data-do="tick" data-value="${key}" data-key="${key}" aria-pressed="${cook.done.has(key)}" aria-label="Mark done"></button><div>${html}</div></li>`;
  draw($('#page'), `<p><a class="back" href="#recipes">All recipes</a></p>
  <div class="lead"><div class="pic">${picture(r)}${heart(r)}</div><div>
    <h1>${esc(r.title)}</h1>
    <p class="by"><button class="link" data-do="chef" data-value="${esc(r.chef)}">${esc(r.chef)}</button>${CHEFS[r.chef] ? ', ' + esc(CHEFS[r.chef]) : ''}</p>
    ${r.about ? `<p class="about">${esc(r.about)}</p>` : ''}
    <dl>${times.map(([k, v]) => `<div><dt>${k}</dt><dd>${showTime(v)}</dd></div>`).join('')}<div><dt>Level</dt><dd>${LEVELS[r.level - 1]}</dd></div></dl>
    <p class="tags">${[r.cuisine, r.course, ...r.diets].map(esc).join(', ')}</p>
    <div class="stars" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button data-do="star" data-value="${n}" data-key="star${n}" aria-pressed="${n <= (S.stars[r.id] || 0)}" aria-label="${plural(n, 'star')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5L2.500 9.500l6.600-.9z"/></svg></button>`).join('')}</div>
    <div class="row wrap"><button class="go" data-do="shop">Add to shopping list</button><button data-do="copy">Copy recipe</button>${!embedded && 'wakeLock' in navigator ? `<button data-do="awake" aria-pressed="${!!lock}">Keep screen on</button>` : ''}
    ${own ? '<button data-do="edit">Edit</button><button data-do="remove">Delete</button>' : ''}</div>
  </div></div>
  <div class="cook"><section><h2>Ingredients</h2>
    <div class="serves"><button data-do="fewer" data-key="fewer" aria-label="Fewer servings" ${cook.serves <= 1 ? 'disabled' : ''}>−</button><strong>Serves ${cook.serves}</strong><button data-do="more" data-key="more" aria-label="More servings">+</button></div>
    ${scale !== 1 ? `<p class="hint">Amounts are scaled from ${r.serves}. Amounts, pan sizes and times inside the steps aren’t.</p>` : ''}
    <ul class="ticks">${r.items.map((i, n) => tick('i' + n, `<b>${esc(showAmount(i, scale))}</b> ${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ''}${S.pantry.length && has(S.pantry, i) ? '<small class="got">You have this</small>' : ''}`)).join('')}</ul>
  </section><section><h2>Method</h2>
    <ol class="ticks">${r.steps.map((s, n) => tick('s' + n, findTimers(s).map(t => t.secs ? `<button class="time" data-do="timer" data-value="${t.secs}" data-label="${esc(r.title)}" aria-label="Start a timer for ${esc(t.text)}">${esc(t.text)}</button>` : esc(t.text)).join(''))).join('')}</ol>
    <h2><label for="note">My notes</label></h2><textarea id="note" rows="3" placeholder="Less salt next time">${esc(S.notes[r.id] || '')}</textarea>
    ${CHEFS[r.chef] && !own ? `<p><a href="https://www.google.com/search?q=${encodeURIComponent(`${r.chef} ${r.title} recipe`)}" target="_blank" rel="noopener">Look for ${esc(r.chef)}’s own recipe</a></p>` : ''}
  </section></div>`);
}

const asText = (r, scale) => [r.title, `${r.chef}. Serves ${Math.round(r.serves * scale)}.`, '', ...r.items.map(i => '- ' + showLine(i, scale)), '', ...r.steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
async function copy(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Your browser wouldn’t allow copying here'); } }

// ---------- shopping ----------

function drawShopping() {
  const groups = [...new Set(S.shop.map(x => x.from))], left = S.shop.filter(x => !x.got);
  draw($('#page'), `<h1>Shopping list</h1>
  <form id="shop-form" class="row"><input id="shop-in" aria-label="Add an item" placeholder="Add an item" autocomplete="off"><button class="go">Add</button></form>
  ${S.shop.length ? `<div class="row wrap"><button data-do="copylist">Copy list</button><button data-do="cleargot" ${left.length === S.shop.length ? 'disabled' : ''}>Remove ticked</button><button data-do="clearshop">Clear list</button>${embedded ? '' : '<button data-do="compare">Compare prices in Cart Compare</button>'}</div>
  <div class="lists">${groups.map(g => `<section><h2>${esc(g)}</h2><ul class="ticks">${S.shop.map((x, i) => x.from === g ? `<li class="${x.got ? 'done' : ''}"><button data-do="got" data-value="${i}" data-key="got${i}" aria-pressed="${!!x.got}" aria-label="Got ${esc(x.text)}"></button><div>${esc(x.text)}</div></li>` : '').join('')}</ul></section>`).join('')}</div>`
    : '<div class="empty"><h2>Nothing to buy yet</h2><p>Open a recipe and choose “Add to shopping list”. Anything in your kitchen is skipped.</p><a class="go" href="#recipes">Find a recipe</a></div>'}`);
}
function setShop(next) { S.shop = next; if (!save('shop', next)) toast('This browser isn’t saving, so the list will be lost when you leave'); badge(); }
const badge = () => { $('#shop-count').textContent = S.shop.filter(x => !x.got).length || ''; };

// ---------- add your own ----------

const FIELDS = ['title', 'chef', 'cuisine', 'course', 'main', 'prep', 'cook', 'wait', 'serves', 'level', 'about', 'ingredients', 'steps'];
function drawAdd() {
  const d = S.draft, val = k => esc(d[k] ?? { serves: 4, level: 1, course: 'Main', main: 'Vegetables' }[k] ?? '');
  const input = (k, label, more = '') => `<label>${label}<input id="f-${k}" value="${val(k)}" ${more}></label>`;
  const pick = (k, label, opts) => `<label>${label}<select id="f-${k}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === val(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const min = 'type="number" min="0" max="20000" inputmode="numeric" placeholder="minutes"';
  draw($('#page'), `<h1>${d.id ? 'Edit recipe' : 'Add a recipe'}</h1>
  <form id="add-form">
    ${input('title', 'Name', 'required maxlength="90"')}${input('chef', 'Chef', 'list="chef-list" placeholder="Grandma, or yourself" maxlength="50"')}
    ${input('cuisine', 'Cuisine', 'list="cuisine-list" maxlength="30"')}${pick('course', 'Course', choices('course').map(c => [c, c]))}
    ${pick('main', 'Main ingredient', Object.keys(ART_FOR).map(c => [c, c]))}${pick('level', 'Difficulty', LEVELS.map((l, i) => [i + 1, l]))}
    ${input('prep', 'Prep time', min)}${input('cook', 'Cook time', min)}${input('wait', 'Waiting time', min)}${input('serves', 'Serves', 'type="number" min="1" max="100" inputmode="numeric" required')}
    <label class="wide">One line about it<input id="f-about" value="${val('about')}" maxlength="140"></label>
    <label class="wide">Ingredients, one per line<textarea id="f-ingredients" rows="8" required placeholder="2 cups flour&#10;1/2 tsp salt&#10;3 eggs; beaten">${val('ingredients')}</textarea></label>
    <label class="wide">Steps, one per line<textarea id="f-steps" rows="8" required placeholder="Heat the oven to 350°F.&#10;Bake for 25 minutes.">${val('steps')}</textarea></label>
    <datalist id="chef-list">${uniq('chef').map(c => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="cuisine-list">${uniq('cuisine').map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="row wrap wide"><button class="go">${d.id ? 'Save changes' : 'Add recipe'}</button><button type="button" data-do="dropdraft">${d.id ? 'Cancel' : 'Clear form'}</button></div>
    <p class="hint wide">Put a note after a semicolon. Your recipes are saved in this browser only, so use “Copy recipe” to keep one somewhere else.</p>
  </form>`);
}
function submitRecipe() {
  const d = S.draft, get = k => String($('#f-' + k).value).trim(), num = (k, low) => Math.max(low, Math.round(+get(k)) || 0);
  const lines = k => get(k).split('\n').map(s => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  const r = { id: d.id || 'my-' + Date.now().toString(36), title: get('title'), chef: get('chef') || 'My kitchen', cuisine: get('cuisine') || 'Home', course: get('course'), main: get('main'),
    prep: num('prep', 0), cook: num('cook', 0), wait: num('wait', 0), serves: num('serves', 1), level: +get('level'), about: get('about'), ingredients: lines('ingredients'), steps: lines('steps') };
  if (!r.title || !r.ingredients.length || !r.steps.length) return toast('It needs a name, ingredients and steps');
  const next = [r, ...S.mine.filter(m => m.id !== r.id)];
  if (!save('mine', next)) return toast('This browser wouldn’t save it. Your text is still here');
  S.mine = next; S.draft = {}; save('draft', {}); rebuild(); cook.id = '';
  location.hash = r.id; toast('Recipe saved');
}

// ---------- timers and screen ----------

let timers = [], ticking = 0, sound = null, lock = null;
const clock = s => `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
function drawTimers() {
  for (const t of timers) if (!t.rang && Date.now() >= t.end) { t.rang = true; beep(); }
  const left = t => t.rang ? 'Time’s up' : clock(Math.max(0, Math.ceil((t.end - Date.now()) / 1000))), shape = timers.map(t => t.id + !!t.rang).join();
  if (shape !== drawTimers.was) draw($('#timers'), timers.map(t => `<div class="${t.rang ? 'rang' : ''}"><strong></strong><span>${esc(t.label)}</span><button data-do="stop" data-value="${t.id}" data-key="t${t.id}">${t.rang ? 'Done' : 'Cancel'}</button></div>`).join(''));
  drawTimers.was = shape;
  document.querySelectorAll('#timers strong').forEach((el, i) => { el.textContent = left(timers[i]); });
  if (!timers.some(t => !t.rang)) { clearInterval(ticking); ticking = 0; }
}
function beep() {
  try { for (let i = 0; i < 6; i++) { const o = sound.createOscillator(), g = sound.createGain(), at = sound.currentTime + i * .4; o.frequency.value = 880; g.gain.setValueAtTime(.25, at); g.gain.exponentialRampToValueAtTime(.001, at + .3); o.connect(g).connect(sound.destination); o.start(at); o.stop(at + .32); } } catch { /* the banner still shows */ }
}

// ---------- events ----------

const toggle = (list, v) => list.includes(v) ? list.filter(x => x !== v) : [...list, v];
const open = () => all.find(r => r.id === location.hash.slice(1));
const DO = {
  pick({ group, value }) { S.picks = { ...S.picks, [group]: toggle(S.picks[group] || [], value) }; refresh(); },
  onlysaved() { S.onlySaved = !S.onlySaved; refresh(); },
  clear() { S.picks = {}; S.q = $('#q').value = ''; S.onlySaved = false; refresh(); },
  chef({ value }) { S.picks = { chef: [value] }; S.q = $('#q').value = ''; S.onlySaved = false; keepView(); location.hash = 'recipes'; },
  save({ id }) { S.saved = toggle(S.saved, id); save('saved', S.saved); route(false); },
  unpantry({ value }) { S.pantry = S.pantry.filter(p => p !== value); save('pantry', S.pantry); if (!S.pantry.length && S.sort === 'have') S.sort = 'title'; refresh(); },
  star({ value }) { const id = cook.id; S.stars = { ...S.stars, [id]: S.stars[id] === +value ? 0 : +value }; save('stars', S.stars); drawRecipe(open()); },
  tick({ value }) { cook.done.has(value) ? cook.done.delete(value) : cook.done.add(value); drawRecipe(open()); },
  fewer() { cook.serves = Math.max(1, cook.serves - 1); drawRecipe(open()); },
  more() { cook.serves = Math.min(100, cook.serves + 1); drawRecipe(open()); },
  shop() {
    const r = open(), need = r.items.filter(i => !has(S.pantry, i)), before = S.shop;
    setShop([...S.shop.filter(x => x.from !== r.title), ...need.map(i => ({ text: showLine(i, cook.serves / r.serves), from: r.title }))]);
    toast(`${plural(need.length, 'item')} added${need.length < r.items.length ? '. Skipped what you have' : ''}`, () => { setShop(before); });
  },
  copy() { const r = open(); copy(asText(r, cook.serves / r.serves), 'Recipe copied'); },
  async awake() {
    try { if (lock) { await lock.release(); lock = null; } else { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; if (open()) drawRecipe(open()); }); } } catch { toast('Your browser wouldn’t allow that'); }
    if (open()) drawRecipe(open());
  },
  edit() { const m = S.mine.find(x => x.id === cook.id); S.draft = { ...m, ingredients: m.ingredients.join('\n'), steps: m.steps.join('\n') }; save('draft', S.draft); location.hash = 'add'; },
  remove() { const before = S.mine, back = cook.id; S.mine = before.filter(m => m.id !== back); save('mine', S.mine); rebuild(); location.hash = 'recipes'; toast('Recipe deleted', () => { S.mine = before; save('mine', before); rebuild(); location.hash = back; }); },
  dropdraft() { const id = S.draft.id; S.draft = {}; save('draft', {}); if (id) location.hash = id; else drawAdd(); },
  got({ value }) { setShop(S.shop.map((x, i) => i === +value ? { ...x, got: !x.got } : x)); drawShopping(); },
  cleargot() { const b = S.shop; setShop(b.filter(x => !x.got)); drawShopping(); toast('Ticked items removed', () => { setShop(b); route(false); }); },
  clearshop() { const b = S.shop; setShop([]); drawShopping(); toast('List cleared', () => { setShop(b); route(false); }); },
  copylist() { copy(S.shop.filter(x => !x.got).map(x => x.text).join('\n'), 'List copied'); },
  compare() { // Cart Compare lives one folder up and keeps its list in this browser.
    try {
      const old = JSON.parse(localStorage.getItem('gc.listText') || '""'), lines = S.shop.filter(x => !x.got).map(x => x.text.split(',')[0]).filter(t => !old.split('\n').includes(t));
      localStorage.setItem('gc.listText', JSON.stringify([old.trim(), ...lines].filter(Boolean).join('\n'))); location.href = '../';
    } catch { toast('Couldn’t pass the list over. Use Copy list instead'); }
  },
  timer({ value, label }) {
    try { sound ||= new AudioContext(); sound.resume(); } catch { /* silent timer */ }
    timers.push({ id: Date.now(), end: Date.now() + value * 1000, label }); ticking ||= setInterval(drawTimers, 500); drawTimers();
  },
  stop({ value }) { timers = timers.filter(t => t.id !== +value); drawTimers(); },
  undo() { undo?.(); $('#toast').className = ''; undo = null; },
};
function refresh() { keepView(); drawBrowse(); }

document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) DO[b.dataset.do](b.dataset); });
$('#q').addEventListener('input', e => { S.q = e.target.value; if (!$('#browse').hidden) refresh(); });
$('#sort').addEventListener('change', e => { S.sort = e.target.value; S.reverse = false; refresh(); });
$('#reverse').addEventListener('click', () => { S.reverse = !S.reverse; refresh(); });
$('#open-filters').addEventListener('click', e => { const on = $('#side').classList.toggle('open'); e.target.setAttribute('aria-expanded', on); });
document.addEventListener('input', e => {
  if (e.target.id === 'note') { S.notes = { ...S.notes, [cook.id]: e.target.value }; save('notes', S.notes); }
  if (e.target.form?.id === 'add-form') { for (const k of FIELDS) S.draft[k] = $('#f-' + k).value; save('draft', S.draft); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'pantry-form') {
    const add = $('#pantry-in').value.split(/[,\n]/).map(s => s.trim().toLowerCase()).filter(Boolean); if (!add.length) return;
    if (!S.pantry.length) { S.sort = 'have'; S.reverse = false; }
    S.pantry = [...new Set([...S.pantry, ...add])]; save('pantry', S.pantry); $('#pantry-in').value = ''; refresh();
  } else if (e.target.id === 'shop-form') {
    const text = $('#shop-in').value.trim(); if (!text) return;
    setShop([...S.shop, { text, from: 'Other' }]); drawShopping(); $('#shop-in').value = ''; $('#shop-in').focus();
  } else if (e.target.id === 'add-form') submitRecipe();
});

let browseY = 0, was = '';
function route(moved = true) {
  const at = location.hash.slice(1) || 'recipes', r = open();
  const page = r ? 'recipe' : at === 'shopping' || at === 'add' ? at : 'recipes';
  if (moved && was === 'recipes' && page !== 'recipes') browseY = drawnY;
  $('#browse').hidden = $('#finder').hidden = page !== 'recipes'; $('#page').hidden = page === 'recipes';
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + page));
  ({ recipe: () => drawRecipe(r), shopping: drawShopping, add: drawAdd, recipes: drawBrowse })[page]();
  if (moved) { scrollTo(0, page === 'recipes' ? browseY : 0); if (was && page !== 'recipes') $('#page').focus({ preventScroll: true }); }
  was = page;
}
let drawnY = 0;
addEventListener('scroll', () => { if (!$('#browse').hidden) drawnY = scrollY; }, { passive: true });
addEventListener('hashchange', () => route());

rebuild(); $('#q').value = S.q; badge(); route();
if ('serviceWorker' in navigator && !embedded && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
