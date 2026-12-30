// Screens for the other games. app.js passes in its helpers, so this file never touches saved data itself.
import { SUBJECTS, ALL, shuffle } from './skills.js';
import * as L from './logic.js';
import { NODES, newStory, choose, TESTS } from './adventure.js';
import { mark } from './art.js';

export const GAMES = { gulp: ['Gulp', 'Eat what fits, dodge the rest'], skyfall: ['Skyfall', 'Solve it before it lands'], vault: ['Vault', 'Crack the code from clues'], sonar: ['Sonar', 'Hunt subs on a grid'], market: ['Night Market', 'Ten nights to get rich'], blackwater: ['Blackwater', 'A mystery for careful readers'], lab: ['Word Lab', 'Build words from parts'] };

export function makeGames({ $, $$, on, show, esc, topbar, home, finish, SFX, miss, kid, aloud }) {
  const stage = (html, { keys, off } = {}) => {
    const k = e => { if (!e.ctrlKey && !e.metaKey && !e.altKey) keys(e); };
    if (keys) addEventListener('keydown', k); show(html, { play: true, off: () => { if (keys) removeEventListener('keydown', k); off?.(); } });
  };
  const hearts = n => `<b class="lives" role="img" aria-label="${n} lives">${'<i class="hp"></i>'.repeat(Math.max(0, n))}</b>`;
  const intro = (id, lines, go) => { show(`${topbar(GAMES[id][0])}<div class="ask"><div class="mark">${mark(id)}</div><h2>${GAMES[id][0]}</h2><div class="how">${lines.map(l => `<p>${l}</p>`).join('')}</div><button class="go" id="go">Start</button></div>`); on('#back', home); on('#go', go); $('#go').focus(); };
  const pad = extra => `<div class="keys wide">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'Del', 0, extra].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`;

  /* ---------- Skyfall ---------- */
  function skyfall() {
    // number facts this player has passed or is working on; before a level test, go by grade
    const k = kid(), pool = SUBJECTS.math.filter(s => s.id !== 'm-mul-d').filter(s => k.placed.math ? k.skills[s.id]?.n || ['passed', 'learning'].includes(k.skills[s.id]?.st) : s.grade <= k.grade).slice(-10), base = pool.length > 2 ? pool : SUBJECTS.math.slice(2, 6);
    const ask = () => { for (;;) { const s = shuffle(base)[0], q = s.ask(Math.random, {}); if (q.type === 'num' && !q.dots && q.q.length <= 16 && q.q.endsWith('= ?')) return { ...q, id: s.id }; if (!base.some(b => /add|sub|mul|div|order|percent|negative|powers|decimal|fracof/.test(b.id))) base.push(ALL['m-add20']); } };
    let level = 1, score = 0, shields = 5, streak = 0, bombs = 1, typed = '', items = [], toCome = 0, wait = 0, last = 0, raf = 0, over = false, rest = 0;
    stage(`<div class="hud"><button class="flat" id="back">Quit</button><b id="score">0</b><b class="x" id="lv">L1</b><span id="hp"></span></div><div class="sky" id="sky"><div class="city" aria-hidden="true">${'<i></i>'.repeat(5)}</div></div><p class="note" id="note" role="status"></p>
      <div class="row gun"><div class="box" id="typed"></div><button id="bomb"></button><button class="go" id="fire">Fire</button></div>${pad('−')}<div class="row"><button class="flat" data-k=".">Decimal point</button></div>`, { off: () => { over = true; cancelAnimationFrame(raf); }, keys: e => { if (/^[\d.-]$/.test(e.key)) key(e.key === '-' ? '−' : e.key); else if (e.key === 'Backspace') key('Del'); else if (e.key === 'Enter') { e.preventDefault(); fire(); } else if (e.key === 'b') bomb(); } });
    const sky = $('#sky'), note = t => { $('#note').textContent = t; }, hud = () => { $('#score').textContent = score; $('#lv').textContent = `L${level}`; $('#hp').innerHTML = hearts(shields); $('#bomb').textContent = `Blast x${bombs}`; $('#bomb').disabled = !bombs; $('#typed').textContent = typed; $$('.city i').forEach((c, i) => c.classList.toggle('out', i >= shields)); };
    const wave = () => { toCome = 7 + level; wait = 0; rest = 0; note(`Wave ${level}`); };
    const boom = it => { it.el.classList.add('hit'); setTimeout(() => it.el.remove(), 260); items = items.filter(x => x !== it); };
    const match = v => items.filter(i => Math.abs(+v.replace('−', '-') - +i.q.a) < 1e-9).sort((a, b) => b.y - a.y)[0];
    const fire = () => {
      if (!/\d/.test(typed)) return; const it = match(typed);
      if (it) { boom(it); streak++; score += 10 * level + (it.y < .4 ? 10 : 0); SFX.yes(Math.min(5, streak)); if (streak % 8 === 0) { bombs++; note('8 in a row: extra blast'); } }
      else { streak = 0; SFX.no(); note(`Nothing up there equals ${typed}`); }
      typed = ''; hud();
    };
    const key = c => { if (over) return; if (c === 'Del') typed = typed.slice(0, -1); else if (c === '−') typed = typed.startsWith('−') ? typed.slice(1) : `−${typed}`; else if (typed.length < 6) typed += c;
      // fires by itself when nothing else on screen could still be meant
      if (/\d/.test(typed) && match(typed) && !items.some(i => { const a = i.q.a.replace('-', '−'); return a !== typed && a.startsWith(typed); })) fire(); else hud(); };
    const bomb = () => { if (!bombs || !items.length || over) return; bombs--; items.slice().forEach(boom); SFX.no(); note('Sky cleared'); hud(); };
    const step = now => {
      if (over) return; const dt = Math.min(.05, (now - last) / 1000); last = now; wait -= dt;
      if (toCome && wait <= 0) {
        const free = [0, 1, 2].filter(l => !items.some(i => i.lane === l && i.y < .2));
        if (free.length) { let q; do q = ask(); while (items.some(i => i.q.key === q.key)); const el = document.createElement('div'), lane = shuffle(free)[0]; el.className = 'rock'; el.textContent = q.q.replace(' = ?', ''); el.style.left = `${lane * 33.3}%`; sky.append(el); items.push({ q, el, lane, y: 0 }); toCome--; wait = Math.max(1.3, 4.2 - level * .3); }
      }
      for (const it of [...items]) {
        it.y += dt / Math.max(7, 19 - level); it.el.style.transform = `translateY(${it.y * (sky.clientHeight - 58)}px)`;
        if (it.y >= 1) { boom(it); shields--; streak = 0; SFX.no(); note(it.q.why); const { id, ...q } = it.q; miss(id, q); hud(); if (!shields) { over = true; return void setTimeout(() => finish('skyfall', score, level, skyfall, [`The last one: ${it.q.why}`]), 900); } }
      }
      if (!toCome && !items.length && (rest += dt) > 1.2) { level++; if (shields < 5) shields++; SFX.win(); hud(); wave(); }
      raf = requestAnimationFrame(step);
    };
    on('#back', () => score ? finish('skyfall', score, level, skyfall) : home()); on('#fire', fire); on('#bomb', bomb); on('[data-k]', b => key(b.dataset.k));
    hud(); wave(); raf = requestAnimationFrame(t => { last = t; step(t); });
  }

  /* ---------- Vault ---------- */
  function vault() {
    let level = 1, score = 0, alarms = 3;
    const next = () => {
      const n = level < 3 ? 2 : level < 8 ? 3 : 4, v = L.makeVault(n), out = Array.from({ length: n }, () => new Set()); let guess = '', tries = 0;
      stage(`<div class="hud"><button class="flat" id="back">Quit</button><b>${score}</b><b class="x">L${level}</b>${hearts(alarms)}</div><div class="split"><section class="sheet"><h2>What you know</h2><ol class="clues">${v.clues.map(c => `<li>${c.t}</li>`).join('')}</ol><p class="note" id="note" role="status">Every vault has one answer. Work it out, don't guess.</p></section>
        <section class="sheet"><div class="code" id="code" aria-live="polite"></div>${pad('Open')}</section></div>
        <section class="sheet"><p>Scratch pad: tap digits to cross them out.</p>${out.map((_, i) => `<div class="scratch"><b>${['1st', '2nd', '3rd', '4th'][i]}</b>${[...'0123456789'].map(d => `<button data-c="${i}${d}" aria-pressed="false" aria-label="${i + 1}: cross out ${d}">${d}</button>`).join('')}</div>`).join('')}</section>`, { keys: e => { if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('Del'); else if (e.key === 'Enter' && !e.target.closest('button')) key('Open'); } });
      const draw = () => { $('#code').innerHTML = Array.from({ length: n }, (_, i) => `<span>${guess[i] || '_'}</span>`).join(''); };
      const key = k => {
        if (k === 'Del') guess = guess.slice(0, -1);
        else if (k !== 'Open') { if (guess.length < n) guess += k; }
        else if (guess.length === n) {
          const d = [...guess].map(Number), bad = v.clues.map(c => !c.ok(d));
          if (guess === v.code) { const got = 50 * n + Math.max(0, 50 - tries * 25); score += got; level++; if (level % 4 === 0 && alarms < 3) alarms++; SFX.win(); stage(`${topbar('Vault open', `<b>${score}</b>`)}<div class="ask"><div class="mark">${mark('vault')}</div><h2>${v.code}. You're in.</h2><p>+${got}${tries ? '' : ', with a first-try bonus'}</p><button class="go" id="go">Next vault</button></div>`); on('#back', () => finish('vault', score, level, vault)); on('#go', next); $('#go').focus(); return; }
          tries++; alarms--; SFX.no(); $$('.clues li').forEach((li, i) => li.classList.toggle('bad', bad[i]));
          if (!alarms) return finish('vault', score, level, vault, [`The code was ${v.code}.`, ...v.clues.map(c => c.t)]);
          $('.hud .lives').outerHTML = hearts(alarms); $('#note').textContent = `${guess} breaks the red ${bad.filter(Boolean).length === 1 ? 'clue' : 'clues'}.`; guess = '';
        }
        draw();
      };
      on('[data-k]', b => key(b.dataset.k)); on('[data-c]', b => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true')); on('#back', () => score ? finish('vault', score, level, vault) : home()); draw();
    };
    intro('vault', ['The clues are true, and together they leave one possible code.', 'A wrong code trips an alarm and marks the clues it breaks in red. Three alarms and you are caught.'], next);
  }

  /* ---------- Sonar ---------- */
  function sonar() {
    let level = 1, score = 0, lives = 3;
    const next = () => {
      const s = L.makeSub(level), size = s.max - s.min + 1, shots = []; let x = 0, y = 0, done = false; const moves = s.dx || s.dy, dir = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`, neg = v => String(v).replace('-', '−');
      stage(`<div class="hud"><button class="flat" id="back">Quit</button><b>${score}</b><b class="x">L${level}</b>${hearts(lives)}</div><p id="note" role="status">${moves ? `This sub is moving. After every ping, x changes by ${dir(s.dx)} and y by ${dir(s.dy)}.` : 'Pick x (across) and y (up and down), then ping. You hear how many steps away the sub is.'}</p>
        <div class="split"><svg class="sea" id="sea" viewBox="0 0 ${size + 1.4} ${size + 1.4}" role="img" aria-label="Coordinate grid from ${s.min} to ${s.max}"></svg><section class="sheet"><div class="dial"><b>x</b><button data-d="x-" aria-label="x down">−</button><output id="x">0</output><button data-d="x+" aria-label="x up">+</button><b>y</b><button data-d="y-" aria-label="y down">−</button><output id="y">0</output><button data-d="y+" aria-label="y up">+</button></div><button class="go" id="ping">Ping</button><p id="left"></p><ol class="log" id="log"></ol></section></div>`,
        { keys: e => { const k = { ArrowLeft: 'x-', ArrowRight: 'x+', ArrowUp: 'y+', ArrowDown: 'y-' }[e.key]; if (k) { e.preventDefault(); turn(k); } else if (e.key === 'Enter' && !e.target.closest('button')) ping(); } });
      const X = v => v - s.min + 1.2, Y = v => s.max - v + .5;
      const draw = () => {
        const line = [], r = Array.from({ length: size }, (_, i) => s.min + i), ox = X(0), oy = Y(0);
        for (const v of r) line.push(`<path d="M${X(v)} .2V${size - .2}M.9 ${Y(v)}H${size + .5}" stroke="${v ? '#1d4a3a' : '#55d8ff'}" stroke-width="${v ? .03 : .07}"/>`, `<text x="${X(v)}" y="${size + .55}">${neg(v)}</text><text x=".4" y="${Y(v) + .15}">${neg(v)}</text>`);
        for (const [i, g] of shots.entries()) line.push(`<g opacity="${i === shots.length - 1 ? 1 : .55}"><circle cx="${X(g.at[0])}" cy="${Y(g.at[1])}" r=".42" fill="#150a2b" stroke="#ffd23c" stroke-width=".07"/><text class="d" x="${X(g.at[0])}" y="${Y(g.at[1]) + .2}">${g.d}</text></g>`);
        if (done) { const [a, b] = L.subAt(s, shots.length - 1); line.push(`<path d="M${X(a) - .5} ${Y(b)}q.5-.5 1 0q-.5.5-1 0zM${X(a) - .1} ${Y(b) - .5}h.2v.3h-.2z" fill="#ff5a5a"/>`); }
        $('#sea').innerHTML = line.join(''); $('#x').textContent = neg(x); $('#y').textContent = neg(y); $('#left').textContent = `${s.pings - shots.length} ${s.pings - shots.length === 1 ? 'ping' : 'pings'} left`;
        $('#log').innerHTML = shots.map(g => `<li>(${neg(g.at[0])}, ${neg(g.at[1])}): ${g.d} ${g.d === 1 ? 'step' : 'steps'}</li>`).join('');
      };
      const turn = k => { if (done) return; const v = k[1] === '+' ? 1 : -1; if (k[0] === 'x') x = Math.min(s.max, Math.max(s.min, x + v)); else y = Math.min(s.max, Math.max(s.min, y + v)); $('#x').textContent = neg(x); $('#y').textContent = neg(y); };
      const ping = () => {
        if (done) return void (lives > 0 ? next() : finish('sonar', score, level, sonar));
        const at = [x, y], sub = L.subAt(s, shots.length), d = L.steps(at, sub); shots.push({ at, d });
        if (!d) { done = true; const got = 40 + 15 * (s.pings - shots.length) + level * 5; score += got; level++; SFX.win(); $('#note').textContent = `Direct hit at (${neg(x)}, ${neg(y)}). +${got}`; }
        else if (shots.length === s.pings) { done = true; lives--; SFX.no(); $('#note').textContent = `It got away. It was at (${neg(sub[0])}, ${neg(sub[1])}).`; $('.hud .lives').outerHTML = hearts(lives); }
        else { SFX.ping(d); $('#note').textContent = `${d} ${d === 1 ? 'step' : 'steps'} away, counting across plus up or down.${moves ? ` Now it moves: x ${dir(s.dx)}, y ${dir(s.dy)}.` : ''}`; }
        if (done) $('#ping').textContent = lives ? 'Next sub' : 'See score'; draw();
      };
      on('[data-d]', b => turn(b.dataset.d)); on('#ping', ping); on('#back', () => score ? finish('sonar', score, level, sonar) : home()); draw();
    };
    intro('sonar', ['A sub is hiding on a coordinate grid. Every ping tells you how many steps away it is, across plus up or down.', 'Think before you ping: two good ones narrow it to a handful of points. From level 4, the subs move.'], next);
  }

  /* ---------- Night Market ---------- */
  function market() {
    const m = L.newMarket(), name = k => L.GOODS[k][0]; let note = '';
    const draw = () => {
      const used = L.carried(m), last = m.day === L.DAYS, bagUp = 1500 + (m.room - 12) * 100;
      stage(`<div class="hud"><button class="flat" id="back">Quit</button><b>${L.money(m.cash)}</b><b class="x">Night ${m.day}/${L.DAYS}</b></div>${note ? `<p role="status">${note}</p>` : ''}
        ${m.toll ? `<section class="sheet"><h2>The ferry toll</h2><p>You have ${L.money(m.cash)}. The ferryman lets you choose how to pay.</p>${m.toll.map((t, i) => `<button data-t="${i}">${t.t}</button>`).join('')}</section>` : `
        <section class="sheet"><h2>${last ? 'Last night: sell everything' : 'Word on the street'}</h2><p>${last ? 'Only cash counts in the morning.' : m.tip.pct ? `Tomorrow, ${name(m.tip.good)} will sell for ${Math.abs(m.tip.pct)}% ${m.tip.pct > 0 ? 'more' : 'less'} than tonight.` : 'Nobody is talking tonight.'}</p></section>
        ${last ? '' : `<section class="sheet"><h2>For sale</h2>${[0, 2].map(i => `<h3>${name(m.deals[i].good)}</h3><div class="deals">${[0, 1].map(j => { const d = m.deals[i + j]; return `<button data-b="${i + j}" ${L.canBuy(m, d) ? '' : 'disabled'}><small>${d.stall}</small>${d.t}</button>`; }).join('')}</div>`).join('')}</section>`}
        <section class="sheet"><h2>Your bag: ${used} of ${m.room}</h2><ul class="list">${Object.keys(L.GOODS).map(k => `<li><span>${m.bag[k]} ${name(k)}</span><small>${L.money(m.price[k])} each</small><button data-s="${k}" ${m.bag[k] ? '' : 'disabled'}>Sell all</button></li>`).join('')}</ul>${last ? '' : `<button data-up ${m.cash >= bagUp ? '' : 'disabled'}>Bigger bag, 6 more spaces: ${L.money(bagUp)}</button>`}</section>
        <button class="go" id="go">${last ? 'Count the money' : 'Sleep until tomorrow'}</button>`}`);
      note = '';
      on('#back', () => m.day > 1 ? done() : home());
      on('[data-t]', b => { const t = m.toll[b.dataset.t], best = Math.min(...m.toll.map(x => x.cost)); m.cash -= t.cost; m.toll = null; SFX[t.cost === best ? 'yes' : 'no'](); note = t.cost === best ? `Cheapest choice. You paid ${L.money(t.cost)}.` : `You paid ${L.money(t.cost)}. The cheapest was ${L.money(best)}.`; draw(); });
      on('[data-b]', b => { const i = +b.dataset.b, d = m.deals[i], o = m.deals[i ^ 1], per = z => L.money(z.cost / z.n); if (!L.buy(m, d)) return; const good = d.cost / d.n < o.cost / o.n; SFX[good ? 'yes' : 'hop'](); note = `Bought ${d.n} at about ${per(d)} each. ${good ? 'Better than the other stall.' : `The other stall works out at about ${per(o)} each.`}`; draw(); });
      on('[data-s]', b => { const k = b.dataset.s, got = L.sell(m, k); SFX.yes(3); note = `Sold your ${name(k)} for ${L.money(got)}.`; draw(); });
      on('[data-up]', () => { m.cash -= bagUp; m.room += 6; SFX.life(); note = `Your bag now holds ${m.room}.`; draw(); });
      on('#go', () => { if (last) return done(); const was = { ...m.price }; L.nextNight(m); const k = Object.keys(L.GOODS).filter(g => m.bag[g]).map(g => `${name(g)} went from ${L.money(was[g])} to ${L.money(m.price[g])}`); note = k.length ? `Overnight, ${k.join(', and ')}.` : ''; draw(); });
    };
    const done = () => finish('market', Math.round(m.cash / 100), m.day, market, [`You started with $20.00 and ended with ${L.money(m.cash)}.`, ...(L.carried(m) ? ['Anything left in the bag was worth nothing.'] : [])]);
    intro('market', ['You have $20 and ten nights. Buy low, sell high.', 'The stalls never price things the same way, so work out the cost of one before you buy. Listen to the talk about tomorrow: it is always true.'], draw);
  }

  /* ---------- Blackwater ---------- */
  function blackwater() {
    const s = newStory(), past = [];
    const go = (at, why = '') => {
      const n = NODES[at](s), page = `<article class="sheet tale"><h2>${n.title}</h2><div>${n.text.map(p => `<p>${esc(p)}</p>`).join('')}</div></article>`;
      if (why) return void (stage(`${topbar('Blackwater', cells())}<div class="ask"><div class="mark">${mark('blackwater')}</div><h2>You lose a bar of light</h2><p class="how">${esc(why)}</p><button class="go" id="go">Go on</button></div>`), on('#back', quit), on('#go', () => go(at)), $('#go').focus());
      const again = past.at(-1)?.at === at; if (!again) past.push({ at, title: n.title, text: n.text });
      stage(`${topbar('Blackwater', cells())}${page}<div class="paths">${n.end ? '<button class="go" id="end">Finish</button>' : n.go.map((c, i) => `<button data-g="${i}">${esc(c.t)}</button>`).join('')}</div>${past.length > 1 ? `<details class="sheet"><summary>Look back through your notes</summary>${past.slice(0, -1).map(p => `<h3>${p.title}</h3>${p.text.map(t => `<p>${esc(t)}</p>`).join('')}`).join('')}</details>` : ''}`);
      aloud(n.text.join(' ')); on('#back', quit); on('#end', () => { if (!n.lost) SFX.win(); finish('blackwater', s.right * 50 + Math.max(0, s.battery) * 20 + (n.lost ? 0 : 100), s.right, blackwater, [`Ending: ${n.title}. There are ${Object.values(NODES).filter(f => f(s).end).length} endings.`, `You got ${s.right} of ${TESTS} clues on the first read.`]); });
      on('[data-g]', b => { const c = n.go[b.dataset.g], to = choose(s, at, c); SFX[c.cost ? 'no' : 'hop'](); go(to, c.cost ? c.why : ''); });
    };
    const cells = () => `<b class="lives" role="img" aria-label="${s.battery} bars of light">${'<i class="hp lit"></i>'.repeat(Math.max(0, s.battery))}</b>`, quit = home;
    intro('blackwater', ['A story where the answers are in the words. Every choice that matters has a clue on the page.', 'A careless choice costs a bar of light. The details change each time you play, and you can always look back.'], () => go('start'));
  }

  /* ---------- Word Lab ---------- */
  function lab() {
    let level = 1, score = 0, lives = 3; const used = [];
    const next = () => {
      const w = L.makeWord(level, used); used.push(w.word); let built = [], hint = false;
      stage(`<div class="hud"><button class="flat" id="back">Quit</button><b>${score}</b><b class="x">L${level}</b>${hearts(lives)}</div><div class="ask"><h2 class="words">${esc(w.clue)}</h2><p>${w.parts.length} parts</p><div class="code" id="code" aria-live="polite"></div><div class="tiles parts">${w.tiles.map((t, i) => `<button data-p="${i}">${t}<small hidden>${L.PARTS[t]}</small></button>`).join('')}</div><div class="row" id="acts"><button id="undo">Undo</button><button id="hint">Show meanings, half points</button><button class="go" id="forge">Build</button></div><div id="out"></div></div>`);
      const tiles = $$('[data-p]'), draw = () => { $('#code').innerHTML = built.length ? built.map(i => `<span>${w.tiles[i]}</span>`).join('') : '<span>?</span>'; tiles.forEach((b, i) => { b.disabled = built.includes(i); }); };
      on('[data-p]', b => { if (built.length < 5) { built.push(+b.dataset.p); SFX.hop(); draw(); } }); on('#undo', () => { built.pop(); draw(); }); on('#hint', b => { hint = true; b.disabled = true; $$('.parts small').forEach(x => { x.hidden = false; }); });
      on('#forge', () => {
        if (!built.length) return; const ok = built.map(i => w.tiles[i]).join('') === w.word; $('#acts').remove(); tiles.forEach(b => { b.disabled = true; });
        if (ok) { score += (hint ? 10 : 20) * level; level++; SFX.win(); } else { lives--; SFX.no(); $('.hud .lives').outerHTML = hearts(lives); }
        $('#out').innerHTML = `<div class="why"><b>${ok ? 'Yes' : 'It was'}: ${w.word}</b><span>${w.parts.map(p => `${p}: ${L.PARTS[p]}`).join('. ')}.</span><button class="go">${lives ? 'Next word' : 'See score'}</button></div>`;
        const b = $('.why button'); b.onclick = () => lives ? next() : finish('lab', score, level, lab); b.focus();
      });
      on('#back', () => score ? finish('lab', score, level, lab) : home()); draw();
    };
    intro('lab', ['Long words are built from small parts, and most of those parts are Greek or Latin.', 'Read the meaning, pick the parts in order, and build the word. Three mistakes and the lab closes.'], next);
  }
  return { skyfall, vault, sonar, market, blackwater, lab };
}
