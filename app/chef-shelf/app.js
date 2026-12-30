import { CHEFS, RECIPES } from './library.js';
import { REGIONS } from './cuisines.js';
import { PHOTOS } from './photos.js';
import { STYLES, ideas } from './improvise.js';
import { ART_FOR, drawDish } from './art.js';
import { DIETS, GROUPS, LEVELS, MEALS, SORTS, TIMES, countFor, filterRecipes, findTimers, fold, has, missing, prepare, showLine, showAmount, showTime, sortRecipes, total } from './kitchen.js';
import { addDays, dateOf, drop, fillDinners, itemsOn, keyOf, put, weekList, weekOf } from './plan.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('cs.' + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('cs.' + k, JSON.stringify(v)); return true; } catch { return false; } };

const S = {
  q: '', picks: {}, onlySaved: false, sort: 'title', reverse: false, ...load('view', {}),
  pantry: load('pantry', []), saved: load('saved', []), stars: load('stars', {}), notes: load('notes', {}),
  mine: load('mine', []), shop: load('shop', []), draft: load('draft', {}),
  plan: load('plan', {}), people: load('people', 4),
  hidden: load('hidden', []).filter(id => RECIPES.some(r => r.id === id)), // built-in recipes you deleted
  made: load('made', null), style: load('style', ''),
};
const embedded = window.self !== window.top;
const cook = { id: '', serves: 0, done: new Set() }; // the recipe that's open
let every = [], all = [], shown = 0; // shown: how many cards are drawn, since 500 pictures at once is slow on a phone
const PAGE = 48;
const sift = () => { all = every.filter(r => !S.hidden.includes(r.id)); };
const rebuild = () => { every = [...S.mine, ...RECIPES].map(prepare); sift(); };
const uniq = key => [...new Set(all.map(r => r[key]))].sort((a, b) => a.localeCompare(b));
// A photo where there is a good free one, otherwise a drawing.
const drawing = r => drawDish(r.id, r.art || ART_FOR[r.main] || ART_FOR.Vegetables);
const picture = (r, big) => r.photo ? `<img src="${esc(r.photo)}" width="640" height="453" alt="" data-photo="${r.id}">` : PHOTOS[r.id] ? `<img src="photos/${r.id}.webp" width="640" height="453" alt="" ${big ? '' : 'loading="lazy"'} decoding="async" data-photo="${r.id}">` : drawing(r);
const credit = r => { const p = PHOTOS[r.id]; return p ? `<p class="credit">Photo: <a href="${esc(p[4] || 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(p[0].replace(/ /g, '_')))}" target="_blank" rel="noopener">${esc(p[1])}</a>, ${p[3] ? `<a href="${esc(p[3])}" target="_blank" rel="noopener">${esc(p[2])}</a>` : esc(p[2])}, cropped. It shows the dish, not this exact recipe.</p>` : ''; };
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

const NAMES = { food: 'Ingredients', time: 'Time', diet: 'Diet', course: 'Course', main: 'Mostly', level: 'Difficulty' };
const FOODS = ['chicken', 'beef', 'pork', 'lamb', 'shrimp', 'salmon', 'eggs', 'tofu', 'cheese', 'chickpeas', 'lentils', 'potatoes', 'tomatoes', 'mushrooms', 'spinach', 'eggplant', 'rice', 'pasta', 'noodles', 'coconut milk', 'chocolate', 'lemon'];
$('#foods').innerHTML = [...new Set([...FOODS, 'avocado', 'bacon', 'basil', 'bell pepper', 'black beans', 'broccoli', 'cabbage', 'carrots', 'cauliflower', 'cilantro', 'corn', 'cream', 'feta', 'garlic', 'ginger', 'ham', 'honey', 'kale', 'lentils', 'lime', 'peanuts', 'sausage', 'tuna', 'yogurt'])].map(f => `<option value="${esc(f)}">`).join('');
const choices = g => g === 'food' ? [...new Set([...FOODS, ...(S.picks.food || [])])] : g === 'diet' ? DIETS : g === 'level' ? LEVELS : g === 'time' ? Object.keys(TIMES)
  : g === 'course' ? ['Breakfast', 'Starter', 'Soup', 'Main', 'Side', 'Dessert'] : uniq(g);
const view = () => ({ q: S.q, picks: S.picks, saved: S.onlySaved ? S.saved : null });
const initials = n => n.replace(/^J\. /, '').split(' ').map(w => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('');
const heart = r => `<button class="heart" data-do="save" data-id="${esc(r.id)}" data-key="save-${esc(r.id)}" aria-pressed="${S.saved.includes(r.id)}" aria-label="Save ${esc(r.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.5 2.8 12.2 2.8 8.7A4.9 4.9 0 0 1 12 6.4a4.9 4.9 0 0 1 9.2 2.3c0 3.5-2.2 6.8-9.2 11.8z"/></svg></button>`;

const rank = c => c in CHEFS ? +(c === 'Traditional') : -1; // your own first, then named chefs
// Cuisines by region, plus any you've added yourself. The region name picks the whole region.
function cuisineFilter(f) {
  const there = uniq('cuisine'), listed = Object.values(REGIONS).flat(), own = there.filter(c => !listed.includes(c)), on = S.picks.cuisine || [];
  const groups = [...Object.entries(REGIONS), ...(own.length ? [['Yours', own]] : [])].map(([name, list]) => [name, list.filter(c => there.includes(c)).sort((a, b) => a.localeCompare(b))]);
  return `<section class="cuisines" aria-label="Cuisine"><h2>Cuisine</h2>${groups.map(([name, list]) => `<fieldset><legend>${esc(name)} <button class="link" data-do="region" data-value="${esc(list.join('|'))}" data-key="region-${esc(name)}" aria-label="${list.every(c => on.includes(c)) ? 'Clear' : 'Pick'} all of ${esc(name)}">${list.every(c => on.includes(c)) ? 'Clear' : 'All'}</button></legend>${list.map(v => choice('cuisine', v, f)).join('')}</fieldset>`).join('')}</section>`;
}
function choice(g, v, f) {
  const on = (S.picks[g] || []).includes(v), n = countFor(all, f, g, v);
  return `<button data-do="pick" data-group="${g}" data-value="${esc(v)}" data-key="${g}-${esc(v)}" aria-pressed="${on}" ${n || on ? '' : 'disabled'}>${esc(v)} <small>${n}</small></button>`;
}

function drawBrowse() {
  const f = view(), chefs = [...uniq('chef')].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const picked = g => S.picks[g] || [];
  const box = $('#chefs'), x = box.scrollLeft;
  draw(box, chefs.map(c => `<button data-do="pick" data-group="chef" data-value="${esc(c)}" data-key="chef-${esc(c)}" aria-pressed="${picked('chef').includes(c)}"><i aria-hidden="true">${esc(initials(c))}</i><span>${esc(c)}</span></button>`).join(''));
  box.scrollLeft = x;

  draw($('#meals'), MEALS.map(v => choice('meal', v, f)).join(''));
  draw($('#pick-cuisine'), `<option value="">${picked('cuisine').length ? 'Add another' : 'Any cuisine'}</option>` + [...Object.entries(REGIONS).map(([n, l]) => [n, l.filter(c => uniq('cuisine').includes(c)).sort((a, b) => a.localeCompare(b))])].map(([n, l]) => `<optgroup label="${esc(n)}">${l.filter(c => !picked('cuisine').includes(c)).map(c => `<option value="${esc(c)}">${esc(c)} (${countFor(all, f, 'cuisine', c)})</option>`).join('')}</optgroup>`).join(''));
  draw($('#filters'), `<fieldset><legend>Saved</legend><button data-do="onlysaved" data-key="onlysaved" aria-pressed="${S.onlySaved}">My saved recipes <small>${all.filter(r => S.saved.includes(r.id)).length}</small></button>${S.hidden.length ? `<a class="back" href="#deleted">Deleted recipes (${S.hidden.length})</a>` : ''}</fieldset>` + cuisineFilter(f)
    + Object.keys(NAMES).map(g => `<fieldset><legend>${NAMES[g]}</legend>${choices(g).filter(v => g !== 'course' || !['Breakfast', 'Dessert'].includes(v)).map(v => choice(g, v, f)).join('')}</fieldset>`).join(''));

  const on = GROUPS.flatMap(g => picked(g).map(v => [g, v]));
  const n = on.length + S.onlySaved;
  $('#open-filters').textContent = n ? `More filters (${n} on)` : 'More filters';
  draw($('#active'), n || S.q ? on.map(([g, v]) => `<button data-do="pick" data-group="${g}" data-value="${esc(v)}" aria-label="Remove filter ${esc(v)}">${esc(v)} <span aria-hidden="true">×</span></button>`).join('')
    + (S.onlySaved ? '<button data-do="onlysaved" aria-label="Remove filter saved">Saved <span aria-hidden="true">×</span></button>' : '') + '<button class="plain" data-do="clear">Clear all</button>' : '');

  draw($('#sort'), Object.entries(SORTS).map(([k, [label]]) => `<option value="${k}" ${k === S.sort ? 'selected' : ''}>${label}</option>`).join(''));
  $('#reverse').setAttribute('aria-pressed', S.reverse);

  const list = sortRecipes(filterRecipes(all, f), S.sort, S, S.reverse), one = picked('chef').length === 1 && CHEFS[picked('chef')[0]];
  // One dish from the current results, the same one all day.
  const shots = list.filter(r => PHOTOS[r.id]), day = new Date(), star = shots[(day.getDate() * 37 + day.getMonth() * 11) % (shots.length || 1)], hero = $('#hero');
  hero.hidden = !star;
  if (star && hero.hash !== '#' + star.id) { hero.href = '#' + star.id; hero.innerHTML = `${picture(star, true)}<span>${esc(star.title)}<small>${esc(star.cuisine)}, ${showTime(total(star))}</small></span>`; }
  $('#count').innerHTML = `<strong>${plural(list.length, 'recipe')}</strong>${one ? ` <span>${esc(picked('chef')[0])}: ${esc(one)}</span>` : ''}`;
  draw($('#grid'), list.slice(0, shown).map(card).join('') + (list.length > shown ? `<button class="more" data-do="morecards">Show ${Math.min(PAGE, list.length - shown)} more of ${list.length - shown}</button>` : '') || `<div class="empty"><h2>Nothing matches all of that</h2><p>Remove a filter, or clear them and start again.</p><button class="go" data-do="clear">Clear all</button></div>`);
}

function card(r) {
  const need = S.pantry.length && r.items.length ? missing(r, S.pantry) : null, stars = S.stars[r.id];
  return `<article>${heart(r)}<a href="#${esc(r.id)}">${picture(r)}<h2>${esc(r.title)}</h2></a>
    <p class="by">${esc(r.chef)}</p>
    <p class="facts">${total(r) ? showTime(total(r)) + ', ' : ''}${total(r) ? LEVELS[r.level - 1].toLowerCase() : LEVELS[r.level - 1]}, serves ${r.serves}${stars ? `, you gave it ${stars}/5` : ''}</p>
    ${need ? `<p class="need">${need.length ? `<b>Buy ${need.length}:</b> ${esc(need.slice(0, 3).map(i => i.name).join(', '))}${need.length > 3 ? ' and more' : ''}` : '<b>You have everything</b>'}</p>` : ''}</article>`;
}

// ---------- one recipe ----------

const drawRecipe = r => draw($('#page'), recipeHTML(r));
function recipeHTML(r) {
  if (cook.id !== r.id) Object.assign(cook, { id: r.id, serves: r.serves, done: new Set() });
  const made = r.id === 'invented', scale = cook.serves / r.serves, own = S.mine.some(m => m.id === r.id), gone = S.hidden.includes(r.id);
  const times = [['Prep', r.prep], ['Cook', r.cook], ['Wait', r.wait]].filter(t => t[1]);
  const tick = (key, html) => `<li class="${cook.done.has(key) ? 'done' : ''}"><button data-do="tick" data-value="${key}" data-key="${key}" aria-pressed="${cook.done.has(key)}" aria-label="Mark done"></button><div>${html}</div></li>`;
  return `${made ? '' : '<p><a class="back" href="#recipes">All recipes</a></p>'}
  <div class="lead"><div><div class="pic">${picture(r, true)}${made ? '' : heart(r)}</div>${credit(r)}</div><div>
    <${made ? 'h2 class="big"' : 'h1'}>${esc(r.title)}</${made ? 'h2' : 'h1'}>
    <p class="by">${made ? esc(r.chef === 'Claude' ? 'Written by Claude' : 'Made up for you') : `<button class="link" data-do="chef" data-value="${esc(r.chef)}">${esc(r.chef)}</button>`}${CHEFS[r.chef] ? ', ' + esc(CHEFS[r.chef]) : ''}</p>
    ${r.about ? `<p class="about">${esc(r.about)}</p>` : ''}
    <dl>${times.map(([k, v]) => `<div><dt>${k}</dt><dd>${showTime(v)}</dd></div>`).join('')}<div><dt>Level</dt><dd>${LEVELS[r.level - 1]}</dd></div></dl>
    <p class="tags">${[r.cuisine, r.course, ...r.diets].map(esc).join(', ')}</p>
    ${made ? '' : `<div class="stars" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button data-do="star" data-value="${n}" data-key="star${n}" aria-pressed="${n <= (S.stars[r.id] || 0)}" aria-label="${plural(n, 'star')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5L2.500 9.500l6.600-.9z"/></svg></button>`).join('')}</div>`}
    <div class="row wrap">${made ? '<button class="go" data-do="keep">Keep this recipe</button>' : ''}<button class="${made ? '' : 'go'}" data-do="shop" ${r.items.length ? '' : 'hidden'}>Add to shopping list</button>${made ? '' : '<button data-do="planthis">Add to meal plan</button>'}<button data-do="copy">Copy recipe</button>${!embedded && 'wakeLock' in navigator ? `<button data-do="awake" aria-pressed="${!!lock}">Keep screen on</button>` : ''}
    ${own ? '<button data-do="edit">Edit</button><button data-do="remove">Delete</button>' : made ? '' : gone ? `<button data-do="restore" data-id="${esc(r.id)}">Bring back</button>` : '<button data-do="hide">Delete</button>'}</div>
    ${gone ? '<p class="hint">You deleted this recipe, so it doesn’t show in lists or searches.</p>' : ''}
  </div></div>
  ${own && !r.items.length && !r.steps.length ? '<p class="hint">No ingredients or steps yet. Choose Edit to add them.</p>' : ''}
  <div class="cook"><section ${r.items.length ? '' : 'hidden'}><h2>Ingredients</h2>
    <div class="serves"><button data-do="fewer" data-key="fewer" aria-label="Fewer servings" ${cook.serves <= 1 ? 'disabled' : ''}>−</button><strong>Serves ${cook.serves}</strong><button data-do="more" data-key="more" aria-label="More servings">+</button></div>
    ${scale !== 1 ? `<p class="hint">Amounts are scaled from ${r.serves}. Amounts, pan sizes and times inside the steps aren’t.</p>` : ''}
    <ul class="ticks">${r.items.map((i, n) => tick('i' + n, `<b>${esc(showAmount(i, scale))}</b> ${esc(i.name)}${i.note ? `<small>${esc(i.note)}</small>` : ''}${S.pantry.length && has(S.pantry, i) ? '<small class="got">You have this</small>' : ''}`)).join('')}</ul>
  </section><section>${r.steps.length ? '<h2>Method</h2>' : ''}
    <ol class="ticks">${r.steps.map((s, n) => tick('s' + n, findTimers(s).map(t => t.secs ? `<button class="time" data-do="timer" data-value="${t.secs}" data-label="${esc(r.title)}" aria-label="Start a timer for ${esc(t.text)}">${esc(t.text)}</button>` : esc(t.text)).join(''))).join('')}</ol>
    ${made ? '' : `<h2><label for="note">My notes</label></h2><textarea id="note" rows="3" placeholder="Less salt next time">${esc(S.notes[r.id] || '')}</textarea>`}
    ${CHEFS[r.chef] && r.chef !== 'Traditional' && !own ? `<p><a href="https://www.google.com/search?q=${encodeURIComponent(`${r.chef} ${r.title} recipe`)}" target="_blank" rel="noopener">Look for ${esc(r.chef)}’s own recipe</a></p>` : ''}
  </section></div>`;
}

const asText = (r, scale) => [r.title, `${r.chef}. Serves ${Math.round(r.serves * scale)}.`, '', ...r.items.map(i => '- ' + showLine(i, scale)), '', ...r.steps.map((s, i) => `${i + 1}. ${s}`)].join('\n');
async function copy(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Your browser wouldn’t allow copying here'); } }

// ---------- use what I have ----------

let claude = null, asking = false; // Claude is only there when the page is open inside claude.ai
window.claude?.use?.('sample').then(x => { claude = x; if (was === 'make') redraw(); }).catch(() => {});
function drawMake() {
  // Best use of what's here: reward each food it uses, charge for each one still to buy.
  const uses = r => S.pantry.filter(p => r.items.some(i => has([p], i) && !has([], i))).length, fit = r => uses(r) * 1.5 - missing(r, S.pantry).length;
  const m = S.made, close = S.pantry.length ? all.filter(r => uses(r)).map(r => [fit(r), r]).sort((a, b) => b[0] - a[0] || total(a[1]) - total(b[1])).slice(0, 6).map(x => x[1]) : [];
  draw($('#page'), `<h1>Use what I have</h1>
  <form id="make-form"><label for="make-in">Type your ingredients, with commas between them</label>
    <textarea id="make-in" rows="2" placeholder="chicken thighs, broccoli, garlic, rice, soy sauce"></textarea>
    <div class="chips">${S.pantry.map(p => `<button type="button" data-do="unpantry" data-value="${esc(p)}" aria-label="Remove ${esc(p)}">${esc(p)} <span aria-hidden="true">×</span></button>`).join('')}${S.pantry.length > 1 ? '<button type="button" class="plain" data-do="emptypantry">Remove all</button>' : ''}</div>
    <div class="row wrap"><label class="style">Style <select id="style"><option value="">Any</option>${Object.keys(STYLES).map(k => `<option ${k === S.style ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <button class="go">Come up with a recipe</button>${claude ? `<button type="button" data-do="askclaude" ${asking ? 'disabled' : ''}>${asking ? 'Claude is writing…' : 'Ask Claude for one'}</button>` : ''}</div></form>
  ${m ? `<div class="made">${m.unknown.length ? `<p class="hint">Left out ${esc(m.unknown.join(', '))}, because the app doesn’t know how to cook with ${m.unknown.length > 1 ? 'them' : 'it'}.</p>` : ''}${m.recipe.unused?.length ? `<p class="hint">Not used this time: ${esc(m.recipe.unused.join(', '))}.</p>` : ''}
    ${m.of > 1 ? `<p><button data-do="another">Another idea</button> <span class="hint">Idea ${m.turn + 1} of ${m.of}</span></p>` : ''}${recipeHTML(prepare(m.recipe))}</div>` : ''}
  ${close.length ? `<section class="close"><h2>From the recipe shelf, using what you have</h2><div class="cards">${close.map(card).join('')}</div></section>` : ''}`);
}
function addPantry(text) {
  const add = text.split(/[,;\n]/).map(s => s.trim().toLowerCase().slice(0, 40)).filter(Boolean); if (!add.length) return false;
  if (!S.pantry.length) { S.sort = 'have'; S.reverse = false; keepView(); }
  S.pantry = [...new Set([...S.pantry, ...add])]; save('pantry', S.pantry); return true;
}
const takeTyped = () => { addPantry($('#make-in').value); $('#make-in').value = ''; };
function setMade(m) { S.made = m; save('made', m); cook.id = ''; }
function invent(turn = 0) {
  const { recipes, unknown } = ideas(S.pantry, S.style), i = recipes.length ? turn % recipes.length : 0;
  if (recipes.length) setMade({ recipe: recipes[i], unknown, turn: i, of: recipes.length }); else setMade(null);
  drawMake();
  if (!recipes.length) toast(S.pantry.length ? 'Not quite a meal yet. Add a protein, a vegetable, eggs or pasta' : 'Type a few ingredients first');
  else $('.made').scrollIntoView({ block: 'start' });
}
async function askClaude() {
  takeTyped(); if (!S.pantry.length) return toast('Type a few ingredients first');
  asking = true; drawMake();
  try {
    const x = await claude.json(`You are a careful home cook. Come up with one good recipe for 2 people from the ingredients at the end.
You don't have to use them all. You may assume oil, salt, black pepper and water. Add at most 3 other ingredients, and end each of those lines with "; to buy".${S.style ? ` Style: ${S.style}.` : ''}
Use US measures and °F. Give a safe temperature for any meat, poultry or fish. Short plain sentences, no dashes. If something in the list isn't food, ignore it.
Reply with only JSON: {"title": string, "about": string (one line), "course": one of ${JSON.stringify(choices('course'))}, "main": one of ${JSON.stringify(Object.keys(ART_FOR))}, "prep": minutes, "cook": minutes, "wait": minutes, "level": 1 to 3, "serves": 2, "ingredients": ["1.5 cups rice; rinsed", ...] (number, unit, name, then notes after a semicolon), "steps": [string, ...]}
Ingredients: ${JSON.stringify(S.pantry)}`);
    const text = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '', lines = v => Array.isArray(v) ? v.map(l => text(l, 400)).filter(Boolean).slice(0, 30) : [], num = (v, lo, hi, d) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d;
    const recipe = { id: 'invented', title: text(x?.title, 90), about: text(x?.about, 200), chef: 'Claude', cuisine: S.style || 'Home', course: choices('course').includes(x?.course) ? x.course : 'Main', main: x?.main in ART_FOR ? x.main : 'Vegetables',
      prep: num(x?.prep, 0, 600, 15), cook: num(x?.cook, 0, 600, 20), wait: num(x?.wait, 0, 3000, 0), level: num(x?.level, 1, 3, 1), serves: num(x?.serves, 1, 12, 2), ingredients: lines(x?.ingredients), steps: lines(x?.steps) };
    if (!recipe.title || !recipe.ingredients.length || !recipe.steps.length) throw new Error('incomplete');
    setMade({ recipe, unknown: [], turn: 0, of: 1 });
  } catch (e) {
    if (e?.code === 'not_granted') claude = null;
    toast(e?.code === 'rate_limited' ? 'Claude is busy. Try again in a few minutes' : e?.code === 'not_granted' ? 'Claude isn’t allowed on this page. The other button still works' : 'That didn’t work. Try again, or use the other button');
  }
  asking = false; if (was === 'make') drawMake();
}

// ---------- meal plan ----------

const today = () => keyOf(new Date());
let week = today(), slot = null; // any day in the week on show; and the day and meal being filled
const dayName = (key, o = { weekday: 'long', month: 'short', day: 'numeric' }) => key === today() ? 'Today, ' + dateOf(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : dateOf(key).toLocaleDateString('en-US', o);
const short = key => dateOf(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const weekTitle = days => days.includes(today()) ? 'This week' : days.includes(addDays(today(), 7)) ? 'Next week' : `Week of ${short(days[0])}`;
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
const recipeOf = x => x.id && every.find(r => r.id === x.id);
function setPlan(next, msg) {
  const before = S.plan; S.plan = next;
  if (!save('plan', next)) toast('This browser isn’t saving, so the plan will be lost when you leave');
  else if (msg) toast(msg, () => { S.plan = before; save('plan', before); route(false); });
}
function drawPlan() {
  const days = weekOf(week), n = days.flatMap(k => itemsOn(S.plan, k)).length, open = days.filter(k => k >= today() && !S.plan[k]?.Dinner?.length);
  draw($('#page'), `<h1>Meal plan</h1>
  <div class="weekbar"><button data-do="week" data-value="-7" data-key="weekback" aria-label="Week before">←</button><h2>${esc(weekTitle(days))}<small>${esc(short(days[0]))} to ${esc(short(days[6]))}</small></h2><button data-do="week" data-value="7" data-key="weekon" aria-label="Week after">→</button></div>
  <div class="row wrap">${n ? '<button class="go" data-do="planshop">Make the shopping list</button>' : ''}${open.length ? `<button class="${n ? '' : 'go'}" data-do="filldinners">Pick dinners for me</button>` : ''}${n ? '<button data-do="copyplan">Copy plan</button><button data-do="clearweek">Clear week</button>' : ''}</div>
  <div class="serves"><button data-do="people" data-value="-1" data-key="fewerpeople" aria-label="Fewer people" ${S.people <= 1 ? 'disabled' : ''}>−</button><strong>Cooking for ${S.people}</strong><button data-do="people" data-value="1" data-key="morepeople" aria-label="More people">+</button></div>
  <div class="days">${days.map(k => { const items = itemsOn(S.plan, k); return `<section class="${k === today() ? 'now' : k < today() ? 'past' : ''}"><h2>${esc(dayName(k))}</h2>
    ${items.length ? `<ul>${items.map(x => { const r = recipeOf(x), body = `<span><small>${x.meal}</small>${esc(r ? r.title : x.title)}</span>`; return `<li>${r ? `<a href="#${esc(r.id)}">${picture(r)}${body}</a>` : `<div>${body}</div>`}<button data-do="unplan" data-day="${k}" data-meal="${x.meal}" data-n="${x.n}" aria-label="Remove ${esc(r ? r.title : x.title)} from ${esc(dayName(k))}">×</button></li>`; }).join('')}</ul>` : ''}
    <div class="slots">${MEALS.map(m => `<button data-do="fill" data-day="${k}" data-meal="${m}" data-key="fill-${k}-${m}" aria-label="Add ${m.toLowerCase()} for ${esc(dayName(k))}">+ ${m}</button>`).join('')}</div></section>`; }).join('')}</div>`);
}
function drawPicks() {
  const q = $('#pick-q').value.trim(), mine = r => S.mine.some(m => m.id === r.id) || S.saved.includes(r.id);
  const list = q ? sortRecipes(filterRecipes(all, { q }), 'title').sort((a, b) => fold(b.title).includes(fold(q)) - fold(a.title).includes(fold(q)))
    : sortRecipes(filterRecipes(all, { picks: { meal: [slot.meal] } }), 'quick').sort((a, b) => mine(b) - mine(a) || (b.course === 'Main') - (a.course === 'Main'));
  $('#pick-list').innerHTML = (q ? `<button data-do="plantext"><span>Add “${esc(q)}” as typed<small>For leftovers, eating out or anything without a recipe</small></span></button>` : '')
    + list.slice(0, 40).map(r => `<button data-do="planrecipe" data-id="${esc(r.id)}">${picture(r)}<span>${esc(r.title)}<small>${total(r) ? showTime(total(r)) : 'No time set'}${S.mine.some(m => m.id === r.id) ? ', your dish' : S.saved.includes(r.id) ? ', saved' : ', ' + esc(r.cuisine)}</small></span></button>`).join('')
    + (list.length > 40 ? '<p class="hint">Type to see more.</p>' : '');
}
function askSlot(day, meal) {
  slot = { day, meal };
  $('#sheet').innerHTML = `<div class="sheet-top"><h2>${esc(meal)}, ${esc(dayName(day))}</h2><button data-do="closesheet" aria-label="Close">×</button></div>
    <input id="pick-q" type="search" placeholder="Search dishes, or type leftovers" aria-label="Search dishes, or type your own" autocomplete="off">
    <div id="pick-list"></div><button data-do="plannew">Add a new dish of my own</button>`;
  drawPicks(); $('#sheet').showModal();
}
function askDay(r) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), i)), meal = r.meals.at(-1), free = days.find(k => !S.plan[k]?.[meal]?.length) || days[0];
  $('#sheet').innerHTML = `<div class="sheet-top"><h2>Plan ${esc(r.title)}</h2><button data-do="closesheet" aria-label="Close">×</button></div>
    <label>Day<select id="plan-day">${days.map(k => `<option value="${k}" ${k === free ? 'selected' : ''}>${esc(dayName(k))}${S.plan[k]?.[meal]?.length ? ` (${esc(S.plan[k][meal].map(x => x.title).join(', '))})` : ''}</option>`).join('')}</select></label>
    <label>Meal<select id="plan-meal">${MEALS.map(m => `<option ${m === meal ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <button class="go" data-do="planday">Add to meal plan</button>`;
  $('#sheet').showModal();
}

// ---------- shopping ----------

function drawShopping() {
  const groups = [...new Set(S.shop.map(x => x.from))], left = S.shop.filter(x => !x.got);
  draw($('#page'), `<h1>Shopping list</h1>
  <form id="shop-form" class="row"><input id="shop-in" aria-label="Add an item" placeholder="Add an item" autocomplete="off"><button class="go">Add</button></form>
  ${S.shop.length ? `<div class="row wrap"><button data-do="copylist">Copy list</button><button data-do="cleargot" ${left.length === S.shop.length ? 'disabled' : ''}>Remove ticked</button><button data-do="clearshop">Clear list</button>${embedded ? '' : '<button data-do="compare">Compare prices in Cart Compare</button>'}</div>
  <div class="lists">${groups.map(g => `<section><h2>${esc(g)}</h2><ul class="ticks">${S.shop.map((x, i) => x.from === g ? `<li class="${x.got ? 'done' : ''}"><button data-do="got" data-value="${i}" data-key="got${i}" aria-pressed="${!!x.got}" aria-label="Got ${esc(x.text)}"></button><div>${esc(x.text)}</div></li>` : '').join('')}</ul></section>`).join('')}</div>`
    : '<div class="empty"><h2>Nothing to buy yet</h2><p>Open a recipe and choose “Add to shopping list”, or plan your week and get one list for all of it. Anything in your kitchen is skipped.</p><a class="go" href="#recipes">Find a recipe</a></div>'}`);
}
function setShop(next) { S.shop = next; if (!save('shop', next)) toast('This browser isn’t saving, so the list will be lost when you leave'); badge(); }
const badge = () => { $('#deleted-link').hidden = !S.hidden.length; $('#deleted-link a').textContent = `Deleted recipes (${S.hidden.length})`; $('#shop-count').textContent = S.shop.filter(x => !x.got).length || ''; };

// ---------- add your own ----------

const FIELDS = ['title', 'chef', 'cuisine', 'course', 'main', 'prep', 'cook', 'wait', 'serves', 'level', 'about', 'ingredients', 'steps'];
function drawAdd() {
  const d = S.draft, val = k => esc(d[k] ?? { serves: 4, level: 1, course: 'Main', main: 'Vegetables' }[k] ?? '');
  const input = (k, label, more = '') => `<label>${label}<input id="f-${k}" value="${val(k)}" ${more}></label>`;
  const pick = (k, label, opts) => `<label>${label}<select id="f-${k}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === val(k) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const min = 'type="number" min="0" max="20000" inputmode="numeric" placeholder="minutes"';
  draw($('#page'), `<h1>${d.id ? 'Edit your dish' : 'Add your own dish'}</h1>
  <p class="hint">Only the name is needed. You can fill in the rest later.${d.plan ? ` It goes into your plan for ${esc(d.plan.meal.toLowerCase())}, ${esc(dayName(d.plan.day))}.` : ''}</p>
  <form id="add-form">
    ${input('title', 'Name', 'required maxlength="90" placeholder="Mom’s meatloaf"')}${input('chef', 'Chef', 'list="chef-list" placeholder="Grandma, or yourself" maxlength="50"')}
    ${input('cuisine', 'Cuisine', 'list="cuisine-list" maxlength="30"')}${pick('course', 'Course', choices('course').map(c => [c, c]))}
    ${pick('main', 'Main ingredient', Object.keys(ART_FOR).map(c => [c, c]))}${pick('level', 'Difficulty', LEVELS.map((l, i) => [i + 1, l]))}
    ${input('prep', 'Prep time', min)}${input('cook', 'Cook time', min)}${input('wait', 'Waiting time', min)}${input('serves', 'Serves', 'type="number" min="1" max="100" inputmode="numeric"')}
    <label class="wide">One line about it<input id="f-about" value="${val('about')}" maxlength="140"></label>
    <label class="wide">Ingredients, one per line<textarea id="f-ingredients" rows="8" placeholder="2 cups flour&#10;1/2 tsp salt&#10;3 eggs; beaten">${val('ingredients')}</textarea></label>
    <label class="wide">Steps, one per line<textarea id="f-steps" rows="8" placeholder="Heat the oven to 350°F.&#10;Bake for 25 minutes.">${val('steps')}</textarea></label>
    <div class="wide photo"><label for="photo-in">Photo</label>${d.photo ? `<img src="${esc(d.photo)}" alt="Your photo of the dish">` : ''}<div class="row wrap"><input id="photo-in" type="file" accept="image/*">${d.photo ? '<button type="button" data-do="dropphoto">Remove photo</button>' : ''}</div></div>
    <datalist id="chef-list">${uniq('chef').map(c => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="cuisine-list">${uniq('cuisine').map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="row wrap wide"><button class="go">${d.id ? 'Save changes' : 'Add dish'}</button><button type="button" data-do="dropdraft">${d.id ? 'Cancel' : 'Clear form'}</button></div>
    <p class="hint wide">Put a note after a semicolon. Your dishes are saved in this browser only, so use “Copy recipe” to keep one somewhere else.</p>
  </form>
  ${S.mine.length ? `<section class="close"><h2>Your dishes</h2><div class="cards">${S.mine.map(m => card(all.find(r => r.id === m.id))).join('')}</div></section>` : ''}`);
}
function submitRecipe() {
  const d = S.draft, get = k => String($('#f-' + k).value).trim(), num = (k, low) => Math.max(low, Math.round(+get(k)) || 0);
  const lines = k => get(k).split('\n').map(s => s.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  const r = { id: d.id || 'my-' + Date.now().toString(36), title: get('title'), chef: get('chef') || 'My kitchen', cuisine: get('cuisine') || 'Home', course: get('course'), main: get('main'),
    prep: num('prep', 0), cook: num('cook', 0), wait: num('wait', 0), serves: num('serves', 1), level: +get('level'), about: get('about'), ingredients: lines('ingredients'), steps: lines('steps') };
  if (d.photo) r.photo = d.photo;
  if (!r.title) return toast('Give your dish a name');
  const next = [r, ...S.mine.filter(m => m.id !== r.id)];
  if (!save('mine', next)) return toast(r.photo ? 'There’s no room left in this browser. Try it without the photo' : 'This browser wouldn’t save it. Your text is still here');
  S.mine = next; S.draft = {}; save('draft', {}); rebuild(); cook.id = '';
  if (d.plan) { setPlan(put(S.plan, d.plan.day, d.plan.meal, { id: r.id, title: r.title })); week = d.plan.day; location.hash = 'plan'; return toast(`Saved, and planned for ${dayName(d.plan.day)}`); }
  location.hash = r.id; toast('Dish saved');
}
// Shrinks a photo to the size the app shows, so many fit in the browser.
async function takePhoto(file) {
  if (!file) return;
  try {
    const img = await createImageBitmap(file), c = document.createElement('canvas'), k = Math.max(640 / img.width, 453 / img.height), w = img.width * k, h = img.height * k;
    c.width = 640; c.height = 453; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 453); g.drawImage(img, (640 - w) / 2, (453 - h) / 2, w, h);
    S.draft.photo = c.toDataURL('image/jpeg', .8); save('draft', S.draft); drawAdd();
  } catch { toast('That picture didn’t open. Try a JPEG or a screenshot of it'); }
}

// ---------- deleted recipes ----------

function setHidden(ids) { S.hidden = ids; if (!save('hidden', ids)) toast('This browser isn’t saving, so this will be undone when you leave'); sift(); badge(); }
function drawDeleted() {
  const list = every.filter(r => S.hidden.includes(r.id)).sort((a, b) => a.title.localeCompare(b.title));
  draw($('#page'), `<p><a class="back" href="#recipes">All recipes</a></p><h1>Deleted recipes</h1>
  ${list.length ? `<p class="hint">These don’t show in lists, searches or dinner picks. You can bring any of them back.</p>
  ${list.length > 1 ? '<div class="row"><button data-do="restoreall">Bring all of them back</button></div>' : ''}
  <ul class="deleted">${list.map(r => `<li><a href="#${esc(r.id)}">${picture(r)}<span>${esc(r.title)}<small>${esc(r.cuisine)}</small></span></a><button data-do="restore" data-id="${esc(r.id)}" aria-label="Bring back ${esc(r.title)}">Bring back</button></li>`).join('')}</ul>`
    : '<div class="empty"><h2>Nothing deleted</h2><p>Open a recipe you don’t want and choose Delete.</p></div>'}`);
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
const open = () => location.hash === '#make' ? S.made && prepare(S.made.recipe) : every.find(r => r.id === location.hash.slice(1));
const redraw = () => route(false);
const DO = {
  region({ value }) { const list = value.split('|'), on = S.picks.cuisine || [], rest = on.filter(c => !list.includes(c)); S.picks = { ...S.picks, cuisine: list.every(c => on.includes(c)) ? rest : [...rest, ...list] }; refresh(); },
  morecards() { shown += PAGE; drawBrowse(); },
  emptypantry() { const before = S.pantry; S.pantry = []; save('pantry', []); redraw(); toast('Ingredients removed', () => { S.pantry = before; save('pantry', before); redraw(); }); },
  another() { invent(S.made.turn + 1); },
  askclaude: askClaude,
  keep() {
    const { unused, ...recipe } = S.made.recipe, r = { ...recipe, id: 'my-' + Date.now().toString(36) }, next = [r, ...S.mine];
    if (!save('mine', next)) return toast('This browser wouldn’t save it. Use Copy recipe instead');
    S.mine = next; rebuild(); location.hash = r.id; toast('Saved to your recipes');
  },
  pick({ group, value }) { S.picks = { ...S.picks, [group]: toggle(S.picks[group] || [], value) }; refresh(); },
  onlysaved() { S.onlySaved = !S.onlySaved; refresh(); },
  clear() { S.picks = {}; S.q = $('#q').value = ''; S.onlySaved = false; refresh(); },
  chef({ value }) { S.picks = { chef: [value] }; S.q = $('#q').value = ''; S.onlySaved = false; keepView(); location.hash = 'recipes'; },
  save({ id }) { S.saved = toggle(S.saved, id); save('saved', S.saved); route(false); },
  unpantry({ value }) { S.pantry = S.pantry.filter(p => p !== value); save('pantry', S.pantry); if (!S.pantry.length && S.sort === 'have') S.sort = 'title'; keepView(); redraw(); },
  star({ value }) { const id = cook.id; S.stars = { ...S.stars, [id]: S.stars[id] === +value ? 0 : +value }; save('stars', S.stars); redraw(); },
  tick({ value }) { cook.done.has(value) ? cook.done.delete(value) : cook.done.add(value); redraw(); },
  fewer() { cook.serves = Math.max(1, cook.serves - 1); redraw(); },
  more() { cook.serves = Math.min(100, cook.serves + 1); redraw(); },
  shop() {
    const r = open(), need = r.items.filter(i => !has(S.pantry, i)), before = S.shop;
    setShop([...S.shop.filter(x => x.from !== r.title), ...need.map(i => ({ text: showLine(i, cook.serves / r.serves), from: r.title }))]);
    toast(`${plural(need.length, 'item')} added${need.length < r.items.length ? '. Skipped what you have' : ''}`, () => { setShop(before); });
  },
  week({ value }) { week = addDays(week, +value); drawPlan(); },
  people({ value }) { S.people = Math.min(30, Math.max(1, S.people + +value)); save('people', S.people); drawPlan(); },
  fill({ day, meal }) { askSlot(day, meal); },
  closesheet() { $('#sheet').close(); },
  planrecipe({ id }) { const r = all.find(x => x.id === id); $('#sheet').close(); setPlan(put(S.plan, slot.day, slot.meal, { id, title: r.title })); drawPlan(); },
  plantext() { const title = capital($('#pick-q').value.trim().slice(0, 90)); $('#sheet').close(); setPlan(put(S.plan, slot.day, slot.meal, { title })); drawPlan(); },
  plannew() { $('#sheet').close(); const title = capital($('#pick-q').value.trim().slice(0, 90)); S.draft = { title, course: { Breakfast: 'Breakfast', Dessert: 'Dessert' }[slot.meal] || 'Main', plan: slot }; save('draft', S.draft); location.hash = 'add'; },
  planthis() { askDay(open()); },
  planday() { const r = open(), day = $('#plan-day').value, meal = $('#plan-meal').value; $('#sheet').close(); setPlan(put(S.plan, day, meal, { id: r.id, title: r.title }), `Added to ${meal.toLowerCase()}, ${dayName(day)}`); },
  unplan({ day, meal, n }) { setPlan(drop(S.plan, day, meal, +n), 'Removed from the plan'); drawPlan(); },
  clearweek() { const days = weekOf(week); setPlan(Object.fromEntries(Object.entries(S.plan).filter(([k]) => !days.includes(k))), 'Week cleared'); drawPlan(); },
  filldinners() { setPlan(fillDinners(S.plan, weekOf(week).filter(k => k >= today()), all, { liked: r => S.saved.includes(r.id) || S.stars[r.id] >= 4 || S.mine.some(m => m.id === r.id) }), 'Dinners picked'); drawPlan(); },
  copyplan() { copy(weekOf(week).map(k => [k, itemsOn(S.plan, k)]).filter(x => x[1].length).map(([k, items]) => dateOf(k).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) + '\n' + items.map(x => `${x.meal}: ${recipeOf(x)?.title || x.title}`).join('\n')).join('\n\n'), 'Plan copied'); },
  planshop() {
    const days = weekOf(week), left = days.some(k => k >= today()) ? days.filter(k => k >= today()) : days, from = `Meals for ${short(days[0])} to ${short(days[6])}`, before = S.shop;
    const meals = left.flatMap(k => itemsOn(S.plan, k)).map(recipeOf).filter(r => r?.items.length); if (!meals.length) return toast('Nothing left this week has a recipe with ingredients');
    const lines = weekList(meals, S.people, S.pantry); setShop([...S.shop.filter(x => x.from !== from), ...lines.map(text => ({ text, from }))]);
    location.hash = 'shopping'; toast(`${plural(lines.length, 'item')} for ${plural(meals.length, 'meal')}${left.length < 7 && days.includes(today()) ? ', from today on' : ''}`, () => { setShop(before); route(false); });
  },
  dropphoto() { delete S.draft.photo; save('draft', S.draft); drawAdd(); },
  copy() { const r = open(); copy(asText(r, cook.serves / r.serves), 'Recipe copied'); },
  async awake() {
    try { if (lock) { await lock.release(); lock = null; } else { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; if (open()) redraw(); }); } } catch { toast('Your browser wouldn’t allow that'); }
    if (open()) redraw();
  },
  edit() { const m = S.mine.find(x => x.id === cook.id); S.draft = { ...m, ingredients: m.ingredients.join('\n'), steps: m.steps.join('\n') }; save('draft', S.draft); location.hash = 'add'; },
  remove() { const before = S.mine, back = cook.id; S.mine = before.filter(m => m.id !== back); save('mine', S.mine); rebuild(); location.hash = 'recipes'; toast('Recipe deleted', () => { S.mine = before; save('mine', before); rebuild(); location.hash = back; }); },
  hide() { const r = open(), before = S.hidden; setHidden([...before, r.id]); location.hash = 'recipes'; toast(`${r.title} deleted`, () => { setHidden(before); location.hash = r.id; }); },
  restore({ id }) { setHidden(S.hidden.filter(x => x !== id)); route(false); toast(`${every.find(r => r.id === id).title} is back`); },
  restoreall() { const before = S.hidden; setHidden([]); route(false); toast('All recipes are back', () => { setHidden(before); route(false); }); },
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
function refresh() { shown = PAGE; keepView(); drawBrowse(); }

// If a photo won't load, such as offline before it was ever seen, show the drawing.
document.addEventListener('error', e => { const id = e.target.dataset?.photo, r = id && every.find(x => x.id === id); if (r) e.target.outerHTML = drawing(r); }, true);
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) DO[b.dataset.do](b.dataset); });
$('#q').addEventListener('input', e => { S.q = e.target.value; if (!$('#browse').hidden) refresh(); });
$('#sort').addEventListener('change', e => { S.sort = e.target.value; S.reverse = false; refresh(); });
document.addEventListener('change', e => { if (e.target.id === 'photo-in') takePhoto(e.target.files[0]); });
document.addEventListener('change', e => { if (e.target.id === 'style') { S.style = e.target.value; save('style', S.style); } });
// Enter makes the recipe; Shift+Enter starts a new line.
document.addEventListener('keydown', e => { if (e.target.id === 'make-in' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } });
$('#pick-cuisine').addEventListener('change', e => { if (e.target.value) DO.pick({ group: 'cuisine', value: e.target.value }); });
$('#reverse').addEventListener('click', () => { S.reverse = !S.reverse; refresh(); });
$('#open-filters').addEventListener('click', e => { const on = $('#side').classList.toggle('open'); e.target.setAttribute('aria-expanded', on); });
document.addEventListener('input', e => {
  if (e.target.id === 'pick-q') drawPicks();
  if (e.target.id === 'note') { S.notes = { ...S.notes, [cook.id]: e.target.value }; save('notes', S.notes); }
  if (e.target.form?.id === 'add-form' && e.target.type !== 'file') { for (const k of FIELDS) S.draft[k] = $('#f-' + k).value; save('draft', S.draft); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'food-form') {
    const add = $('#food-in').value.split(',').map(x => x.trim().toLowerCase().slice(0, 40)).filter(x => /[a-z]/i.test(x)); if (!add.length) return;
    S.picks = { ...S.picks, food: [...new Set([...(S.picks.food || []), ...add])] }; $('#food-in').value = ''; refresh();
  } else if (e.target.id === 'make-form') { takeTyped(); invent();
  } else if (e.target.id === 'shop-form') {
    const text = $('#shop-in').value.trim(); if (!text) return;
    setShop([...S.shop, { text, from: 'Other' }]); drawShopping(); $('#shop-in').value = ''; $('#shop-in').focus();
  } else if (e.target.id === 'add-form') submitRecipe();
});

let browseY = 0, was = '';
function route(moved = true) {
  const at = location.hash.slice(1) || 'recipes', r = at === 'make' ? null : open();
  const page = r ? 'recipe' : ['shopping', 'add', 'make', 'plan', 'deleted'].includes(at) ? at : 'recipes';
  if (moved && $('#sheet').open) $('#sheet').close();
  if (moved && was === 'recipes' && page !== 'recipes') browseY = drawnY;
  $('#browse').hidden = $('#finder').hidden = page !== 'recipes'; $('#page').hidden = page === 'recipes';
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + page));
  ({ recipe: () => drawRecipe(r), shopping: drawShopping, add: drawAdd, make: drawMake, plan: drawPlan, deleted: drawDeleted, recipes: drawBrowse })[page]();
  if (moved) { scrollTo(0, page === 'recipes' ? browseY : 0); if (was && page !== 'recipes') $('#page').focus({ preventScroll: true }); }
  was = page;
}
let drawnY = 0;
addEventListener('scroll', () => { if (!$('#browse').hidden) drawnY = scrollY; }, { passive: true });
addEventListener('hashchange', () => route());

shown = PAGE; rebuild(); $('#q').value = S.q; badge(); route();
if ('serviceWorker' in navigator && !embedded && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
