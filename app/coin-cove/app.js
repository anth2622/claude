// Coin Cove: ties the 3D world to the learning games. Controls, stations, customers, quests, screens and saving.
import * as L from './logic.js';
import { createWorld, person, wearHat, animate, label } from './world.js';
import { createAction, PETS } from './action.js';

const $ = id => document.getElementById(id), { FRUIT, SKILLS, money } = L, KEY = 'coin-cove-v1';
const hex = c => '#' + c.toString(16).padStart(6, '0');
const UPGRADES = [
  ['magnet', 'Coin magnet', 'Coins fly to you', 1200], ['shoes', 'Speedy shoes', 'Run much faster', 2500], ['basket', 'Big basket', 'Pick 6 fruit from each tree', 3000],
  ['cap', 'Blue cap', 'A hat', 1000], ['boots', 'Bouncy boots', 'Jump again in mid-air', 4500], ['board', 'Hoverboard', 'Zoom around twice as fast', 4000], ['pet', 'Parrot', 'A pet that finds 1 extra fruit in every tree', 6000], ['wizard', 'Wizard hat', 'A very tall hat', 7500],
];
const HATS = ['cap', 'wizard', 'crown'], SHIRTS = [0xff5a4f, 0x1fb6d9, 0x2ec27e, 0xffc300, 0x8f5bea, 0x2b2f3a], SKINS = [0xffdbb5, 0xf2c18d, 0xc98d5e, 0x9a6238, 0x633d22];
const PLACES = ['Mango Grove', 'Lemonade Beach', 'Crown Tower', 'Frosty Peaks', 'Sunset Desert', 'Jungle Ruins'];
const fresh = () => ({ money: 0, stock: Object.fromEntries(Object.keys(FRUIT).map(k => [k, 0])), skills: Object.fromEntries(Object.keys(SKILLS).map(k => [k, L.newSkill()])), bridges: PLACES.map(() => false), own: {}, hat: '', shirt: 0, skin: 1, done: {}, best: 0, week: null, mute: false, v: 2, eggs: [], pets: [], petOn: '', walk: 150 });
let iceNow = null, digNow = null, lootT, pathRun = { on: false, ok: new Set() };
let S = fresh(), W, busy = false, playing = false, orderNow = null, cratesNow = null, bridgeNow = {}, onClose = null;
const load = d => { const f = fresh(); if (!d.v) for (const s of Object.values(d.skills || {})) s.level = Math.max(L.START_LEVEL, s.level); // saves from before the harder start
  return { ...f, ...d, v: 2, stock: { ...f.stock, ...d.stock }, skills: { ...f.skills, ...d.skills }, bridges: f.bridges.map((b, i) => !!d.bridges?.[i]), ...(d.own?.pet && !d.pets ? { pets: ['parrot'], petOn: 'parrot' } : {}) }; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window */ } };

// ---- Sound
let ac; const tone = (f, t = 0, d = .12, type = 'triangle', v = .12) => { if (S.mute || !ac) return; const o = ac.createOscillator(), g = ac.createGain(), at = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, at); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.001, at + d); o.connect(g).connect(ac.destination); o.start(at); o.stop(at + d); };
const sfx = { coin: () => { tone(988); tone(1319, .07, .2); }, jump: () => tone(330, 0, .14, 'square', .05), pop: () => tone(520, 0, .08), good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .22)), bad: () => { tone(233, 0, .2, 'sawtooth', .06); tone(175, .14, .3, 'sawtooth', .06); }, shoot: () => { tone(700, 0, .07, 'sine', .08); tone(1050, .04, .08, 'sine', .06); }, squish: n => { tone(300 + Math.min(n, 8) * 70, 0, .1, 'square', .05); tone(600 + Math.min(n, 8) * 120, .05, .14); }, ring: n => { tone(784 + n * 110, 0, .16); tone(1175 + n * 110, .07, .24); }, bounce: () => { tone(220, 0, .1, 'sine'); tone(520, .06, .22, 'sine'); }, boom: () => { tone(90, 0, .35, 'sawtooth', .1); tone(55, .05, .45, 'sine', .25); }, splash: () => { for (let i = 0; i < 5; i++) tone(500 - i * 80, i * .04, .1, 'sine'); } };

// ---- Heads-up display
let toastT; const toast = (t, ms = 2600) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); };
const fruitChip = (k, t) => `<span class="fr" style="--c:${hex(FRUIT[k].color)}"><i></i>${t}</span>`;
function hud() {
  $('cash').textContent = money(S.money);
  $('bag').innerHTML = Object.keys(FRUIT).filter(k => S.stock[k] > 0).map(k => fruitChip(k, `${S.stock[k]} <span class="sr">${FRUIT[k].many}</span>`)).join('') + (A?.nextEgg() ? `<span class="fr">Egg: ${Math.ceil(S.walk)} m</span>` : '');
  $('quest').textContent = quest().text;
}
const pay = c => { S.money = Math.max(0, S.money + c); hud(); save(); };
const fruitCount = () => Object.values(S.stock).reduce((a, b) => a + b, 0);
function tried(skill, clean) { const m = L.record(S.skills[skill], clean); save(); return m > 0 ? ` Level up! ${SKILLS[skill].name} is now level ${S.skills[skill].level}.` : ''; }

function quest() {
  if (A?.inFight()) return { text: 'Pop two bubbles that make his number. Jump over the red waves!', at: null };
  const st = id => { const s = stations.find(q => q.id === id); return [s.x, s.z]; }, near = () => { const t = W.trees.filter(t => t.wait <= 0 && t.x > -100 && openAt(t)).sort((a, b) => Math.hypot(a.x - W.pl.x, a.z - W.pl.z) - Math.hypot(b.x - W.pl.x, b.z - W.pl.z))[0]; return t ? [t.x, t.z] : null; };
  const b = S.bridges.indexOf(false), cost = b >= 0 && W.bridges[b].cost;
  if (!S.done.shop && fruitCount() < 6) return { text: `Walk into a fruit tree to pick fruit (${fruitCount()} of 6)`, at: near() };
  if (!S.done.shop) return { text: 'Serve your first customer at the fruit stall', at: st('shop') };
  const touch = document.body.classList.contains('fingers');
  if (!S.done.gloop) return { text: `Pop 3 gloops! Face one and ${touch ? 'tap Pop' : 'press F, or click it'}`, at: [2, 4] };
  if (!S.done.rings) return { text: `Climb the hill, bounce on the pink pad, then hold ${touch ? 'Jump' : 'Space'} in the air to glide`, at: [-34, 1] };
  if (b === 1 && !S.done.crates && S.money >= 600) return { text: 'Find the best deal at the crate dock', at: st('crates') };
  if (b === 2 && !S.done.lemon) return { text: 'Open the lemonade lab across the new bridge', at: st('lemon') };
  for (const [i, id, text] of [[3, 'ice', 'Try an ice yard job on Frosty Peaks'], [4, 'dig', 'Hunt for treasure in the Sunset Desert'], [5, 'path', 'Cross the temple path in the Jungle Ruins']]) if (S.bridges[i] && !S.done[id]) return { text, at: id === 'path' && (W.pl.y > 1 || W.pl.z > 78) ? null : st(id) };
  if (b >= 0 && S.money >= cost) return { text: `Build the bridge to ${PLACES[b]}`, at: st('bridge' + b) };
  if (S.bridges[2] && !S.done.crown) return { text: 'Climb the tower course and win the crown', at: onCourse(W.pl) ? null : [2, -46] };
  if (S.bridges[0] && !S.done.king && S.money < cost) return { text: 'Hop the stones to Palm Islet and battle King Gloop', at: [-32, 47] };
  if (b >= 0 && b < 2 && fruitCount() < 3) return { text: 'Pick more fruit to sell', at: near() };
  if (b >= 0) return { text: `Earn ${money(cost)} for the next bridge. ${money(cost - S.money)} to go.`, at: b < 2 ? st('shop') : st(['', '', 'lemon', 'lemon', 'ice', 'dig'][b]) };
  return { text: 'You opened every island! Beat your tower time, or save up for the workshop.', at: null };
}

// ---- Panels
function open(title, body, { low = false, close = null } = {}) {
  busy = true; document.body.classList.add('busy'); onClose = close; keys.clear();
  const p = $('panel'); p.className = low ? 'low' : ''; p.innerHTML = `<h2>${title}</h2><button id="x" aria-label="Close">✕</button>${body}`; p.onclick = null; p.hidden = false; p.scrollTop = 0; $('x').onclick = shut;
  const first = p.querySelector('input,.go'); if (first && !document.body.classList.contains('fingers')) first.focus({ preventScroll: true });
}
function shut() { if ($('panel').hidden) return; $('panel').hidden = true; busy = false; document.body.classList.remove('busy'); W.view.fixed = null; const f = onClose; onClose = null; f?.(); hud(); document.activeElement?.blur(); }
const note = (t, good) => { const n = $('note'); n.innerHTML = t; n.className = 'note' + (good ? ' good' : ''); n.scrollIntoView({ block: 'nearest' }); (good ? sfx.good : sfx.bad)(); };
const NOTE = '<div id="note" class="note" role="status"></div>';
const askMoney = (label, btn = 'Check') => `<form class="row" id="f"><label for="ans">${label}</label><input id="ans" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00"><button class="go">${btn}</button></form>`;
const onMoney = fn => { $('f').onsubmit = e => { e.preventDefault(); const v = L.parseMoney($('ans').value); if (v === null) return note('Type an amount like 4.25'); fn(v); }; };
const lineup = a => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

// Fruit stall
function shop() {
  if (!orderNow || orderNow.lines.some(l => S.stock[l.kind] < l.qty)) orderNow = { ...L.makeOrder(S.skills.shop.level, S.stock), clean: true };
  if (!orderNow.lines) { orderNow = null; return toast('Your stall is empty. Pick fruit from the trees first.'); }
  const o = orderNow;
  open('Fruit stall', `<p class="say">“${lineup(o.lines.map(l => `${l.qty} ${l.qty === 1 ? FRUIT[l.kind].name : FRUIT[l.kind].many}`))}, please.${o.pct ? ` I have a ${o.pct}% off coupon.` : ''}”</p>
    <table>${o.lines.map(l => `<tr><td>${fruitChip(l.kind, `${l.qty} × ${FRUIT[l.kind].name}`)}</td><td>${money(l.each)} each</td></tr>`).join('')}${o.pct ? `<tr><td>Coupon</td><td>${o.pct}% off everything</td></tr>` : ''}</table>
    <div id="step">${askMoney('What do they owe? $')}</div>${NOTE}`);
  let miss = 0;
  const working = o.lines.map(l => `${l.qty} × ${money(l.each)} = ${money(l.qty * l.each)}`).join('<br>') + (o.lines.length > 1 ? `<br>Together: ${money(o.before)}` : '') + (o.pct ? `<br>${o.pct}% of ${money(o.before)} is ${money(o.off)}, so they owe ${money(o.total)}` : '');
  onMoney(v => {
    if (v === o.total) { note(`Yes, ${money(o.total)}.`, true); return change(); }
    o.clean = false; miss++;
    if (miss === 1) return note(o.pct && v === o.before ? 'That is the price before the coupon. Now take the discount off.' : o.lines.length > 1 ? 'Not quite. Work out each fruit on its own first, then add them.' : `Not quite. That is ${money(o.lines[0].each)}, ${o.lines[0].qty} times.`);
    note(`Here is how it works:<br>${working}`); change();
  });
  function change() {
    const tray = []; let bad = 0;
    $('step').innerHTML = `<p>They owe <span class="big">${money(o.total)}</span> and hand you <span class="big">${money(o.paid)}</span>. Tap money to give change.</p>
      <div class="cash">${L.CASH.filter(c => c < o.paid && (c > 1 || o.total % 5)).map(cashBtn).join('')}</div>
      <div class="cash tray" id="tray"></div><div class="row"><button class="go" id="give">Give change</button><button id="clear">Clear</button></div>`;
    const draw = () => { $('tray').innerHTML = tray.map((c, i) => cashBtn(c, i)).join('') || 'Your change goes here. Tap a piece to take it back.'; $('tray').querySelectorAll('button').forEach((b, i) => { b.onclick = () => { tray.splice(i, 1); draw(); }; }); };
    $('step').querySelector('.cash').onclick = e => { const b = e.target.closest('[data-c]'); if (b && tray.length < 24) { tray.push(+b.dataset.c); sfx.pop(); draw(); } };
    $('clear').onclick = () => { tray.length = 0; draw(); }; draw();
    $('give').onclick = () => {
      const sum = tray.reduce((a, b) => a + b, 0); if (!sum) return note('Tap some bills and coins first.');
      if (sum === o.change) return sale();
      o.clean = false; bad++;
      if (bad === 1) return note(`That is ${money(sum)}, which is too ${sum > o.change ? 'much' : 'little'}. Start at ${money(o.total)} and count up to ${money(o.paid)}.`);
      note(`Count up from ${money(o.total)}:<br>${L.countUp(o.total, o.paid).map(s => `add ${money(s.add)} to reach ${money(s.to)}`).join('<br>')}<br>Change: ${money(o.change)}`);
    };
  }
  function sale() {
    const tip = o.clean ? 100 * (A.pet().tips || 1) : 0; o.lines.forEach(l => { S.stock[l.kind] -= l.qty; }); S.done.shop = true; const up = tried('shop', o.clean); orderNow = null; pay(o.total + tip); serveFront();
    $('step').innerHTML = `<div class="row"><button class="go" id="next">${fruitCount() ? 'Next customer' : 'Back to the island'}</button></div>`; $('next').onclick = () => { if (fruitCount()) shop(); else shut(); }; $('next').focus({ preventScroll: true });
    note(`Exactly right. You earned ${money(o.total)}${tip ? ` and a ${money(tip)} tip for getting it all first try` : ''}.${up}`, true); sfx.coin();
  }
}
const cashBtn = c => c >= 100 ? `<button class="bill" data-c="${c}">$${c / 100}</button>` : `<button class="coin c${c}" data-c="${c}">${c}¢</button>`;

// Crate dock
function crates() {
  const kinds = ['apple', 'banana', ...(S.bridges[0] ? ['mango', 'coconut'] : []), ...(S.bridges[3] ? ['berry'] : []), ...(S.bridges[5] ? ['pineapple'] : [])];
  const c = cratesNow ||= L.makeCrates(S.skills.crates.level, kinds), f = FRUIT[c.kind];
  open('Crate dock', `<p>Which crate gives you the best price for one ${f.name}? You sell them for about ${money(f.price)} each.</p>
    <div class="offers">${c.offers.map((o, i) => `<button data-i="${i}" ${o.price > S.money ? 'disabled' : ''}><span class="big">${o.n}</span>${f.many}<span class="big">${money(o.was)}</span>${o.pct ? `<span class="sale">${o.pct}% off</span>` : ''}<span class="u"></span></button>`).join('')}</div>
    <p>You have ${money(S.money)}.${c.offers.some(o => o.price > S.money) ? ' Faded crates cost more than that. Sell some fruit and come back.' : ''}</p>${NOTE}`);
  $('panel').querySelector('.offers').onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i, o = c.offers[i], best = c.offers[c.best], ok = i === c.best;
    const fair = best.price <= S.money, up = fair ? tried('crates', ok) : ''; cratesNow = null; S.done.crates = true; S.stock[c.kind] += o.n + (ok ? 2 : 0); pay(-o.price);
    $('panel').querySelectorAll('[data-i]').forEach((x, j) => { x.disabled = true; const q = c.offers[j]; x.querySelector('.u').textContent = `${money(q.price)} ÷ ${q.n} = ${money(q.each)} each`; if (j === c.best) { x.classList.add('best'); x.style.opacity = 1; } });
    note(ok ? `Best deal! Each ${f.name} cost you only ${money(o.each)}. The dock adds 2 for free.${up}` : `You got ${o.n} ${f.many}, but paid ${money(o.each)} each. The green crate was ${money(best.each)} each. Divide the price by how many you get.`, ok);
    $('note').insertAdjacentHTML('afterend', '<div class="row"><button class="go" id="next">See more crates</button></div>'); $('next').onclick = crates;
  };
}

// Bridges
function bridge(i) {
  const built = S.bridges[i], w = W.bridges[i], reward = 300 + S.skills.bridge.level * 100;
  if (!built && S.money < w.cost) return toast(`The planks cost ${money(w.cost)}. You need ${money(w.cost - S.money)} more.`);
  const b = bridgeNow[i] ||= { ...L.makeBridge(built ? S.skills.bridge.level : Math.max([2, 3, 4, 3, 4, 5][i], S.skills.bridge.level)), clean: true }, t = n => L.lengthText(n, b.d);
  const laid = []; let miss = 0;
  if (!built) W.view.fixed = w.axis === 'x' ? [[w.x, 9, w.z + 16], [w.x, -5, w.z]] : [[w.x + 16, 9, w.z], [w.x, -5, w.z]];
  open(built ? 'Bridge repairs' : 'Build the bridge', `<p>${built ? `Fix a broken bridge nearby for ${money(reward)}.` : `Planks cost ${money(w.cost)}, paid when it fits.`} The gap is <span class="big">${t(b.gap)}</span> meters. Pick planks that add up to it exactly.</p>
    <div class="gap" id="gap"></div><div class="planks" id="planks">${b.planks.map((n, j) => `<button data-j="${j}" style="width:calc(${n / b.gap * 55}% - 10px)">${t(n)}</button>`).join('')}</div>
    <div class="row"><button class="go" id="test">Test the bridge</button></div>${NOTE}`, { low: !built, close: () => { if (!S.bridges[i]) W.layPlanks(i, [], 1); } });
  const draw = () => { const ls = laid.map(j => b.planks[j]); $('gap').innerHTML = ls.map(n => `<i style="width:${n / b.gap * 100}%">${t(n)}</i>`).join(''); if (!built) W.layPlanks(i, ls, b.gap); $('planks').querySelectorAll('button').forEach((q, j) => { q.style.opacity = laid.includes(j) ? .35 : 1; q.setAttribute('aria-pressed', laid.includes(j)); }); };
  $('planks').onclick = e => { const q = e.target.closest('[data-j]'); if (!q) return; const j = +q.dataset.j, at = laid.indexOf(j); if (at >= 0) laid.splice(at, 1); else laid.push(j); sfx.pop(); draw(); };
  $('test').onclick = () => {
    const sum = laid.reduce((n, j) => n + b.planks[j], 0), list = laid.map(j => t(b.planks[j])).join(' + ');
    if (!sum) return note('Tap some planks first.');
    if (sum !== b.gap) { b.clean = false; miss++; return note(`${laid.length > 1 ? `${list} = ${t(sum)}` : t(sum)} meters. That is ${t(Math.abs(b.gap - sum))} too ${sum > b.gap ? 'long' : 'short'}.${miss > 2 ? ` Try starting with the ${t(b.planks[b.ways[0][0]])} plank.` : ''}`); }
    const up = tried('bridge', b.clean); delete bridgeNow[i];
    if (built) { pay(reward); note(`${list} = ${t(b.gap)}. It fits! You earned ${money(reward)}.${up}`, true); sfx.coin(); }
    else { S.bridges[i] = true; W.layPlanks(i, laid.map(j => b.planks[j]), b.gap, true); signs(); pay(-w.cost); note(`${list} = ${t(b.gap)}. A perfect fit! The way to ${PLACES[i]} is open. The ferry goes there now too.${up}`, true); }
    $('planks').onclick = null; $('test').textContent = built ? 'Another repair' : 'Cross the bridge'; $('test').onclick = () => { if (built) bridge(i); else shut(); };
  };
  draw();
}

// Lemonade lab
function lemon() {
  const w = S.week ||= L.makeWeek(S.skills.lemon.level); w.days ||= []; let price = w.days.at(-1)?.price || w.cost - w.cost % 25 + 50;
  const chart = () => { const top = Math.max(1, ...w.days.map(d => d.profit)); return w.days.length ? `<div class="bars">${w.days.map((d, i) => `<span>Day ${i + 1}: ${money(d.price)}</span><b style="width:${Math.max(0, d.profit) / top * 100}%"></b><span>${d.sold} sold, ${money(d.profit)}</span>`).join('')}</div>` : ''; };
  if (w.days.length >= 5) {
    const b = L.bestPrice(w), got = w.days.reduce((m, d) => d.profit > m.profit ? d : m), ok = got.profit >= b.profit * .95;
    open('Your lemonade week', `<p>${ok ? `You found it: ${money(got.price)} was ${got.price === b.price ? 'the best price' : 'as good as it gets'}. Here is a $5.00 prize.` : `Your best day made ${money(got.profit)}. At ${money(b.price)} a cup you could have made ${money(b.profit)}.`}</p>${chart()}<p>Too cheap and each cup earns little. Too dear and few people buy.</p><div class="row"><button class="go" id="next">Start a new week</button></div>${NOTE}`);
    if (ok) { pay(500); sfx.coin(); } S.week = null; save(); $('next').onclick = lemon; return;
  }
  open(`Lemonade lab, day ${w.days.length + 1} of 5`, `<p>Each cup costs you <span class="big">${money(w.cost)}</span> to make. ${w.days.length ? 'Look at your days so far. Should the price go up or down?' : 'Try a price and see how many people buy.'}</p>${chart()}
    <div id="step"><div class="row"><span>Price for a cup</span><button id="dn" aria-label="Lower the price">−</button><span class="big" id="pr"></span><button id="up" aria-label="Raise the price">+</button><button class="go" id="sell">Sell</button></div></div>${NOTE}`);
  const draw = () => { $('pr').textContent = money(price); }; draw();
  $('dn').onclick = () => { price = Math.max(25, price - 25); draw(); }; $('up').onclick = () => { price = Math.min(600, price + 25); draw(); };
  $('sell').onclick = () => {
    const n = L.sold(w, price), won = L.profit(w, price); S.done.lemon = true; w.days.push({ price, sold: n, profit: won }); save();
    const next = () => { const last = w.days.length >= 5; $('step').innerHTML = `<div class="row"><button class="go" id="next">${last ? 'See how your week went' : 'Next day'}</button></div>`; $('next').onclick = lemon; $('next').focus({ preventScroll: true }); };
    if (won <= 0) { pay(won); next(); return note(n ? `${n} people bought a cup, but you ${won ? `lost ${money(price > w.cost ? 0 : w.cost - price)} on each one` : 'only got your costs back'}. Your price must be more than ${money(w.cost)}.` : 'Nobody bought any at that price. Try a lower one.'); }
    let miss = 0; $('step').innerHTML = `<p><span class="big">${n} cups</span> sold at <span class="big">${money(price)}</span>. Each cost you ${money(w.cost)} to make.</p>${askMoney('What is your profit? $')}`; $('note').className = 'note'; $('note').textContent = ''; if (!document.body.classList.contains('fingers')) $('ans').focus();
    const end = clean => { const up = tried('lemon', clean); pay(won); next(); return up; };
    onMoney(v => {
      if (v === won) { const up = end(!miss); note(`Yes! ${money(price - w.cost)} on each cup × ${n} = ${money(won)}.${up}`, true); sfx.coin(); return; }
      if (!miss++) return note(v === n * price ? 'That is all the money you took in. Now take away what the cups cost to make.' : 'Not quite. First work out the profit on one cup: price take away cost.');
      end(false); note(`${money(price)} − ${money(w.cost)} = ${money(price - w.cost)} on each cup.<br>${money(price - w.cost)} × ${n} = ${money(won)}`);
    });
  };
}

// Ice yard: a drawing of the blocks, and how many it takes
function boxArt(boxes) {
  const s = Math.min(26, 250 / Math.max(...boxes.map(b => (b[0] + b[1]) * .87)), 170 / Math.max(...boxes.map(b => b[2] + (b[0] + b[1]) * .5)));
  return `<div class="row ice">${boxes.map(([l, d, h]) => {
    const P = (x, y, z) => `${((x - y) * .87 * s).toFixed(1)},${((x + y) * .5 * s - z * s).toFixed(1)}`, q = (a, b, c, e, f) => `<polygon points="${a} ${b} ${c} ${e}" fill="${f}"/>`; let o = '';
    for (let x = 0; x < l; x++) for (let y = 0; y < d; y++) o += q(P(x, y, h), P(x + 1, y, h), P(x + 1, y + 1, h), P(x, y + 1, h), '#e6f7ff');
    for (let x = 0; x < l; x++) for (let z = 0; z < h; z++) o += q(P(x, d, z), P(x + 1, d, z), P(x + 1, d, z + 1), P(x, d, z + 1), '#a5dcf7');
    for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) o += q(P(l, y, z), P(l, y + 1, z), P(l, y + 1, z + 1), P(l, y, z + 1), '#74c2ea');
    const x0 = -d * .87 * s - 3, y0 = -h * s - 3, w = (l + d) * .87 * s + 6, ht = (h + (l + d) * .5) * s + 6; return `<svg width="${w}" height="${ht}" viewBox="${x0} ${y0} ${w} ${ht}" stroke="#2b7fae" stroke-width="1.5" stroke-linejoin="round" role="img" aria-label="${l} long, ${d} deep, ${h} high">${o}</svg>`; }).join('')}</div>`;
}
function ice() {
  const q = iceNow ||= { ...L.makeIce(S.skills.ice.level), miss: 0 }, reward = 500 + S.skills.ice.level * 200;
  open('Ice yard', `<p class="say">${q.text}</p>${boxArt(q.boxes)}<div id="step"><form class="row" id="f"><label for="ans">Answer</label><input id="ans" type="text" inputmode="numeric" autocomplete="off"><button class="go">Check</button></form></div>${NOTE}`);
  const end = clean => { const up = tried('ice', clean); S.done.ice = true; W.showIce(q.build || q.boxes[0]); iceNow = null; pay(clean ? reward : reward / 2); $('step').innerHTML = '<div class="row"><button class="go" id="next">Next job</button></div>'; $('next').onclick = ice; $('next').focus({ preventScroll: true }); return up; };
  $('f').onsubmit = e => {
    e.preventDefault(); const t = $('ans').value.trim(); if (!/^\d+$/.test(t)) return note('Type a whole number.');
    if (+t === q.a) { const clean = !q.miss, up = end(clean); note(`Yes, ${q.a}! It is built in the yard. You earned ${money(clean ? reward : reward / 2)}.${up}`, true); return sfx.coin(); }
    if (!q.miss++) return note(q.boxes.length > 1 ? 'Not quite. Count each part on its own, then add them.' : 'Not quite. Count the blocks in one layer first. How many layers are there?');
    end(false); note(`${q.how}<br>You get half pay, ${money(reward / 2)}, this time.`);
  };
}

// Treasure dig: walk to the right spot on the desert grid
const digSpot = p => { const g = W.dig, x = Math.round((p.x - g.ox) / g.step), y = Math.round((g.oz - p.z) / g.step); return S.bridges[4] && x >= 0 && x <= g.n && y >= 0 && y <= g.n && Math.abs(p.y) < 1 ? [x, y] : null; };
const digAt = (x, y) => [W.dig.ox + x * W.dig.step, W.dig.oz - y * W.dig.step];
function digHelp() {
  digNow ||= { ...L.makeDig(S.skills.dig.level), miss: 0 };
  open('Treasure dig', `<p class="say">${digNow.text}</p><p>The desert floor is a grid. The first number tells you how far to go across, the second how far to go up, away from this sign.</p><p>Walk to the spot where the lines cross and dig.</p><div class="row"><button class="go" id="next">Start digging</button></div>`); $('next').onclick = shut;
}
function digHere() {
  const at = digSpot(W.pl); if (!at || !digNow) return; const q = digNow, [x, y] = at;
  if (x === q.x && y === q.y) { const clean = !q.miss, up = tried('dig', clean), won = (clean ? 500 : 250) + S.skills.dig.level * 200; S.done.dig = true; const [a, b] = digAt(x, y); W.loot.position.set(a, .2, b); W.loot.visible = true; clearTimeout(lootT); lootT = setTimeout(() => { W.loot.visible = false; }, 5000); digNow = { ...L.makeDig(S.skills.dig.level), miss: 0 }; pay(won); sfx.good(); sfx.coin(); return toast(`Treasure at (${x}, ${y})! +${money(won)}${up}`, 3600); }
  q.miss++; if (q.miss === 1) tried('dig', false); sfx.bad();
  toast(q.miss < 3 ? `Nothing here. You dug at (${x}, ${y}).${x === q.y && y === q.x ? ' Across comes first, then up.' : ''}` : `The treasure is at (${q.x}, ${q.y}). Follow the light.`, 4200);
}

// Temple path: hop along the stones that fit the rule
function temple() {
  const p = W.pl, t = W.path; if (!S.bridges[5] || p.x > 71 || p.x < 12 || Math.abs(p.z - t.start.z) > 7) { if (pathRun.on) resetPath(); return false; }
  const row = t.rows.findIndex(r => r.some(q => q.s === p.ground));
  if (p.ground && p.y < .5) { if (!pathRun.on) return false; toast(`Back to the start. Rule: ${t.quiz.rule}`); sfx.bad(); Object.assign(p, { x: 67, y: 3.1, z: 88, vy: 0 }); W.view.yaw = Math.PI / 2; resetPath(); return true; }
  if (p.y < 2.9 && row < 0 && !pathRun.on) return false;
  if (row >= 0) {
    pathRun.on = true; const i = t.rows[row].findIndex(q => q.s === p.ground), pad = t.rows[row][i];
    if (i === t.quiz.rows[row].right) { if (!pathRun.ok.has(row)) { pathRun.ok.add(row); pad.m.material = W.lam(0x2ec27e); tone(440 + row * 70, 0, .2); } }
    else { W.drop(pad.s); falling.push(pad); if (!pathRun.missed) tried('path', false); pathRun.missed = true; sfx.bad(); toast(`${t.quiz.rows[row].options[i]} does not fit: ${t.quiz.rule}.`, 3500); }
  }
  if (p.x < 23 && p.ground && p.y > 2.9 && pathRun.on) {
    const all = pathRun.ok.size >= L.PATH_ROWS - 1, up = all ? tried('path', true) : ''; S.done.path = true; const won = all ? 800 + S.skills.path.level * 250 : 200; pay(won); sfx.good(); sfx.coin(); toast(`You crossed the temple path! +${money(won)}${up}`, 4200); resetPath();
  }
  $('ask').textContent = t.quiz.rule; $('ask').hidden = false; return true;
}
function resetPath() { pathRun = { on: false, ok: new Set(), missed: false }; falling = []; W.dressPath(L.makePath(S.skills.path.level)); }

// Ferry and map
const ISLES = [['Home Island', -32, 2, 104, 32, [0, 0, 6]], ['Mango Grove', 56, -4, 40, 32, [38, 0, -2]], ['Lemonade Beach', 56, -46, 40, 20, [48, 0, -39]], ['Crown Tower', 12, -46, 16, 20, [7, 0, -44]], ['Frosty Peaks', 124, -8, 64, 68, [97, 0, 18]], ['Sunset Desert', 124, 76, 64, 68, [100, 0, 46]], ['Jungle Ruins', 44, 76, 64, 68, [73, 0, 48]]];
const isOpen = i => !i || S.bridges[i - 1], isleAt = o => ISLES.findIndex(([, x, z, w, d]) => Math.abs(o.x - x) < w / 2 + 2 && Math.abs(o.z - z) < d / 2 + 2), openAt = o => { const i = isleAt(o); return i >= 0 && isOpen(i); };
function map(ride) {
  const here = isleAt(W.pl), col = ['#6fd04f', '#8ed64c', '#ffe39a', '#c9b6f2', '#f4f9ff', '#f2b36b', '#3fae52'];
  open(ride ? 'Ferry' : 'Map', `<svg class="map" viewBox="-92 -64 256 182" role="img" aria-label="Map of the islands"><rect x="-92" y="-64" width="256" height="182" fill="#18b9d8"/><rect x="-46" y="42" width="28" height="24" fill="#ffe39a"/>${ISLES.map(([n, x, z, w, d], i) => `<g opacity="${isOpen(i) ? 1 : .45}"><rect x="${x - w / 2}" y="${z - d / 2}" width="${w}" height="${d}" rx="2" fill="${col[i]}"/>${n.split(' ').map((t, j) => `<text x="${x}" y="${z + j * 8}" text-anchor="middle" font-size="${w < 20 ? 5.5 : 7.5}">${t}</text>`).join('')}</g>`).join('')}<circle cx="${W.pl.x}" cy="${W.pl.z}" r="3.5" fill="#ff4d4d" stroke="#fff" stroke-width="1.5"/></svg>
    <p>${ride ? 'Rides are free. Where to?' : 'The red dot is you. Take the ferry from any blue ferry sign to skip the walk.'}</p>${ride ? `<div class="row">${ISLES.map(([n], i) => isOpen(i) && i !== here ? `<button data-to="${i}">${n}</button>` : '').join('') || 'Build a bridge to open more stops.'}</div>` : ''}`);
  $('panel').onclick = e => { const b = e.target.closest('[data-to]'); if (!b) return; W.pl.safe = ISLES[+b.dataset.to][5]; W.respawn(); W.view.yaw = 0; sfx.splash(); shut(); toast(`Welcome to ${b.textContent}`); };
}

// Workshop, menu
function workshop() {
  const hats = HATS.filter(h => S.own[h]);
  open('Workshop', `<p>You have <span class="big">${money(S.money)}</span></p><div class="shop">${UPGRADES.filter(u => !S.own[u[0]]).map(([id, n, t, c]) => `<div><span>${n}<small>${t}</small></span><button data-buy="${id}" ${c > S.money ? 'disabled' : ''}>${money(c)}</button></div>`).join('') || '<p>You own everything in the workshop.</p>'}</div>
    ${hats.length ? `<p>Hat</p><div class="row">${['', ...hats].map(h => `<button data-hat="${h}" ${S.hat === h ? 'disabled' : ''}>${{ '': 'None', cap: 'Cap', wizard: 'Wizard', crown: 'Crown' }[h]}</button>`).join('')}</div>` : ''}
    <p>Shirt</p><div class="row">${SHIRTS.map((c, i) => `<button class="sw" data-shirt="${i}" aria-label="Shirt ${i + 1}" aria-pressed="${S.shirt === i}" style="--c:${hex(c)}"></button>`).join('')}</div>
    <p>Skin</p><div class="row">${SKINS.map((c, i) => `<button class="sw" data-skin="${i}" aria-label="Skin ${i + 1}" aria-pressed="${S.skin === i}" style="--c:${hex(c)}"></button>`).join('')}</div>`);
  $('panel').onclick = e => {
    const d = e.target.closest('button')?.dataset; if (!d) return;
    if (d.buy) { const u = UPGRADES.find(q => q[0] === d.buy); if (S.money < u[3]) return; S.own[u[0]] = true; if (HATS.includes(u[0])) S.hat = u[0]; if (u[0] === 'pet') { S.pets.push('parrot'); S.petOn = 'parrot'; } pay(-u[3]); sfx.good(); }
    else if ('hat' in d) S.hat = d.hat; else if (d.shirt) S.shirt = +d.shirt; else if (d.skin) S.skin = +d.skin; else return;
    const y = $('panel').scrollTop; dress(); save(); workshop(); $('panel').scrollTop = y;
  };
}
function menu() {
  open('Menu', `<p><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> or arrows to run, <kbd>Space</kbd> to jump, <kbd>E</kbd> to use things, <kbd>F</kbd> or click to blast bubbles${S.own.board ? ', <kbd>B</kbd> to ride your hoverboard' : ''}, drag to look around. Jump again in the air and hold to glide.</p><p>On a touch screen, use the left side to run and drag the right side to look. Tap a gloop or a number to blast it.</p>
    <div class="row"><button id="snd">${S.mute ? 'Turn sound on' : 'Turn sound off'}</button><button id="map">Map</button><button id="pets">Pets</button><button id="home">Back to the fruit stall</button></div>
    <h2 style="margin-top:22px">For grown-ups</h2><p>Three clean answers in a row raise a skill’s level. Two misses in a row lower it.</p>
    <table>${Object.entries(SKILLS).map(([k, v]) => `<tr><td>${v.name}<br><small>${v.where}</small></td><td><span class="lv" role="img" aria-label="Level ${S.skills[k].level} of 5">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= S.skills[k].level ? 'on' : ''}"></i>`).join('')}</span><br><small>${S.skills[k].tries ? `${S.skills[k].first} of ${S.skills[k].tries} right first try` : 'Not tried yet'}</small></td></tr>`).join('')}</table>
    <p>Progress is saved in this browser only.</p><div class="row"><button id="wipe">Start over</button></div>`);
  $('map').onclick = () => map(false); $('pets').onclick = pets;
  $('snd').onclick = () => { S.mute = !S.mute; save(); menu(); }; $('home').onclick = () => { W.pl.safe = [0, 0, 2]; W.respawn(); W.view.yaw = 0; shut(); };
  $('wipe').onclick = e => { if (e.target.dataset.sure) { S = fresh(); save(); location.reload(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Erase everything? Tap again'; } };
}

function pets() {
  open('Pets', `<p>${A.EGGS.filter(e => S.eggs.includes(e)).length} of ${A.EGGS.length} hidden eggs found. Look in high places and tricky corners. Travel 150 meters to hatch each one.</p><div class="shop">${S.pets.map(id => `<div><span>${PETS[id].name}<small>${PETS[id].power}</small></span><button data-pet="${id}" ${S.petOn === id ? 'disabled' : ''}>${S.petOn === id ? 'With you' : 'Choose'}</button></div>`).join('') || '<p>No pets yet.</p>'}</div>`);
  $('panel').onclick = e => { const b = e.target.closest('[data-pet]'); if (b) { S.petOn = b.dataset.pet; save(); pets(); } };
}
function king() {
  open('King Gloop', `<p class="say">King Gloop has a number on his shield. Six number bubbles float around him.</p><p>Pop the two that make his number. Do it 4 times to win. When he slams the ground, jump over the red wave.</p><div class="row"><button class="go" id="next">Battle!</button></div>`);
  $('next').onclick = () => { shut(); A.startBoss(); };
}

// ---- Stations
const FERRY = [[-6, 16], [60, 9], [62, -38], [8, -39], [97, 22], [97, 46], [73, 45]];
const stations = [
  { id: 'king', x: -32, z: 46.5, r: 4, say: 'Battle King Gloop', go: king, name: 'King Gloop', y: 7.5 },
  { id: 'ice', x: 106, z: 17, r: 4.4, say: 'Take an ice job', go: ice, name: 'Ice yard', y: 5.4 },
  { id: 'dig', x: 119, z: 96, r: 3.6, say: 'Read the clue', go: digHelp, name: 'Treasure dig', y: 3.6 },
  { id: 'path', x: 67, z: 74, r: 0, name: 'Temple path', y: 6 },
  ...FERRY.map(([x, z], i) => ({ id: 'ferry' + i, x, z, r: 2.6, say: 'Ride the ferry', go: () => map(true), name: 'Ferry', y: 3.6 })),
  { id: 'shop', x: 0, z: -7.5, r: 6, say: 'Serve customer', go: shop, name: 'Fruit stall', y: 5.6 },
  { id: 'crates', x: 12, z: 24, r: 4, say: 'Look at crates', go: crates, name: 'Crate dock', y: 5 },
  { id: 'work', x: 13, z: -5, r: 3.4, say: 'Open workshop', go: workshop, name: 'Workshop', y: 6.8 },
  { id: 'lemon', x: 48, z: -47, r: 4.4, say: 'Sell lemonade', go: lemon, name: 'Lemonade lab', y: 5.4 },
  { id: 'bridge0', x: 20.5, z: 0, r: 3.4, go: () => bridge(0), y: 3.6 }, { id: 'bridge1', x: 48, z: -20.5, r: 3.4, go: () => bridge(1), y: 3.6 }, { id: 'bridge2', x: 35.5, z: -46, r: 3.4, go: () => bridge(2), y: 3.6 },
  { id: 'bridge3', x: 76.5, z: -4, r: 3.4, go: () => bridge(3), y: 3.6 }, { id: 'bridge4', x: 124, z: 26.5, r: 3.4, go: () => bridge(4), y: 3.6 }, { id: 'bridge5', x: 91.5, z: 76, r: 3.4, go: () => bridge(5), y: 3.6 },
];
function signs() {
  for (const s of stations) {
    if (s.id.startsWith('bridge')) { const i = +s.id.at(-1); s.name = S.bridges[i] ? 'Bridge repairs' : `Bridge ${money(W.bridges[i].cost).replace('.00', '')}`; s.say = S.bridges[i] ? 'Take a repair job' : 'Build bridge'; }
    if (s.sign) W.scene.remove(s.sign); s.sign = label(s.name, s.id === 'shop' ? { bg: '#ff4d4d', ink: '#fff' } : {}); s.sign.position.set(s.x, s.y, s.z); W.scene.add(s.sign);
  }
}
let A;
function dress() {
  const p = W.pl; p.M.shirt.color.set(SHIRTS[S.shirt]); p.M.skin.color.set(SKINS[S.skin]);
  const f = person({ skin: hex(SKINS[S.skin]) }), head = o => o.children.find(c => Array.isArray(c.material)); head(p.root).material[4] = head(f.root).material[4]; wearHat(p, S.hat);
}

// ---- Customers
const crowd = [], rand = a => a[Math.floor(Math.random() * a.length)], SPOT = i => [i * 1.1 - 0, -5.7 + i * 2];
function newcomer(at) { const p = person({ skin: hex(rand(SKINS)), shirt: rand(SHIRTS), pants: rand([0x2b59c3, 0x44505e, 0x7a4fb5, 0x2f7d5b]), hair: rand([0x2a1a12, 0x7a4b26, 0xd9a441, 0xb5452c]) }); if (Math.random() < .3) wearHat(p, 'cap'); [p.x, p.z] = at || [-19, 3]; p.turn = Math.PI / 2; W.scene.add(p.root); crowd.push(p); }
function serveFront() { const p = crowd.find(c => !c.leave); if (p) { p.leave = true; newcomer(); } }
function moveCrowd(dt) {
  let i = 0; for (const p of [...crowd]) {
    const [tx, tz] = p.leave ? [19, 4] : SPOT(i++), dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), v = d > .1 ? 4 : 0;
    if (v) { p.x += dx / d * Math.min(d, v * dt); p.z += dz / d * Math.min(d, v * dt); } const want = v ? Math.atan2(dx, dz) : Math.PI; p.turn += Math.atan2(Math.sin(want - p.turn), Math.cos(want - p.turn)) * Math.min(1, dt * 8);
    p.root.position.set(p.x, 0, p.z); p.root.rotation.y = p.turn; animate(p, dt, v, false);
    if (p.leave && d < .3) { W.scene.remove(p.root); crowd.splice(crowd.indexOf(p), 1); }
  }
}

// ---- Tower course
let runStart = 0, falling = [];
const newGate = g => W.dressGate(g, L.makePads(S.skills.tower.level));
const resetCourse = () => { W.course.gates.forEach(newGate); runStart = 0; };
function tower() {
  const p = W.pl, c = W.course; $('ask').hidden = true;
  if (p.x > 4) { runStart = 0; return; } if (p.z > -38 || p.z < -54) return;
  runStart ||= performance.now();
  if (p.ground) for (const k of c.checks) if (Math.abs(p.x - k.x) < k.w / 2 && Math.abs(p.y - k.y) < .1 && p.safe[0] !== k.x) { p.safe = [k.x, k.y, k.z]; toast('Checkpoint!', 1200); sfx.pop(); }
  for (const l of c.lava) if (Math.abs(p.x - l.x) < l.w / 2 + .3 && Math.abs(p.z - l.z) < l.d / 2 + .3 && p.y < l.y + .4 && p.y > l.y - .5) { sfx.bad(); toast('Hot! Jump over the red bricks.'); back(); return; }
  const g = c.gates.find(q => !q.solved && p.x < q.x0 + 7 && p.x > q.x0 - 11 && Math.abs(p.y - q.y) < 6);
  if (g) {
    $('ask').textContent = g.puzzle.q; $('ask').hidden = false; W.pl.boarding = false; const i = g.pads.findIndex(q => q.s === p.ground);
    if (i >= 0 && i === g.puzzle.right) { g.solved = true; g.wall.visible = false; W.drop(g.ws); g.pads[i].m.material = W.lam(0x2ec27e); const up = tried('tower', true); pay(100); sfx.good(); toast(`${g.puzzle.q} = ${g.puzzle.a}. The gate is open! +$1.00${up}`); }
    else if (i >= 0) { tried('tower', false); W.drop(g.pads[i].s); falling.push(g.pads[i]); g.again = true; sfx.bad(); toast(`${g.puzzle.q} = ${g.puzzle.a}. Try a new one!`, 4000); }
  }
  if (Math.hypot(p.x - c.crown.x, p.z - c.crown.z) < 2.6 && Math.abs(p.y - c.crown.y) < 3 && p.ground) {
    const t = Math.round((performance.now() - runStart) / 1000), first = !S.done.crown, rec = !S.best || t < S.best; if (rec) S.best = t; S.done.crown = S.own.crown = true; S.hat = 'crown'; dress(); pay(2000); A.party(); sfx.good(); setTimeout(sfx.coin, 500);
    p.safe = [7, 0, -44]; W.respawn(); W.view.yaw = Math.PI / 2; resetCourse(); const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    open(first ? 'You won the crown!' : 'You did it again!', `<p class="say">You climbed the whole tower in ${clock(t)}${rec && !first ? ', a new best' : ''}. Best time: ${clock(S.best)}. You earned $20.00.</p><p>${first ? 'The crown is yours to wear. Change hats in the workshop.' : 'The gates have new questions now.'}</p><div class="row"><button class="go" id="next">Keep playing</button></div>`); $('next').onclick = shut;
  }
}
function back() { W.respawn(); if (W.pl.safe[0] < 2 && W.pl.safe[2] < -30) W.view.yaw = Math.PI / 2; for (const g of W.course.gates) if (g.again) { g.again = false; newGate(g); } falling = []; }

// ---- Controls
const keys = new Set(), input = { f: 0, r: 0, jump: false, hold: false }, stick = { id: null, x: 0, y: 0, f: 0, r: 0 }; let drag = null;
const ride = () => { if (!S.own.board || busy) return; riding = !riding; sfx.bounce(); }; let riding = false, tap = null;
const useNow = () => { if (!busy && playing && nearStation) nearStation.go(); }; let nearStation = null;
addEventListener('keydown', e => {
  if (e.key === 'Escape' && busy) return shut(); if (!playing || busy || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.code; if (k === 'Space') { if (!e.repeat) { input.jump = true; input.hold = true; } e.preventDefault(); } else if (k === 'KeyF') { e.preventDefault(); A.shoot(); } else if (k === 'KeyB') { if (!e.repeat) ride(); } else if ((k === 'KeyE' || k === 'Enter') && !e.repeat) { if (document.activeElement?.id === 'menu') return; e.preventDefault(); useNow(); } else if (/^(Arrow|Key[WASD])/.test(k)) { keys.add(k); e.preventDefault(); }
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') input.hold = false; }); addEventListener('blur', () => { keys.clear(); input.hold = false; });
const cv = $('c');
cv.onpointerdown = e => {
  if (!playing || busy) return; document.activeElement?.blur(); if (e.pointerType === 'touch') document.body.classList.add('fingers'); try { cv.setPointerCapture(e.pointerId); } catch { /* gone already */ }
  tap = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  if (e.pointerType === 'touch' && e.clientX < innerWidth * .45 && stick.id === null) Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY }); else drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
};
cv.onpointermove = e => {
  if (e.pointerId === stick.id) { let x = (e.clientX - stick.x) / 48, y = (e.clientY - stick.y) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.r = x; stick.f = -y; $('stick').firstChild.style.transform = `translate(${x * 34}px,${y * 34}px)`; }
  else if (drag?.id === e.pointerId) { W.view.yaw -= (e.clientX - drag.x) * .006; W.view.pitch = Math.max(-.1, Math.min(1.2, W.view.pitch + (e.clientY - drag.y) * .005)); drag.x = e.clientX; drag.y = e.clientY; }
};
cv.onpointerup = cv.onpointercancel = e => { if (e.type === 'pointerup' && playing && !busy && tap?.id === e.pointerId && performance.now() - tap.t < 300 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 12) A.shoot([e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]);  if (e.pointerId === stick.id) { Object.assign(stick, { id: null, f: 0, r: 0 }); $('stick').firstChild.style.transform = ''; } if (drag?.id === e.pointerId) drag = null; };
cv.addEventListener('wheel', e => { W.view.dist = Math.max(6, Math.min(20, W.view.dist + Math.sign(e.deltaY))); e.preventDefault(); }, { passive: false });
$('jump').onpointerdown = e => { e.preventDefault(); input.jump = input.hold = true; }; $('jump').onpointerup = $('jump').onpointercancel = $('jump').onpointerleave = () => { input.hold = false; }; $('pop').onpointerdown = e => { e.preventDefault(); if (!busy) A.shoot(); }; $('ride').onpointerdown = e => { e.preventDefault(); ride(); }; $('use').onclick = useNow; $('menu').onclick = () => { if (!busy) menu(); };
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('fingers');

// ---- Main loop
const onCourse = p => p.x < 3 && p.z < -30;
const digStation = { say: 'Dig here', go: digHere };
let arrow, beam, last = 0, qT = 0;
const HOMES = [[0, 2, 40, 34, [0, 0, 6]], [-32, 2, 24, 34, [-23, 0, 6]], [-64, 2, 40, 34, [-50, 0, 2]], [-32, 54, 28, 24, [-32, 0, 45]], [124, -8, 64, 68, [96, 0, -4]], [124, 76, 64, 68, [124, 0, 48]], [44, 76, 64, 68, [73, 0, 72]], [48, -4, 24, 32, [38, 0, -2]], [68, -4, 16, 32, [62, 0, -4]], [56, -46, 40, 20, [48, 0, -39]], [12, -46, 16, 20, [7, 0, -44]]];
function step(dt) {
  const p = W.pl;
  if (playing && !busy) {
    const on = (...k) => k.some(q => keys.has(q)) ? 1 : 0; input.f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') + stick.f; input.r = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + stick.r; if (!drag) W.view.yaw -= input.r * dt * 1.1;
    const P = A.pet(), calm = onCourse(p) || (p.z > 80 && p.z < 96 && p.x > 12 && p.x < 72 && p.y > 1); // no shortcuts over the jumping courses
    const ev = W.movePlayer(dt, input, { shoes: S.own.shoes, boots: S.own.boots, board: riding && !calm && !A.inFight(), glide: !calm, high: P.jump && !calm, far: P.glide, fast: P.speed }); if (ev === 'bounce') { sfx.bounce(); A.burst(p.x, p.y, p.z, [0xff5fd2, 0xffffff], 12, 5); } if (ev === 'jump') sfx.jump(); if (ev === 'splash') { sfx.splash(); back(); }
    if (p.ground && !onCourse(p)) for (const [x, z, w, d, at] of HOMES) if (Math.abs(p.x - x) < w / 2 && Math.abs(p.z - z) < d / 2) p.safe = at;
    for (const t of W.trees) if (t.wait <= 0 && Math.hypot(p.x - t.x, p.z - t.z) < 2.5) { t.wait = 12; const n = (S.own.basket ? 6 : 3) + (A.pet().fruit || 0); A.burst(t.x, 3, t.z, [FRUIT[t.kind].color, 0x43b85a], 14); S.stock[t.kind] += n; sfx.pop(); toast(`+${n} ${FRUIT[t.kind].many}`, 1200); hud(); save(); }
    const reach = S.own.magnet || A.pet().magnet ? 5 : 1.5; for (const c of W.coins) if (c.wait <= 0 && Math.hypot(p.x - c.x, p.z - c.z, p.y + 1 - c.y) < reach) { c.wait = 60; pay(25 * (A.pet().coins || 1)); A.burst(c.x, c.y, c.z, [0xffc300, 0xfff3a0], 7, 4); sfx.coin(); }
    if (!temple()) tower();
    if (A.inFight()) { $('ask').innerHTML = A.bossText(); $('ask').hidden = false; }
    const spot = digNow && digSpot(p); if (spot) { $('ask').textContent = digNow.text; $('ask').hidden = false; }
    nearStation = stations.find(s => Math.hypot(p.x - s.x, p.z - s.z) < s.r && Math.abs(p.y) < 2 && !A.inFight()) || null; if (spot && !nearStation) nearStation = digStation; $('use').hidden = !nearStation; if (nearStation) $('use').textContent = nearStation === digStation && S.skills.dig.level < 3 ? `Dig at (${spot})`.replace(',', ', ') : nearStation.say;
  } else { p.speed = 0; input.jump = false; if (!playing) { W.view.yaw += dt * .05; } }
  for (const f of falling) { f.fall += dt * 30; f.m.position.y -= f.fall * dt; }
  moveCrowd(dt);
  for (const s of stations) if (s.sign) s.sign.visible = s.sign.position.distanceTo(W.camera.position) > 7; // a sign in your face hides the game
  if ((qT -= dt) < 0 && playing) { qT = .4; hud(); const at = digNow?.miss > 2 ? digAt(digNow.x, digNow.y) : digNow && digSpot(p) ? null : quest().at; arrow.at = at; beam.visible = !!at; if (at) beam.position.set(at[0], 10, at[1]); }
  const a = arrow.at, far = a && Math.hypot(a[0] - p.x, a[1] - p.z); arrow.visible = playing && !busy && far > 5 && !onCourse(p);
  if (arrow.visible) { arrow.rotation.y = Math.atan2(a[0] - p.x, a[1] - p.z); arrow.position.set(p.x + Math.sin(arrow.rotation.y) * 2, p.y + .25, p.z + Math.cos(arrow.rotation.y) * 2); }
  A.step(dt, playing && !busy); $('ride').hidden = !S.own.board; beam.material.opacity = .22 + Math.sin(performance.now() / 300) * .08; W.tick(dt);
}
function loop(now) { requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; step(dt); }

async function start(hot) {
  let d = hot?.save; if (!d) try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* unreadable: begin fresh */ } if (d) S = load(d);
  await Promise.race([document.fonts?.load('40px "Lilita One"').catch(() => {}), new Promise(r => setTimeout(r, 2500))]); // signs are drawn with this font
  try { W = createWorld(cv); } catch (e) { console.error(e); $('load').textContent = 'This device could not start 3D graphics. Try another browser, such as Chrome or Safari.'; return; }
  const { T, scene } = W; arrow = new T.Mesh(new T.ConeGeometry(.4, 1.1, 4).rotateX(Math.PI / 2).scale(1, .35, 1), new T.MeshBasicMaterial({ color: 0xff4d4d })); beam = new T.Mesh(new T.CylinderGeometry(.9, .9, 22, 16, 1, true), new T.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, side: T.DoubleSide, depthWrite: false })); beam.visible = false; scene.add(arrow, beam);
  S.bridges.forEach((b, i) => { if (b) W.layPlanks(i, [3, 4, 3], 10, true); }); signs(); dress(); resetCourse(); resetPath();
  A = createAction(W, { S: () => S, pay, tried, toast, sfx, open: (t, b) => { open(t, b); $('next').onclick = shut; }, done: k => { if (!S.done[k]) { S.done[k] = true; save(); } } }); W.hooks.look = A.look; [0, 1, 2].forEach(i => newcomer(SPOT(i))); hud();
  if (hot?.at) { [W.pl.x, W.pl.y, W.pl.z] = hot.at; }
  $('load').hidden = true; $('play').hidden = false; W.view.yaw = .5; W.view.dist = 17;
  $('play').onclick = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); } catch { /* silent */ } playing = true; document.body.classList.remove('title'); W.view.yaw = 0; W.view.dist = 11; hud(); };
  if (location.hash === '#test') window.cove = { W, A, keys, input, get riding() { return riding; }, step, get S() { return S; }, hud, get orderNow() { return orderNow; }, get iceNow() { return iceNow; }, get digNow() { return digNow; }, resetPath, get bridgeNow() { return bridgeNow; }, get cratesNow() { return cratesNow; }, resetCourse, signs };
  window.claude?.hot?.snapshot(() => ({ save: S, at: W.pl.x > 4 ? [W.pl.x, W.pl.y, W.pl.z] : null })); requestAnimationFrame(loop);
}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
try { if (location.protocol === 'https:' && !window.claude) navigator.serviceWorker?.register('sw.js').catch(() => {}); } catch { /* not allowed here */ }
