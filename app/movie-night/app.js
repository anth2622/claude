import { ALSO, ANIMALS, STARTER } from './starter.js';
import { allowed, buildIndex, complaint, detail, features, filmId, likes, mergeLibraries, parseCatalog, parseStarter, REASONS, recommend, strictest, tagAnimals, tasteOf, understand } from './engine.js';
import { bestOffers, makeTmdb } from './streaming.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };
const button = (text, onclick, props = {}) => el('button', { type: 'button', textContent: text, onclick, ...props });
const toggle = (text, on, onclick) => { const b = button(text, onclick); b.setAttribute('aria-pressed', on); return b; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('movie-night:' + k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem('movie-night:' + k, JSON.stringify(v)); } catch { /* private mode */ } };

const starter = parseStarter(STARTER);
let library = buildIndex(starter);

// Everything here stays on this device.
let people = read('people', [{ id: 'me', name: 'Me', limit: '' }]);
let watching = read('watching', ['me']);
let saved = read('saved', []); // [{ id, title, year, features }]
let seen = read('seen', []); // the same, plus thumbs: { person id: 1 | -1 | 0 }
let misses = read('misses', []); // bad picks: { id, title, year, why, features, who: [person ids] }
let wordsBy = read('words', {}); // 'all' or a person id -> words
let tmdbKey = read('tmdb', ''), region = read('region', 'US'), chosen = read('services', []); // [{ id, name }]
$('rentals').checked = read('rentals', false);

let tmdb = tmdbKey ? makeTmdb({ key: tmdbKey, region }) : null;
let tab = 'all', lists = [], shown = [], passed = new Set(), turn = 0;
const audience = () => people.filter(p => watching.includes(p.id));

// ---- The lines: each holds a word or a whole sentence. There is always an empty one after the last.

const EXAMPLE = ['Something funny', 'with a dog in it', 'not too sad'], MAX = 12;
const slots = [];
const keep = () => { wordsBy[tab] = slots.map(s => s.value.trim()).filter(Boolean); write('words', wordsBy); };
function rows(n) {
  while (slots.length > n) slots.pop().parentElement.remove();
  while (slots.length < n) addRow(slots.length);
}
const grow = () => rows(Math.max(slots.length, Math.min(MAX, slots.findLastIndex(s => s.value.trim()) + 2)));
function fit(line) {
  line.nextElementSibling.hidden = !line.value;
  // short words big, sentences smaller and as tall as they need
  const n = (line.value || line.placeholder).length;
  line.classList.toggle('mid', n > 10 && n <= 24);
  line.classList.toggle('long', n > 24);
  line.style.height = 'auto';
  line.style.height = `${line.scrollHeight + 3}px`;
}
function addRow(i) {
  const line = el('textarea', { id: `line-${i + 1}`, className: 'slot', rows: 1, placeholder: EXAMPLE[i] || '+', maxLength: 300, enterKeyHint: 'next' });
  line.setAttribute('aria-label', `Line ${i + 1}${i ? ', optional' : ''}`);
  line.addEventListener('input', () => {
    if (/\n/.test(line.value)) line.value = line.value.replace(/\s*\n\s*/g, ' '); // pasted line breaks
    grow(); fit(line); keep();
  });
  line.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      // Enter goes to the next line; on an empty line, or the last one, it picks.
      if (line.value.trim() && slots[i + 1]) slots[i + 1].focus(); else $('form').requestSubmit();
    }
    if (e.key === 'Backspace' && !line.value && i) { e.preventDefault(); slots[i - 1].focus(); }
  });
  slots.push(line);
  const x = button('\u00d7', () => { line.value = ''; fit(line); keep(); line.focus(); }, { className: 'erase', hidden: true });
  x.setAttribute('aria-label', `Erase line ${i + 1}`);
  x.addEventListener('pointerdown', e => e.preventDefault()); // keeps the phone keyboard open
  $('slots').append(el('div', { className: 'line' }, line, x));
  fit(line);
}
addEventListener('resize', () => slots.forEach(fit));
document.fonts?.ready.then(() => slots.forEach(fit));
function openTab(id) {
  tab = id;
  const words = (wordsBy[id] || []).filter(Boolean).slice(0, MAX);
  rows(Math.max(EXAMPLE.length, Math.min(MAX, words.length + 1)));
  slots.forEach((s, i) => { s.value = words[i] || ''; fit(s); });
  $('prompt').textContent = id === 'all' ? 'Tonight feels like' : (n => n === 'Me' ? 'I feel like' : `${n} feels like`)(people.find(p => p.id === id).name);
  drawTabs();
}

// ---- Who's watching

function drawPeople() {
  $('people').replaceChildren(...people.map(p => el('span', {},
    toggle(p.limit ? `${p.name} (${p.limit})` : p.name, watching.includes(p.id), () => {
      watching = watching.includes(p.id) ? watching.filter(x => x !== p.id) : [...watching, p.id];
      write('watching', watching); drawPeople();
    }),
    button('Edit', () => editPerson(p), { className: 'edit', ariaLabel: `Edit ${p.name}` }))),
    button('Add person', () => editPerson(null)));
  // Someone who is not watching has no say tonight.
  if (tab !== 'all' && (audience().length < 2 || !watching.includes(tab))) openTab('all'); else drawTabs();
}
function drawTabs() {
  const a = audience();
  $('tabs').replaceChildren(...(a.length < 2 ? [] : [{ id: 'all', name: 'Shared words' }, ...a.map(p => ({ id: p.id, name: p.name === 'Me' ? 'My words' : `${p.name}'s words` }))]
    .map(t => toggle(t.name, t.id === tab, () => openTab(t.id)))));
}
let editing = null;
function editPerson(p) {
  editing = p;
  $('person-title').textContent = p ? `Edit ${p.name}` : 'Add a person';
  $('person-name').value = p?.name || ''; $('person-limit').value = p?.limit || '';
  $('person-remove').hidden = !p || people.length < 2;
  $('person').showModal();
}
$('person-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('person-name').value.trim(), limit = $('person-limit').value;
  if (!name) return;
  if (editing) Object.assign(editing, { name, limit });
  else { const id = 'p' + Date.now().toString(36); people.push({ id, name, limit }); watching.push(id); }
  write('people', people); write('watching', watching); drawPeople(); $('person').close();
});
$('person-cancel').addEventListener('click', () => $('person').close());
$('person-remove').addEventListener('click', () => {
  people = people.filter(p => p !== editing); watching = watching.filter(x => x !== editing.id); delete wordsBy[editing.id];
  write('people', people); write('watching', watching); write('words', wordsBy); drawPeople(); $('person').close();
});

// ---- Picking

function options() {
  const [from, to] = $('era').value.split('-').map(Number), a = audience();
  return {
    maxRating: strictest([$('rating').value, ...a.map(p => p.limit)]), maxMinutes: +$('length').value || 0, from: from || 0, to: to || 0,
    // Seen by anyone on the couch counts as seen.
    deep: $('deep').checked, day: new Date().toDateString(),
    kids: a.some(p => p.limit === 'G' || p.limit === 'PG'),
    skip: new Set([...misses.filter(m => !a.length || a.some(p => m.who.includes(p.id))).map(m => m.id), ...seen.filter(s => !a.length || a.some(p => p.id in s.thumbs)).map(s => s.id), ...passed]),
    tastes: a.map(p => tasteOf([...seen.filter(s => s.thumbs[p.id]).map(s => ({ thumb: s.thumbs[p.id], features: s.features })),
      ...misses.filter(m => m.who.includes(p.id)).map(m => ({ thumb: -1, features: m.features }))])),
  };
}
const time = m => m ? [m >= 60 && `${Math.floor(m / 60)}h`, m % 60 && `${m % 60}m`].filter(Boolean).join(' ') : '';
const facts = f => [f.year || '', time(f.minutes), f.rating === 'NR' ? 'Not rated' : f.rating, f.genres.join(', ')].filter(Boolean).join(' · ');
const names = list => list.map(p => p.name).join(', ');

function search() {
  const ids = audience().length > 1 ? ['all', ...audience().map(p => p.id)] : ['all'];
  const typed = ids.map(id => wordsBy[id] || []).filter(w => w.length);
  if (!typed.length) { lists = []; say('Type a line first', 'A mood, a place, an actor, or a sentence like "a funny heist in Paris, nothing violent".'); slots[0].focus(); return; }
  lists = typed.map(t => understand(library, t));
  if (!lists.some(q => q.words.length || q.like.length)) {
    const missing = lists.flatMap(q => q.unknown);
    say('Say a little more', missing.length ? `The library has no match for ${missing.join(', ')}. Try simpler words.` : 'Add something you do want: a mood, a place, a kind of story, or "like" and a movie you enjoyed.');
    return;
  }
  lists = lists.filter(q => q.words.length || q.like.length || q.avoid.length || q.maxMinutes || q.maxRating);
  const { results, unknown } = recommend(library, lists, options(), chosen.length ? 300 : 6);
  if (results.length) return present(results, unknown);
  say('Nothing fits', 'Loosen the length, year or rating limit, or change a line.');
}
function surprise() {
  lists = [];
  const o = options(), pool = library.films.filter(f => (o.deep ? detail(f) > .6 : f.picked) && allowed(f, o)).map(film => ({ film, hits: [], at: Math.random() + o.tastes.reduce((n, t) => n + likes(t, film), 0) / (o.tastes.length || 1) })).sort((a, b) => b.at - a.at);
  if (!pool.length) return say('Nothing fits', 'Loosen the length, year or rating limit.');
  present(chosen.length ? pool : pool.slice(0, 1), []);
}
const again = () => lists.length ? search() : surprise();

// With services chosen, goes down the ranking until six films are on them.
async function present(ranked, unknown) {
  const mine = ++turn;
  if (!chosen.length || !tmdb) { shown = ranked.slice(0, 6); return show(shown[0], unknown); }
  const found = [], ids = chosen.map(s => s.id);
  say('Checking your services', names(chosen));
  try {
    for (let i = 0; i < ranked.length && found.length < 6; i += 10) {
      const batch = ranked.slice(i, i + 10), got = await Promise.all(batch.map(r => tmdb.details(r.film)));
      if (mine !== turn) return;
      batch.forEach((r, j) => { if (bestOffers(got[j], ids, $('rentals').checked).length) found.push(r); });
    }
  } catch (e) {
    if (mine === turn) say('Could not check streaming', `${e.status ? e.message : 'TMDB could not be reached.'} Clear your streaming choices to pick without it.`);
    return;
  }
  shown = found.slice(0, 6);
  if (shown.length) show(shown[0], unknown);
  else say('Not on your services', `None of the ${ranked.length} closest matches is on ${names(chosen)}. Add a service, count rentals, or change a line.`);
}

function say(title, text) { $('result').replaceChildren(el('div', { className: 'pick' }, el('div', {}, el('h2', { textContent: title }), el('p', { className: 'pitch', textContent: text })))); reveal(); }
const reveal = () => $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
const entry = f => ({ id: filmId(f), title: f.title, year: f.year, features: features(f) });
const link = (text, href) => el('a', { textContent: text, href, target: '_blank', rel: 'noopener' });

function show(r, unknown = []) {
  const mine = ++turn, f = r.film, id = filmId(f);
  const why = el('p', { className: 'why' });
  if (r.hits.length) why.append('Matches ', el('b', { textContent: r.hits.join(', ') }), unknown.length ? `. No film in the library matches ${unknown.join(', ')}.` : '.');
  const wished = [...new Set(lists.flatMap(q => [...q.words, ...q.like.map(l => `like ${l.title}`)]))].filter(w => !r.hits.includes(w));
  if (r.hits.length && wished.length) why.append(` Missed: ${wished.join(', ')}.`);
  const avoided = [...new Set(lists.flatMap(q => q.avoid))], most = Math.min(...lists.map(q => q.maxMinutes || Infinity));
  if (r.hits.length && avoided.length) why.append(` Avoiding ${avoided.join(', ')}.`);
  const o = options(), cap = strictest([o.maxRating, ...lists.map(q => q.maxRating)]);
  if (o.deep) why.append(' Well-known movies left out.');
  if (cap) why.append(` Rated ${cap}${cap === 'G' ? '' : ' or milder'}.`);
  if (r.hits.length && most < Infinity) why.append(` Under ${time(most)}.`);
  const isSaved = saved.some(s => s.id === id), others = shown.filter(x => x !== r);
  const pitch = el('p', { className: 'pitch', textContent: f.pitch || '', hidden: !f.pitch });
  const watch = el('p', { className: 'watch', role: 'status' });
  const card = el('article', { className: 'pick' }, el('div', {},
    el('h2', { textContent: f.title }), el('p', { className: 'facts', textContent: facts(f) }), pitch,
    f.people?.length ? el('p', { className: 'facts', textContent: `With ${f.people.slice(0, 5).join(', ')}` }) : null,
    r.hits.length ? why : null, watch,
    el('div', { className: 'actions' },
      button(isSaved ? 'On my list' : 'Add to my list', () => { saved.unshift(entry(f)); store(); show(r, unknown); }, { className: 'primary', disabled: isSaved }),
      button('Not tonight', () => { passed.add(id); again(); }),
      button('Bad pick', () => askWhy(f)),
      button('Seen it', () => askThumbs(f)),
      link('All watch options', `https://www.justwatch.com/${region.toLowerCase()}/search?q=${encodeURIComponent(f.title)}`),
      link('Trailer', `https://www.youtube.com/results?search_query=${encodeURIComponent(`${f.title} ${f.year || ''} trailer`)}`))));
  $('result').replaceChildren(card, others.length ? el('div', { className: 'more' }, el('h3', { textContent: 'Also close' }),
    el('ul', {}, ...others.map(o => el('li', {}, el('button', { type: 'button', onclick: () => show(o, unknown) },
      el('strong', { textContent: o.film.title }), el('span', { textContent: [o.film.year, time(o.film.minutes), o.hits.join(', ')].filter(Boolean).join(' · ') })))))) : '');
  reveal();
  if (!tmdb) { watch.append(button('Show where it is streaming', openServices)); return; }
  watch.textContent = 'Checking where it is streaming';
  tmdb.details(f).then(d => {
    if (mine !== turn) return;
    if (!d) { watch.textContent = 'TMDB has no streaming listing for this one.'; return; }
    if (d.poster) card.prepend(el('img', { className: 'poster', src: d.poster, alt: '' }));
    if (!f.pitch && d.overview) { pitch.textContent = d.overview; pitch.hidden = false; }
    const line = (label, list) => list.length ? [el('b', { textContent: label + ' ' }), names(list.slice(0, 8)) + (list.length > 8 ? ` and ${list.length - 8} more` : ''), el('br')] : [];
    const on = line('Streaming on', d.stream), pay = line('Rent or buy on', d.rent);
    watch.replaceChildren(...(on.length || pay.length ? [...on, ...pay] : ['Not streaming or for rent in your country right now.']), el('small', { textContent: 'Streaming data by JustWatch' }));
  }, e => { if (mine === turn) watch.textContent = e.status ? e.message : 'Streaming options need a connection.'; });
}

// ---- Seen it, and thumbs

function markSeen(film, thumbs) {
  const e = film.features ? film : entry(film);
  seen = [{ ...e, thumbs }, ...seen.filter(s => s.id !== e.id)];
  saved = saved.filter(s => s.id !== e.id);
  store();
}
const thumbRow = (p, s) => {
  const set = t => { s.thumbs[p.id] = s.thumbs[p.id] === t ? 0 : t; store(); };
  return [toggle('Liked it', s.thumbs[p.id] === 1, () => set(1)), toggle('Not for me', s.thumbs[p.id] === -1, () => set(-1))];
};
function askThumbs(film) {
  turn++;
  const who = audience().length ? audience() : people;
  markSeen(film, Object.fromEntries(who.map(p => [p.id, 0])));
  const id = filmId(film);
  const draw = () => {
    const s = seen.find(x => x.id === id), rate = el('div', { className: 'rate' });
    if (s) rate.append(...who.map(p => {
      const row = el('div', {}, el('span', { textContent: p.name }), ...thumbRow(p, s));
      row.addEventListener('click', () => draw());
      return row;
    }));
    $('result').replaceChildren(el('div', { className: 'pick' }, el('div', {}, el('h2', { textContent: `How was ${film.title}?` }),
      el('p', { className: 'pitch', textContent: 'Answers shape future picks for each person.' }), rate, el('div', { className: 'actions' }, button('Next pick', again, { className: 'primary' })))));
  };
  draw(); reveal();
}

// A bad pick teaches the people watching, without marking the movie as seen.
function askWhy(film) {
  turn++;
  const who = audience().length ? audience() : people;
  const learn = why => {
    misses.unshift({ id: filmId(film), title: film.title, year: film.year, why, features: why === 'Not for kids' ? [] : complaint(film, why), who: who.map(p => p.id) });
    store(); again();
  };
  $('result').replaceChildren(el('div', { className: 'pick' }, el('div', {}, el('h2', { textContent: `What was wrong with ${film.title}?` }),
    el('p', { className: 'pitch', textContent: `Your answer steers future picks for ${who.map(p => p.name === 'Me' ? 'you' : p.name).join(', ')}.` }),
    el('div', { className: 'actions' }, ...Object.keys(REASONS).map(why => button(why, () => learn(why))),
      button('Not for kids', () => { $('rating').value = strictest([$('rating').value, 'PG']); learn('Not for kids'); })),
    el('p', { className: 'facts', textContent: '"Not for kids" also turns on the PG limit for tonight. To make it permanent, set a limit for your child under Who\'s watching.' }))));
  reveal();
}

function store() {
  write('misses', misses);
  write('saved', saved); write('seen', seen); drawList();
}
function drawList() {
  $('list-count').textContent = saved.length;
  const label = s => el('span', { textContent: s.year ? `${s.title} (${s.year})` : s.title });
  $('list-body').replaceChildren(
    el('h3', { textContent: 'To watch' }), saved.length ? el('ul', {}, ...saved.map(s => el('li', {}, label(s), el('div', {},
      button('Seen it', () => markSeen(s, Object.fromEntries((audience().length ? audience() : people).map(p => [p.id, 0])))),
      button('Remove', () => { saved = saved.filter(x => x !== s); store(); }))))) : el('p', { textContent: 'Movies you add show up here.' }),
    el('h3', { textContent: 'Seen' }), seen.length ? el('ul', {}, ...seen.map(s => el('li', {}, label(s), button('Remove', () => { seen = seen.filter(x => x !== s); store(); }),
      el('div', { className: 'rate', style: 'flex: 1 1 100%; display: grid; margin: 0' }, ...people.filter(p => p.id in s.thumbs).map(p => el('div', {}, el('span', { textContent: p.name }), ...thumbRow(p, s))))))) : el('p', { textContent: 'Movies someone has seen are not suggested to them again.' }),
    ...(misses.length ? [el('h3', { textContent: 'Bad picks' }), el('ul', {}, ...misses.map(m => el('li', {}, el('span', { textContent: `${m.title} (${m.why.toLowerCase()})` }), button('Undo', () => { misses = misses.filter(x => x !== m); store(); }))))] : []));
}

// ---- Streaming services and settings

let services = tmdb ? read('service-list', []) : []; // remembered so the buttons show at once
function drawChosen() {
  write('services', chosen);
  $('streaming-now').textContent = chosen.length ? `(only ${chosen.length < 4 ? names(chosen) : `${chosen.length} services`})` : '(any)';
  const on = new Set(chosen.map(s => s.id)), top = services.slice(0, 8);
  const quick = [...top, ...chosen.filter(c => !top.some(t => t.id === c.id))];
  $('quick').replaceChildren(...quick.map(s => toggle(s.name, on.has(s.id), () => choose(s, !on.has(s.id)))),
    button(services.length ? `All ${services.length} services` : 'Choose services', openServices, { id: 'open-services' }));
}
function choose(s, on) { chosen = on ? [...chosen, s] : chosen.filter(x => x.id !== s.id); drawChosen(); }
async function loadServices() { services = await tmdb.services(); write('service-list', services); drawChosen(); }
function drawServices() {
  const q = $('service-find').value.trim().toLowerCase(), on = new Set(chosen.map(s => s.id));
  $('service-list').replaceChildren(...services.filter(s => s.name.toLowerCase().includes(q)).sort((a, b) => on.has(b.id) - on.has(a.id)).map(s => el('label', { className: 'check' },
    el('input', { type: 'checkbox', id: `service-${s.id}`, checked: on.has(s.id), onchange: e => choose(s, e.target.checked) }), s.name)));
}
async function openServices() {
  if (!$('services').open) $('services').showModal();
  const noteEl = $('services-note');
  $('services-body').hidden = true; $('setup-form').hidden = !!tmdb; noteEl.textContent = '';
  if (!tmdb) return;
  noteEl.textContent = 'Loading every service in your country';
  try {
    await loadServices();
    noteEl.textContent = `${services.length} services. Picks will come only from the ones you tick; tick none for any.`;
    $('services-body').hidden = false; drawServices();
  } catch (e) { noteEl.textContent = e.status ? e.message : 'The list needs a connection. Try again when you are online.'; }
}
$('app-url').textContent = location.origin + location.pathname;
$('setup-form').addEventListener('submit', async e => { e.preventDefault(); if ($('setup-key').value.trim() && await saveKey($('setup-key').value, region, $('setup-note'))) openServices(); });
$('close-services').addEventListener('click', () => $('services').close());
$('service-find').addEventListener('input', drawServices);
$('services-clear').addEventListener('click', () => { chosen = []; drawChosen(); drawServices(); });
$('rentals').addEventListener('change', () => write('rentals', $('rentals').checked));

const COUNTRIES = 'US CA GB IE AU NZ DE FR ES IT NL SE NO DK FI PT BR MX AR IN JP KR ZA'.split(' ');
const countryName = new Intl.DisplayNames(['en'], { type: 'region' });
if (!COUNTRIES.includes(region)) region = 'US';
$('region').append(...COUNTRIES.map(c => el('option', { value: c, textContent: countryName.of(c) })));
function openSettings() { $('tmdb-key').value = tmdbKey; $('region').value = region; $('settings-note').textContent = ''; $('settings').showModal(); }
$('open-settings').addEventListener('click', openSettings);
$('close-settings').addEventListener('click', () => $('settings').close());
async function saveKey(text, where, noteEl) {
  const key = text.trim(), next = key ? makeTmdb({ key, region: where }) : null;
  noteEl.textContent = 'Checking';
  try {
    const list = next ? await next.services() : [];
    if (where !== region || !key) chosen = []; // service lists differ by country
    tmdb = next; tmdbKey = key; region = where; services = list;
    write('tmdb', key); write('region', region); write('service-list', services); drawChosen();
    noteEl.textContent = key ? `Works. ${list.length} services available.` : 'Saved without a key.';
    return true;
  } catch (err) { noteEl.textContent = err.status ? err.message : 'TMDB could not be reached. Nothing was changed.'; return false; }
}
$('settings-form').addEventListener('submit', e => { e.preventDefault(); saveKey($('tmdb-key').value, $('region').value, $('settings-note')); });

// ---- Page

$('form').addEventListener('submit', e => { e.preventDefault(); passed = new Set(); document.activeElement?.blur(); search(); });
$('surprise').addEventListener('click', surprise);
$('clear').addEventListener('click', () => { slots.forEach(s => { s.value = ''; fit(s); }); rows(EXAMPLE.length); keep(); passed = new Set(); turn++; $('result').replaceChildren(); slots[0].focus(); });
$('open-list').addEventListener('click', () => $('list').showModal());
$('close-list').addEventListener('click', () => $('list').close());
drawPeople(); openTab('all'); drawChosen(); drawList();
if (tmdb) loadServices().catch(() => {}); // keeps the remembered list when offline

const count = n => n.toLocaleString('en-US');
const note = t => { $('library').textContent = t; };
const parts = {}; // file name -> films, or a promise for them
const getPart = name => parts[name] ??= fetch(`data/${name}.tsv`).then(async r => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return parseCatalog(await r.text());
}).catch(e => { delete parts[name]; throw e; });

async function loadCatalog() {
  const deep = $('deep').checked;
  note(deep ? 'Loading the rarest films. Deep cuts work already.' : 'Loading the catalog. You can pick a movie already.');
  try {
    const main = await getPart('films'), more = deep ? await getPart('films-more') : [];
    if (deep !== $('deep').checked) return; // switched while loading
    library = buildIndex(tagAnimals(mergeLibraries(starter, more.length ? main.concat(more) : main, ALSO), ANIMALS));
    note(`${count(library.films.length)} movies in the library, ${count(starter.length)} of them hand-tagged for mood.${deep ? '' : ' Turn on Deep cuts for lesser-known ones.'} Catalog data from Wikidata.`);
  } catch {
    note(`The ${deep ? 'rare films' : 'catalog'} did not load. ${count(library.films.length)} movies are ready; reload when you are online for the rest.`);
  }
}
$('deep').addEventListener('change', loadCatalog);
loadCatalog();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const updating = !!navigator.serviceWorker.controller; // false on the very first visit
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    // A home screen app resumes without reloading, so look for a new version each time it comes back.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
