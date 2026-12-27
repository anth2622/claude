import { LEAGUES, loadDay, rank, dayKey, dayLabel, facts, NEW_YORK } from './feed.js';
import { writeEdition, arrange, clipId } from './script.js';
import { studio, monitor, esc, ink } from './studio.js';

const $ = id => document.getElementById(id);
const KEY = 'leftovers-settings-2';
const settings = { leagues: LEAGUES.map(l => l.id), favorites: Object.keys(NEW_YORK), names: { ...NEW_YORK }, lead: 5, voice: true, device: false, over: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* first visit */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } };

// A saved edition of one night, used where the page can't reach the scoreboard.
const snapshot = $('snapshot') ? JSON.parse($('snapshot').textContent) : null;

let back = 1, day = snapshot?.day || dayKey(1), games = [], show = [], seg = 0, beat = 0;
let playing = false, turn = 0, timer = 0, loadId = 0, teams = new Map();
let edition = null, clips = new Set(), packed = null; // packed: a saved edition's recordings, in one file
const synth = window.speechSynthesis;
$('set-box').innerHTML = studio;
const tape = $('tape'), clip = new Audio();

/* ---------- sound ---------- */
let audio;
function ding(notes = [1318, 1760]) {
  if (!settings.voice) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    notes.forEach((f, i) => {
      const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime + i * 0.13;
      o.type = 'triangle'; o.frequency.value = f;
      v.gain.setValueAtTime(0.16, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      o.connect(v).connect(audio.destination); o.start(t); o.stop(t + 0.5);
    });
  } catch { /* no audio here */ }
}

// Lines are recorded once a day. Older nights have no recordings, so they play with captions,
// or with the device's own voice if the viewer asks for that.
const english = () => (synth?.getVoices() || []).filter(v => /^en/i.test(v.lang));
function voiceFor(who) {
  const all = english(), us = all.filter(v => /US/i.test(v.lang)), pool = us.length > 1 ? us : all;
  return who === 'skip' ? pool[0] : pool.find(v => v !== pool[0]) || pool[0];
}

/* ---------- playback ---------- */
const current = () => show[seg]?.beats[beat];

function draw() {
  const s = show[seg], b = current();
  $('monitor').innerHTML = monitor(b, s);
  if (!b || b.tape) return;
  $('who').textContent = b.who === 'skip' ? 'Skip Crumbly' : 'Mort Antlerson';
  $('caption').dataset.who = b.who;
  $('line').textContent = b.text;
  const all = show.reduce((n, x) => n + x.beats.length, 0), done = show.slice(0, seg).reduce((n, x) => n + x.beats.length, 0) + beat;
  $('bar').style.width = `${100 * done / Math.max(1, all - 1)}%`;
  document.querySelectorAll('#rundown [data-id]').forEach(el => {
    if (el.dataset.id === s.id || el.dataset.id === b.game?.id) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
  });
}

function hush() {
  turn++; clearTimeout(timer); synth?.cancel(); clip.pause(); quiet(); closeTape();
  for (const id of ['skip', 'mort']) $(id).classList.remove('talk', 'pop');
}

/* Commentary over the clip. Web Audio, because phones may pause the video when a second player starts. */
let overTurn = 0, overTimer = 0, overSound = null, overBeat = null;
function quiet() { overTurn++; clearTimeout(overTimer); try { overSound?.stop(); } catch { /* already over */ } overSound = null; overBeat = null; }
async function speakOver(line) {
  const id = clipId(line.who, line.text);
  if (!clips.has(id) || !audio) return null;
  const res = await fetch(`audio/${id}.mp3`);
  return audio.decodeAudioData(await res.arrayBuffer());
}
function commentate(b) {
  if (!settings.over || !settings.voice || overBeat === b) return;
  quiet(); overBeat = b;
  const mine = overTurn, talk = b.over.reduce((n, l) => n + 0.8 + l.text.length * 0.06, 0);
  const gap = Math.max(1.5, Math.min(8, ((b.game.videoSeconds || 60) - 4 - talk) / b.over.length)) * 1000;
  const play = async i => {
    if (mine !== overTurn || i >= b.over.length) return;
    const line = b.over[i], sound = await speakOver(line).catch(() => null);
    if (mine !== overTurn) return;
    message(line.text, line.who);
    let ms = 900 + line.text.length * 62;
    if (sound) {
      overSound = audio.createBufferSource(); overSound.buffer = sound;
      overSound.connect(audio.destination); audio.resume(); overSound.start(); ms = sound.duration * 1000;
    }
    overTimer = setTimeout(() => play(i + 1), ms + gap);
  };
  overTimer = setTimeout(() => play(0), 2500);
}
// The page can't see inside ESPN's player, but it can tell when someone taps it.
addEventListener('blur', () => setTimeout(() => { if (current()?.tape && playing && document.activeElement?.closest?.('#player')) commentate(current()); }));
const overLabel = () => { $('over').textContent = settings.over ? 'Commentary on' : 'Commentary off'; $('over').setAttribute('aria-pressed', settings.over); };
$('over').onclick = () => {
  settings.over = !settings.over; save(); overLabel();
  if (settings.over && current()?.tape) { ding([]); commentate(current()); } else quiet();
};

function closeTape() { if (!tape.hidden) { tape.hidden = true; $('player').replaceChildren(); $('set-box').hidden = false; } }

// The clip plays in ESPN's own embedded player, so the footage stays with its owners.
function rollTape(g) {
  if (snapshot) { // the saved edition's page can't hold other sites' players
    const a = document.createElement('a');
    a.href = g.video; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `Watch ${g.away.short} at ${g.home.short} on ESPN`;
    $('player').replaceChildren(a); $('set-box').hidden = true; tape.hidden = false;
    message("Tap the link to watch the real clip, then come back and tap the yellow button!");
    return;
  }
  const f = document.createElement('iframe');
  f.src = `https://www.espn.com/core/video/iframe?id=${encodeURIComponent(g.videoId)}&endcard=false`;
  f.title = `Highlights: ${g.away.short} at ${g.home.short}`;
  f.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture'; f.allowFullscreen = true;
  $('player').replaceChildren(f);
  $('set-box').hidden = true; tape.hidden = false;
  message("Press play on the video and we'll watch it with you! Too loud? Mute the video to hear just us.");
}
$('desk').onclick = () => { setPlaying(true); advance(); };

function setPlaying(on) {
  playing = on;
  $('play').textContent = on ? 'Pause' : show.length && !seg && !beat ? 'Start the show' : 'Play';
}

function perform() {
  hush(); draw();
  const b = current();
  if (!b || !playing) return;
  if (b.tape) { rollTape(b.game); return; }
  const mine = turn, el = $(b.who);
  el.classList.add('talk');
  if (b.pop) { $('skip').classList.add('pop'); ding(); }
  const next = () => {
    if (mine !== turn) return;
    clearTimeout(timer); el.classList.remove('talk');
    timer = setTimeout(() => mine === turn && advance(), 260);
  };
  const reading = 900 + b.text.length * 62;
  const id = clipId(b.who, b.text);
  if (settings.voice && clips.has(id)) {
    clip.src = packed ? `data:audio/mpeg;base64,${packed[id]}` : `audio/${id}.mp3`; clip.onended = next;
    const fail = () => { if (mine === turn) { clearTimeout(timer); timer = setTimeout(next, reading); } };
    clip.onerror = fail; timer = setTimeout(next, reading * 2 + 8000);
    clip.play().catch(e => { if (e.name !== 'AbortError') fail(); });
    return;
  }
  if (!settings.voice || !settings.device || !synth || !english().length) { timer = setTimeout(next, reading); return; }
  const u = new SpeechSynthesisUtterance(b.text);
  u.voice = voiceFor(b.who); u.lang = u.voice.lang;
  u.pitch = b.who === 'skip' ? 1.55 : 0.45; u.rate = b.who === 'skip' ? 1.12 : 0.9;
  u.onend = next;
  u.onerror = () => { if (mine === turn) timer = setTimeout(next, reading); };
  // Some browsers never report the end of a line, so the show can't be left hanging.
  timer = setTimeout(next, reading * 2 + 4000);
  synth.speak(u);
}

function advance() {
  if (beat + 1 < show[seg].beats.length) beat++;
  else if (seg + 1 < show.length) { seg++; beat = 0; }
  else { seg = 0; beat = 0; setPlaying(false); hush(); draw(); return; }
  perform();
}

function jump(s, b = 0) {
  seg = Math.max(0, Math.min(show.length - 1, s)); beat = b;
  perform();
}

$('play').onclick = () => {
  if (!show.length) return;
  if (!playing && !seg && !beat) ding([523, 659, 784, 1047]);
  setPlaying(!playing); perform();
};
$('next').onclick = () => show.length && jump(seg + 1);
$('prev').onclick = () => show.length && jump(beat > 0 ? seg : seg - 1);
$('voice').onclick = () => { settings.voice = !settings.voice; save(); voiceLabel(); if (playing) perform(); };
const voiceLabel = () => { $('voice').textContent = settings.voice ? 'Voices on' : 'Voices off'; $('voice').setAttribute('aria-pressed', settings.voice); };
document.addEventListener('visibilitychange', () => { if (document.hidden && playing && tape.hidden) { setPlaying(false); hush(); } });

/* ---------- rundown ---------- */
function build() {
  hush(); setPlaying(false); seg = beat = 0;
  const on = rank(games.filter(g => settings.leagues.includes(g.league)), settings.favorites);
  show = edition ? arrange(edition, on, settings.lead) : [];
  setPlaying(false); draw();
  $('play').disabled = $('next').disabled = $('prev').disabled = !show.length;
  const side = (t, won) => `<span class="team${won ? ' won' : ''}"><i style="background:${t.color};color:${ink(t.color)}">${esc(t.abbr)}</i><span>${t.rank ? `${t.rank} ` : ''}${esc(t.short)}</span><b>${t.score}</b></span>`;
  const row = g => {
    const f = facts(g), link = g.video || g.box;
    return `<li data-id="${esc(g.id)}"><button data-go="${esc(g.id)}" aria-label="Play ${esc(g.away.short)} at ${esc(g.home.short)}">${side(g.away, !f.tie && f.win === g.away)}${side(g.home, !f.tie && f.win === g.home)}<small>${esc(g.leagueName)}, ${esc(g.detail)}</small></button>
      ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${g.video ? 'Watch on ESPN' : 'Box score'}</a>` : ''}</li>`;
  };
  $('rundown').innerHTML = on.length ? `<h2>Top stories</h2><ol>${on.slice(0, settings.lead).map(row).join('')}</ol>${on.length > settings.lead ? `<h2>Rapid reheat</h2><ol>${on.slice(settings.lead).map(row).join('')}</ol>` : ''}` : '';
}

$('rundown').onclick = e => {
  const id = e.target.closest('[data-go]')?.dataset.go;
  if (!id) return;
  for (let s = 0; s < show.length; s++) {
    const b = show[s].beats.findIndex(x => x.game?.id === id);
    if (b >= 0) { setPlaying(true); jump(s, b); $('stage').scrollIntoView({ block: 'nearest' }); return; }
  }
};

function message(text, who = 'skip') {
  $('caption').dataset.who = who; $('who').textContent = who === 'skip' ? 'Skip Crumbly' : 'Mort Antlerson'; $('line').textContent = text;
}

async function recorded(key) {
  try {
    const res = await fetch('edition.json', { cache: 'no-cache' });
    const e = res.ok ? await res.json() : null;
    return e?.day === key ? { failed: [], pending: 0, ...e } : null;
  } catch { return null; }
}

async function load() {
  const mine = ++loadId;
  hush(); games = []; show = []; edition = null; build();
  $('day').textContent = dayLabel(day); $('later').disabled = back <= 0;
  $('note').textContent = '';
  message("Hang on, I'm preheating. Getting the scores...");
  const made = snapshot ? { failed: [], pending: 0, ...snapshot } : await recorded(day);
  if (snapshot && !packed) {
    packed = await fetch('audio.json').then(x => (x.ok ? x.json() : null)).catch(() => null);
    if (!packed) made.clips = [];
  }
  const r = made || await loadDay(day, LEAGUES.map(l => l.id));
  if (mine !== loadId) return;
  games = r.games; clips = new Set(made?.clips || []);
  // Always written in the same order as the recordings, whatever this viewer's settings are.
  edition = writeEdition(rank(games, Object.keys(NEW_YORK)), day);
  for (const g of games) for (const t of [g.home, g.away]) teams.set(t.id, `${t.name} (${g.leagueName})`);
  build(); favorites();
  const notes = [];
  if (snapshot) notes.push('This is a saved edition. The installed app loads a new show every morning.');
  if (games.length && !clips.size) notes.push('No recorded voices for this night, so it plays with captions.');
  if (r.failed.length) notes.push(`Couldn't load ${r.failed.join(', ')}. Check your connection and tap Reload.`);
  if (r.pending) notes.push(`${r.pending} ${r.pending === 1 ? 'game is' : 'games are'} still being played, so not in the show yet.`);
  $('note').textContent = notes.join(' ');
  if (!show.length) message(r.failed.length ? "My cord's loose! I couldn't reach the scoreboard." : 'No finished games in your leagues that day. Try another day, or turn on more leagues below.', r.failed.length ? 'skip' : 'mort');
}
const go = d => { back = d; day = dayKey(back); load(); };
$('earlier').onclick = () => go(back + 1);
$('later').onclick = () => go(back - 1);
$('reload').onclick = load;
if (snapshot) for (const id of ['earlier', 'later', 'reload']) $(id).hidden = true;

/* ---------- settings ---------- */
$('leagues').innerHTML = LEAGUES.map(l => `<label><input type="checkbox" id="lg-${l.id}" value="${l.id}" ${settings.leagues.includes(l.id) ? 'checked' : ''}>${l.name}</label>`).join('');
$('leagues').onchange = () => {
  settings.leagues = [...$('leagues').querySelectorAll(':checked')].map(x => x.value); save(); build();
};
$('lead').value = String(settings.lead);
$('lead').onchange = e => { settings.lead = Number(e.target.value); save(); build(); };

function favorites() {
  const names = settings.favorites;
  const saved = settings.names || {};
  $('team').innerHTML = `<option value="">Add a team from this show</option>${[...teams].filter(([id]) => !names.includes(id)).sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('')}`;
  $('favs').innerHTML = names.map(id => `<button data-off="${esc(id)}">${esc(saved[id] || teams.get(id) || id)} <span aria-hidden="true">×</span><span class="sr">remove</span></button>`).join('');
}
$('team').onchange = e => {
  const id = e.target.value; if (!id) return;
  settings.favorites.push(id); settings.names = { ...settings.names, [id]: teams.get(id) }; save(); build(); favorites();
};
$('favs').onclick = e => {
  const id = e.target.closest('[data-off]')?.dataset.off; if (!id) return;
  settings.favorites = settings.favorites.filter(x => x !== id); save(); build(); favorites();
};

$('device').checked = settings.device;
$('device').onchange = e => { settings.device = e.target.checked; save(); };
voiceLabel(); overLabel(); $('over').hidden = !!snapshot; load();

if (!snapshot && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
