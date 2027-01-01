import { LIBRARY } from './library.js';
import { find } from './search.js';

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

const known = new Map(LIBRARY.map(v => [v.id, v]));
// Only hand-checked library videos can open, including ones saved by an older version of the app.
let saved = load('saved', []).filter(v => known.has(v?.id)).map(v => known.get(v.id));
let player, view = 0;
try { localStorage.removeItem('draw-along-key'); } catch { /* private mode */ }

const card = v => `<div class="card"><a href="#/watch/${esc(v.id)}"><div class="pic"><span aria-hidden="true">${esc(v.words?.split(' ')[0] || 'Draw')}</span>
  <img src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="" loading="lazy"></div><b>${esc(v.title)}</b><small>${esc(v.by)}</small></a></div>`;
const grid = list => `<div class="grid">${list.map(card).join('')}</div>`;
const topics = now => `<div class="topics">${GROUPS.map(([id, name]) => `<a href="#/topic/${id}"${id === now ? ' aria-current="page"' : ''}>${SHORT[id] || name}</a>`).join('')}</div>`;

function home() {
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
  const list = LIBRARY.filter(v => v.group === id && (!wanted || v.words.split(' ').some(w => wanted.includes(w))));
  const chip = (to, name, on) => `<a href="#/topic/${id}${to}"${on ? ' aria-current="true"' : ''}>${name}</a>`;
  main.innerHTML = topics(id) + `<h1>${g[1]}</h1>${narrow.length ? `<div class="narrow">${chip('', 'All', !now)}${narrow.map(n => chip('/' + n[0], n[1], n === now)).join('')}</div>` : ''}<p class="note">${tally(list.length)}</p>` + grid(list);
  main.querySelector('[aria-current]').scrollIntoView({ block: 'nearest', inline: 'center' });
}

function savedPage() {
  main.innerHTML = '<h1>Saved</h1>' + (saved.length ? grid(saved) : '<p class="note">Nothing saved yet. Open a tutorial and press Save to keep it here.</p><a class="go" href="#/topic/snoopy">Start with Snoopy</a>');
}

const tally = n => `${n} ${n === 1 ? 'tutorial' : 'tutorials'}`;

function results(prompt) {
  $('prompt').value = prompt;
  const { exact, close } = find(prompt, LIBRARY);
  main.innerHTML = `<h1>${esc(prompt)}</h1>` + (exact.length ? `<p class="note">${tally(exact.length)}</p>${grid(exact)}`
    : `<p class="note">There isn't a tutorial for that yet. Try another word, or pick one of these.</p>`
      + (close.length ? `<section><div class="head"><h2>Close to that</h2></div>${grid(close)}</section>` : topics() + grid(LIBRARY.slice(0, 8))));
}

let api;
function playerApi() {
  return api ||= new Promise((ok, fail) => {
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { api = null; s.remove(); fail(new Error('blocked')); };
    document.head.append(s);
  });
}

// The video is sealed in: the frame is sandboxed so it can't open pages or tabs, it is inert so it can't be
// tapped or tabbed into, and a shield sits on top. Everything is run from the buttons here.
function watch(id) {
  const mine = view, v = known.get(id);
  if (!v) return home();
  const isSaved = () => saved.some(s => s.id === id);
  const src = `https://www.youtube.com/embed/${id}?` + new URLSearchParams({ enablejsapi: 1, origin: location.origin, playsinline: 1,
    controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3 });
  main.innerHTML = `<div class="watch"><div>
      <div class="player" id="player"><div class="frame" inert><iframe id="yt" title="${esc(v.title)}" src="${esc(src)}" tabindex="-1"
          sandbox="allow-scripts allow-same-origin" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
        <div class="shield" id="shield"></div>
        <div class="cover" id="cover"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt=""><button id="start" type="button" disabled>Loading…</button></div></div>
      <div id="controls"><input id="seek" type="range" min="0" max="1000" value="0" aria-label="Place in the video">
        <div class="controls"><button id="back" type="button">Back 10 seconds</button><button id="pause" type="button">Pause</button>
        <button id="slow" type="button" aria-pressed="false">Half speed</button><button id="sound" type="button" hidden>Turn sound on</button>
        <button id="full" type="button"${document.fullscreenEnabled ? '' : ' hidden'}>Full screen</button></div></div>
      <div class="title"><div><h1>${esc(v.title)}</h1><span class="by">${esc(v.by)}</span></div>
        <button id="save" class="quiet" type="button" aria-pressed="${isSaved()}">${isSaved() ? 'Saved' : 'Save'}</button></div></div>
    <aside class="ready"><h2>Before you press play</h2><ul><li>Grab paper, a pencil, an eraser and a dark marker.</li><li>Draw the first shapes lightly. They get erased.</li>
      <li>Pause after every step and catch up.</li><li>Trace the lines you like in marker, then erase the rest.</li></ul></aside></div>`;
  $('save').onclick = () => {
    saved = isSaved() ? saved.filter(s => s.id !== id) : [v, ...saved];
    store('saved', saved); count();
    $('save').textContent = isSaved() ? 'Saved' : 'Save';
    $('save').setAttribute('aria-pressed', isSaved());
  };
  $('shield').oncontextmenu = e => e.preventDefault();
  const steer = on => { $('controls').inert = !on; };
  steer(false);

  const problem = text => {
    steer(false);
    $('yt')?.remove();
    $('cover').className = 'cover over'; $('cover').hidden = false;
    $('cover').innerHTML = `<p role="alert">${text}</p>`;
  };

  playerApi().then(YT => {
    if (mine !== view) return;
    const p = new YT.Player('yt', { events: {
      onReady() {
        if (mine !== view) return;
        $('start').disabled = false; $('start').textContent = 'Play';
      },
      onStateChange(e) {
        if (mine !== view) return;
        $('pause').textContent = e.data === 1 || e.data === 3 ? 'Pause' : 'Play';
        if (e.data === 0) finish();
      },
      onError() { if (mine === view) problem("This video can't play right now. Go back and pick another one."); },
    } });
    player = p;
    let over = false, sliding = false;

    // The end is covered a moment early, so YouTube's own suggestions never appear.
    function finish() {
      if (over) return;
      over = true;
      p.pauseVideo();
      steer(false);
      $('controls').hidden = true;
      $('cover').className = 'cover over'; $('cover').hidden = false;
      $('start').textContent = 'Play again'; $('start').focus({ preventScroll: true });
    }
    const play = () => {
      if (over) { p.seekTo(0, true); $('seek').value = 0; }
      over = false;
      $('controls').hidden = false; $('cover').hidden = true;
      steer(true);
      p.playVideo();
      // Some phones only let a video start silently. Start it that way and offer the sound.
      setTimeout(() => {
        if (mine !== view || over || ![-1, 5].includes(p.getPlayerState())) return;
        p.mute(); p.playVideo(); $('sound').hidden = false;
      }, 2500);
    };
    const toggle = () => [1, 3].includes(p.getPlayerState()) ? p.pauseVideo() : p.playVideo();
    $('start').onclick = play;
    $('pause').onclick = $('shield').onclick = toggle;
    $('back').onclick = () => p.seekTo(Math.max(0, p.getCurrentTime() - 10), true);
    $('slow').onclick = () => {
      const slow = $('slow').getAttribute('aria-pressed') !== 'true';
      p.setPlaybackRate(slow ? 0.5 : 1); $('slow').setAttribute('aria-pressed', slow);
    };
    $('sound').onclick = () => { p.unMute(); $('sound').hidden = true; };
    $('full').onclick = () => $('player').requestFullscreen().catch(() => {});
    $('seek').oninput = () => { sliding = true; };
    $('seek').onchange = () => { sliding = false; p.seekTo($('seek').value / 1000 * p.getDuration(), true); };
    const clock = setInterval(() => {
      if (mine !== view) return clearInterval(clock);
      const all = p.getDuration?.(), at = p.getCurrentTime?.();
      if (!all || over) return;
      if (!sliding) $('seek').value = at / all * 1000;
      if (at > 1 && at >= all - 0.7) finish();
    }, 200);
  }).catch(() => { if (mine === view) problem("The video couldn't load. Check your connection and try again."); });
}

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
  if (document.fullscreenElement) document.exitFullscreen();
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
