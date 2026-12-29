import { LIBRARY } from './library.js';
import { find, searchYouTube, youtubeLink } from './search.js';

const GROUPS = [['snoopy', 'Snoopy and friends'], ['animals', 'Animals'], ['characters', 'Cartoon and game characters'], ['fantasy', 'Dragons, castles, unicorns'],
  ['people', 'People and anime'], ['nature', 'Flowers, trees, sunsets'], ['go', 'Cars, trucks, rockets'], ['sports', 'Sports'], ['food', 'Food'],
  ['holidays', 'Holidays'], ['skills', 'Drawing skills']];
const SHORT = { characters: 'Characters', fantasy: 'Fantasy', people: 'People', nature: 'Nature', go: 'Things that go', skills: 'Skills', snoopy: 'Snoopy' };

// Ways to narrow a big topic: [address, name, words a tutorial needs one of].
const NARROW = { snoopy: [['outfits', 'Outfits', 'outfit ace cool'], ['places', 'Doghouse and outdoors', 'doghouse snow leaves garden patch hiking baseball bicycle'],
  ['christmas', 'Christmas', 'christmas'], ['halloween', 'Halloween', 'halloween'], ['valentine', 'Hearts', 'valentine'],
  ['holidays', 'More holidays', 'thanksgiving easter lunar'], ['woodstock', 'Woodstock', 'woodstock'], ['charlie', 'Charlie Brown', 'charlie'],
  ['dancing', 'Dancing', 'dancing'], ['sleeping', 'Sleeping', 'nap'], ['paint', 'Painting and pixel art', 'paint pixel pastel']] };

const $ = id => document.getElementById(id);
const main = $('main');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('draw-along-' + k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem('draw-along-' + k, JSON.stringify(v)); } catch { /* private mode: works, just doesn't remember */ } };

let saved = load('saved', []);
let key = load('key', '');
let player, lastList = [], view = 0;
const live = new Map();                                    // prompt -> videos, so going back doesn't spend another search
const known = new Map(LIBRARY.map(v => [v.id, v]));
for (const v of saved) if (!known.has(v.id)) known.set(v.id, v);

const card = v => `<div class="card"><a href="#/watch/${esc(v.id)}"><div class="pic"><span aria-hidden="true">${esc(v.words?.split(' ')[0] || 'Draw')}</span>
  <img src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="" loading="lazy"></div><b>${esc(v.title)}</b><small>${esc(v.by)}</small></a></div>`;
const grid = list => `<div class="grid">${list.map(card).join('')}</div>`;
const topics = now => `<div class="topics">${GROUPS.map(([id, name]) => `<a href="#/topic/${id}"${id === now ? ' aria-current="page"' : ''}>${SHORT[id] || name}</a>`).join('')}</div>`;

function home() {
  lastList = [];
  main.innerHTML = topics() + GROUPS.map(([id, name]) => {
    const all = LIBRARY.filter(v => v.group === id), subjects = new Set();
    // One of each subject first, so the shelf shows the variety.
    const pick = [...all.filter(v => !subjects.has(v.words) && subjects.add(v.words)), ...all].filter((v, i, a) => a.indexOf(v) === i);
    return `<section><div class="head"><h2>${name}</h2><a href="#/topic/${id}">See all ${all.length}</a></div>${grid(pick.slice(0, id === 'snoopy' ? 8 : 4))}</section>`;
  }).join('');
}

function topic(path) {
  const [id, part] = path.split('/');
  const g = GROUPS.find(([x]) => x === id);
  if (!g) return home();
  const narrow = NARROW[id] || [], now = narrow.find(([x]) => x === part);
  const wanted = now?.[2].split(' ');
  lastList = LIBRARY.filter(v => v.group === id && (!wanted || v.words.split(' ').some(w => wanted.includes(w))));
  const chip = (to, name, on) => `<a href="#/topic/${id}${to}"${on ? ' aria-current="true"' : ''}>${name}</a>`;
  main.innerHTML = topics(id) + `<h1>${g[1]}</h1>${narrow.length ? `<div class="narrow">${chip('', 'All', !now)}${narrow.map(n => chip('/' + n[0], n[1], n === now)).join('')}</div>` : ''}<p class="note">${tally(lastList.length)}</p>` + grid(lastList);
  main.querySelector('[aria-current]').scrollIntoView({ block: 'nearest', inline: 'center' });
}

function savedPage() {
  lastList = saved;
  main.innerHTML = '<h1>Saved</h1>' + (saved.length ? grid(saved) : '<p class="note">Nothing saved yet. Open a tutorial and press Save to keep it here.</p><a class="go" href="#/topic/snoopy">Start with Snoopy</a>');
}

const tally = n => `${n} ${n === 1 ? 'tutorial' : 'tutorials'}`;
const moreLink = prompt => `<a class="quiet" href="${esc(youtubeLink(prompt))}" target="_blank" rel="noopener">Search on YouTube</a>`;

async function results(prompt) {
  const mine = view;
  $('prompt').value = prompt;
  const { exact, close } = find(prompt, LIBRARY);
  const h1 = `<h1>${esc(prompt)}</h1>`;
  const showLive = found => {
    found.forEach(v => { if (!known.has(v.id)) known.set(v.id, v); });
    const list = [...exact, ...found.filter(v => !exact.some(e => e.id === v.id))];
    lastList = list;
    main.innerHTML = h1 + (list.length ? `<p class="note">${tally(list.length)}</p>${grid(list)}`
      : `<p class="note">YouTube didn't find a tutorial for that. Try fewer words.</p>${moreLink(prompt)}`);
  };
  const ask = async () => {
    main.innerHTML = h1 + '<p class="note" role="status">Searching YouTube…</p>' + grid(exact);
    try {
      const found = await searchYouTube(prompt, key);
      live.set(prompt, found);
      if (mine === view) showLive(found);
    } catch (e) {
      if (mine !== view) return;
      lastList = exact.length ? exact : close;
      main.innerHTML = h1 + `<p class="note" role="alert">${esc(e.message)}</p><div class="row">${moreLink(prompt)}</div>`
        + (exact.length ? grid(exact) : close.length ? `<section><h2>Close to that</h2><br>${grid(close)}</section>` : '');
    }
  };
  if (live.has(prompt)) return showLive(live.get(prompt));
  if (exact.length) {
    lastList = exact;
    main.innerHTML = h1 + `<p class="note">${tally(exact.length)}</p>${grid(exact)}<br><div class="row">${key ? '<button id="more" class="quiet" type="button">Find more</button>' : moreLink(prompt)}</div>`;
    if (key) $('more').onclick = ask;
    return;
  }
  if (key) return ask();
  lastList = close;
  main.innerHTML = h1 + `<p class="note">That one isn't in the library. YouTube will have it: open the search there, or add a free key once and anything you type plays right here.</p>
    <div class="row"><a class="go" href="${esc(youtubeLink(prompt))}" target="_blank" rel="noopener">Search on YouTube</a><button id="add-key" class="quiet" type="button">Add a free key</button></div>`
    + (close.length ? `<section><div class="head"><h2>Close to that</h2></div>${grid(close)}</section>` : '');
  $('add-key').onclick = openSettings;
}

let api;
function youtubeApi() {
  return api ||= new Promise((ok, fail) => {
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { api = null; fail(new Error('blocked')); };
    document.head.append(s);
  });
}

function trouble(id, text) {
  $('trouble').innerHTML = `<div class="trouble" role="alert"><p>${text}</p><a class="go" href="https://www.youtube.com/watch?v=${esc(id)}" target="_blank" rel="noopener">Watch it on YouTube</a></div>`;
}

async function watch(id) {
  const mine = view;
  if (!/^[\w-]{11}$/.test(id)) return home();
  const v = known.get(id) || { id, title: 'Drawing tutorial', by: 'YouTube' };
  const pool = lastList.some(x => x.id === id) ? lastList : LIBRARY.filter(x => x.group === (v.group || 'snoopy'));
  const at = pool.findIndex(x => x.id === id);
  const next = [...pool.slice(at + 1), ...pool.slice(0, Math.max(at, 0))].slice(0, 8);
  const isSaved = () => saved.some(s => s.id === id);
  main.innerHTML = `<div class="watch"><div>
      <div class="player"><div id="yt"></div></div>
      <div class="controls"><button id="back" type="button">Back 10 seconds</button><button id="pause" type="button">Pause</button>
        <button id="slow" type="button" aria-pressed="false">Half speed</button><button id="save" type="button" aria-pressed="${isSaved()}">${isSaved() ? 'Saved' : 'Save'}</button></div>
      <div id="trouble"></div><h1>${esc(v.title)}</h1><span class="by">${esc(v.by)}</span></div>
    <aside class="ready"><h2>Before you press play</h2><ul><li>Grab paper, a pencil, an eraser and a dark marker.</li><li>Draw the first shapes lightly. They get erased.</li>
      <li>Pause after every step and catch up.</li><li>Trace the lines you like in marker, then erase the rest.</li></ul></aside></div>
    <section><div class="head"><h2>Draw next</h2></div>${grid(next)}</section>`;
  $('save').onclick = () => {
    saved = isSaved() ? saved.filter(s => s.id !== id) : [v, ...saved];
    store('saved', saved); count();
    $('save').textContent = isSaved() ? 'Saved' : 'Save';
    $('save').setAttribute('aria-pressed', isSaved());
  };
  const controls = ['back', 'pause', 'slow'].map($);
  controls.forEach(b => { b.disabled = true; });
  try {
    const YT = await youtubeApi();
    if (mine !== view) return;
    const p = player = new YT.Player('yt', {
      videoId: id, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady() { if (mine === view) controls.forEach(b => { b.disabled = false; }); },
        onStateChange(e) { if (mine === view) $('pause').textContent = e.data === 1 ? 'Pause' : 'Play'; },
        onError() { if (mine === view) trouble(id, "This video won't play inside the app."); },
      },
    });
    $('pause').textContent = 'Play';
    $('back').onclick = () => p.seekTo(Math.max(0, p.getCurrentTime() - 10), true);
    $('pause').onclick = () => p.getPlayerState() === 1 ? p.pauseVideo() : p.playVideo();
    $('slow').onclick = () => {
      const slow = $('slow').getAttribute('aria-pressed') !== 'true';
      p.setPlaybackRate(slow ? 0.5 : 1); $('slow').setAttribute('aria-pressed', slow);
    };
  } catch { if (mine === view) trouble(id, "The video player couldn't load. Check your connection."); }
}

function openSettings() { $('key').value = key; $('settings').returnValue = ''; $('settings').showModal(); }
$('open-settings').onclick = openSettings;
$('settings').addEventListener('close', () => {
  if ($('settings').returnValue !== 'save') return;
  key = $('key').value.trim(); store('key', key);
  if (location.hash.startsWith('#/find/')) route();
});

const count = () => { $('saved-count').textContent = saved.length || ''; };

$('ask').addEventListener('submit', e => {
  e.preventDefault();
  const prompt = $('prompt').value.trim();
  if (!prompt) return $('prompt').focus();
  $('prompt').blur();
  const to = '#/find/' + encodeURIComponent(prompt);
  if (location.hash === to) route(); else location.hash = to;
});

// A thumbnail that can't load leaves the subject's name showing.
main.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

function route() {
  view++;
  try { player?.destroy(); } catch { /* already gone */ }
  player = null;
  const [, page = '', rest = ''] = location.hash.match(/^#\/(\w*)\/?(.*)$/) || [];
  let arg = rest;
  try { arg = decodeURIComponent(rest); } catch { /* a stray % in a hand-typed address */ }
  const inside = ['watch', 'find', 'topic', 'saved'].includes(page);
  document.body.className = inside ? 'inside' : 'home';
  if (page !== 'find' && page !== 'watch') $('prompt').value = '';
  if (page === 'watch') watch(arg);
  else if (page === 'find' && arg.trim()) results(arg.trim());
  else if (page === 'topic') topic(arg);
  else if (page === 'saved') savedPage();
  else home();
  scrollTo(0, 0);
}
addEventListener('hashchange', route);
count();
route();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
