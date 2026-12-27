import { STARTER } from './starter.js';
import { allowed, buildIndex, filmId, joinPairs, mergeLibraries, parseCatalog, parseStarter, parseWords, recommend } from './engine.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('movie-night:' + k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem('movie-night:' + k, JSON.stringify(v)); } catch { /* private mode */ } };

const starter = parseStarter(STARTER);
let library = buildIndex(starter);
let saved = read('saved', []), seen = read('seen', []); // [{ id, title, year }]
let words = [], shown = [], current = null, passed = new Set();

const EXAMPLE = ['cozy', 'funny', 'murder', 'mansion', 'twisty'];
const slots = EXAMPLE.map((w, i) => {
  const input = el('input', { id: `word-${i + 1}`, className: 'slot', placeholder: w, maxLength: 60, enterKeyHint: i < 4 ? 'next' : 'go', autocapitalize: 'none', spellcheck: false });
  input.setAttribute('aria-label', `Word ${i + 1} of 5`);
  $('slots').append(input);
  return input;
});
slots.forEach((input, i) => {
  input.addEventListener('input', () => {
    if (!/[\s,]/.test(input.value)) return keep();
    // A space (or a pasted sentence) moves on to the next line.
    const parts = input.value.split(/[\s,]+/).filter(Boolean), more = /[\s,]$/.test(input.value);
    input.value = parts[0] || '';
    parts.slice(1).forEach((p, j) => { if (slots[i + 1 + j]) slots[i + 1 + j].value = p; });
    if (parts.length) slots[Math.min(4, i + parts.length - (more ? 0 : 1))].focus();
    keep();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && i < 4 && input.value && !slots[i + 1].value) { e.preventDefault(); slots[i + 1].focus(); }
    if (e.key === 'Backspace' && !input.value && i) { e.preventDefault(); slots[i - 1].focus(); }
  });
});
const keep = () => write('words', slots.map(s => s.value));
read('words', []).forEach((w, i) => { if (slots[i]) slots[i].value = w; });

function options() {
  const [from, to] = $('era').value.split('-').map(Number);
  return { family: $('family').checked, maxMinutes: +$('length').value || 0, from: from || 0, to: to || 0, skip: new Set([...seen.map(s => s.id), ...passed]) };
}

const time = m => m ? `${Math.floor(m / 60)}h ${m % 60}m` : '';
const facts = f => [f.year || '', time(f.minutes), f.rating === 'NR' ? 'Not rated' : f.rating, f.genres.join(', ')].filter(Boolean).join(' · ');

function search() {
  const typed = parseWords(slots.map(s => s.value).join(' '));
  words = joinPairs(library, typed);
  if (!words.length) { say('Type at least one word', 'A mood, a place, an animal, a decade, an actor. Five words give the best match.'); slots[0].focus(); return; }
  const { results, unknown } = recommend(library, words, options(), 6);
  shown = results;
  if (!results.length) {
    say('Nothing fits', unknown.length === words.length ? `The library has no match for ${unknown.join(', ')}. Try simpler words.` : 'Loosen the length, year or kids setting, or change a word.');
    return;
  }
  show(results[0], unknown);
}

function say(title, text) { $('result').replaceChildren(el('div', { className: 'pick' }, el('h2', { textContent: title }), el('p', { className: 'pitch', textContent: text }))); reveal(); }
const reveal = () => $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });

function show(r, unknown = []) {
  current = r;
  const f = r.film, id = filmId(f), q = encodeURIComponent(`${f.title} ${f.year || ''}`.trim());
  const why = el('p', { className: 'why' });
  if (r.hits.length) why.append('Matches ', el('b', { textContent: r.hits.join(', ') }), unknown.length ? `. No film in the library matches ${unknown.join(', ')}.` : '.');
  const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener' });
  const isSaved = saved.some(s => s.id === id);
  const others = shown.filter(x => x !== r);
  $('result').replaceChildren(
    el('article', { className: 'pick' },
      el('h2', { textContent: f.title }),
      el('p', { className: 'facts', textContent: facts(f) }),
      f.pitch ? el('p', { className: 'pitch', textContent: f.pitch }) : null,
      f.people?.length ? el('p', { className: 'facts', textContent: `With ${f.people.slice(0, 5).join(', ')}` }) : null,
      r.hits.length ? why : null,
      el('div', { className: 'actions' },
        el('button', { type: 'button', className: 'primary', textContent: isSaved ? 'On my list' : 'Add to my list', disabled: isSaved, onclick: () => { saved.unshift({ id, title: f.title, year: f.year }); store(); show(r, unknown); } }),
        el('button', { type: 'button', textContent: 'Not this one', onclick: () => { passed.add(id); again(); } }),
        el('button', { type: 'button', textContent: 'Seen it', onclick: () => { seen.unshift({ id, title: f.title, year: f.year }); saved = saved.filter(s => s.id !== id); store(); again(); } }),
        link('Where to watch', `https://www.justwatch.com/us/search?q=${encodeURIComponent(f.title)}`),
        link('Trailer', `https://www.youtube.com/results?search_query=${q}%20trailer`))),
    others.length ? el('div', { className: 'more' }, el('h3', { textContent: 'Also close' }),
      el('ul', {}, ...others.map(o => el('li', {}, el('button', { type: 'button', onclick: () => show(o, unknown) },
        el('strong', { textContent: o.film.title }), el('span', { textContent: [o.film.year, time(o.film.minutes), o.hits.join(', ')].filter(Boolean).join(' · ') })))))) : '');
  reveal();
}
const again = () => words.length ? search() : surprise();

function surprise() {
  words = [];
  const o = options(), pool = library.films.filter(f => f.picked && allowed(f, o));
  shown = [];
  if (!pool.length) return say('Nothing fits', 'Loosen the length, year or kids setting.');
  show({ film: pool[Math.floor(Math.random() * pool.length)], hits: [] });
}

function store() { write('saved', saved); write('seen', seen); drawList(); }
function drawList() {
  $('list-count').textContent = saved.length;
  const row = (s, from) => el('li', {}, el('span', { textContent: s.year ? `${s.title} (${s.year})` : s.title }), el('div', {},
    from === 'saved' ? el('button', { type: 'button', textContent: 'Seen it', onclick: () => { saved = saved.filter(x => x.id !== s.id); seen.unshift(s); store(); } }) : null,
    el('button', { type: 'button', textContent: 'Remove', onclick: () => { if (from === 'saved') saved = saved.filter(x => x.id !== s.id); else seen = seen.filter(x => x.id !== s.id); store(); } })));
  $('list-body').replaceChildren(
    el('h3', { textContent: 'To watch' }), saved.length ? el('ul', {}, ...saved.map(s => row(s, 'saved'))) : el('p', { textContent: 'Movies you add show up here.' }),
    el('h3', { textContent: 'Seen' }), seen.length ? el('ul', {}, ...seen.map(s => row(s, 'seen'))) : el('p', { textContent: 'Movies you mark as seen are never suggested again.' }));
}

$('form').addEventListener('submit', e => { e.preventDefault(); passed = new Set(); document.activeElement?.blur(); search(); });
$('surprise').addEventListener('click', surprise);
$('clear').addEventListener('click', () => { slots.forEach(s => { s.value = ''; }); keep(); words = []; passed = new Set(); $('result').replaceChildren(); slots[0].focus(); });
$('open-list').addEventListener('click', () => $('list').showModal());
$('close-list').addEventListener('click', () => $('list').close());
drawList();

const count = n => n.toLocaleString('en-US');
const note = t => { $('library').textContent = t; };
const parts = {}; // file name -> films, or a promise for them
const getPart = name => parts[name] ??= fetch(`data/${name}.tsv`).then(async r => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return parseCatalog(await r.text());
}).catch(e => { delete parts[name]; throw e; });

async function loadCatalog() {
  const deep = $('deep').checked;
  note(deep ? 'Loading the rare films too. You can pick a movie already.' : 'Loading the catalog. You can pick a movie already.');
  try {
    const main = await getPart('films'), more = deep ? await getPart('films-more') : [];
    if (deep !== $('deep').checked) return; // switched while loading
    library = buildIndex(mergeLibraries(starter, more.length ? main.concat(more) : main));
    note(`${count(library.films.length)} movies in the library, ${count(starter.length)} of them hand-tagged for mood.${deep ? '' : ' Turn on Dig deeper for the rare ones.'} Catalog data from Wikidata.`);
  } catch {
    note(`The ${deep ? 'rare films' : 'catalog'} did not load. ${count(library.films.length)} movies are ready; reload when you are online for the rest.`);
  }
}
$('deep').addEventListener('change', loadCatalog);
loadCatalog();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
