// Draws each dish from above, on enamel. Same recipe, same picture, every time.
const P = Math.PI * 2, f = n => n.toFixed(1);
function rng(s) { let h = 7; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }; }
const circle = (x, y, r, c, more = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}" ${more}/>`;
const CLOTHS = ['#ffd23f', '#9cc9f0', '#f7b0a1', '#b9d98a', '#f3e3c3', '#ff9d6b', '#c9bdf0'];

export function drawDish(id, art) {
  const [kind, food, bit, green] = art.split(' '), R = rng(id), out = [];
  const X = 120, Y = 85, clip = `c-${id}-${Math.floor(Math.random() * 1e6)}`;
  const cloth = CLOTHS[Math.floor(rng(id + 'cloth')() * CLOTHS.length)];
  const put = s => out.push(s);
  const spot = (max, min = 0) => { const a = R() * P, d = min + Math.sqrt(R()) * (max - min); return [X + Math.cos(a) * d, Y + Math.sin(a) * d]; };
  const ring = (n, d, turn = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * P + turn; return [X + Math.cos(a) * d, Y + Math.sin(a) * d, a]; });
  const blob = (x, y, r, c, sq = 0.25) => {
    const n = 7, t = R() * P, p = Array.from({ length: n }, (_, i) => { const a = t + i / n * P, d = r * (1 - sq * R()); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; });
    const mid = (a, b) => `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
    return `<path fill="${c}" d="M${mid(p[n - 1], p[0])}${p.map((q, i) => `Q${f(q[0])} ${f(q[1])} ${mid(q, p[(i + 1) % n])}`).join('')}Z"/>`;
  };
  // A solid thing: shadow down and right, body, light edge up and left.
  const lump = (x, y, r, c) => { const b = blob(x, y, r, c); put(`<g transform="translate(2 3)" opacity=".28">${b.replace(c, '#1c0d08')}</g>${b}<ellipse cx="${f(x - r * .28)}" cy="${f(y - r * .32)}" rx="${f(r * .36)}" ry="${f(r * .2)}" fill="#fff" opacity=".28" transform="rotate(-28 ${f(x)} ${f(y)})"/>`); };
  const leaf = (x, y, s = 7, c = green) => { const a = f(R() * 360); put(`<path transform="translate(${f(x)} ${f(y)}) rotate(${a})" d="M${-s} 0Q0 ${-s * .75} ${s} 0Q0 ${s * .75} ${-s} 0Z" fill="${c}"/><path transform="translate(${f(x)} ${f(y)}) rotate(${a})" d="M${-s * .8} 0H${s * .7}" stroke="#fff" stroke-opacity=".35" stroke-width=".9"/>`); };
  const leaves = (n, max = 40, s, c) => { for (let i = 0; i < n; i++) leaf(...spot(max), s, c); };
  const pool = c => put(circle(X, Y, 58, c) + `<path d="M${X - 50} ${Y - 14}A52 52 0 0 1 ${X - 8} ${Y - 51}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="4" stroke-linecap="round"/>`);
  const deep = !['slab', 'pieces', 'pie', 'cake', 'burger', 'tacos', 'petals', 'wellington', 'pizza', 'rounds', 'round'].includes(kind);
  const egg = (x, y, r) => { put(`<g transform="translate(1.5 2.5)" opacity=".2">${circle(x, y, r, '#000')}</g>` + blob(x, y, r * 1.12, '#fffdf6', .16) + circle(x, y, r * .45, '#f7a81b') + circle(x - r * .14, y - r * .16, r * .13, '#fff', 'opacity=".7"')); };

  ({
    stew() { pool(food); ring(6, 34, R() * P).forEach(([x, y]) => lump(x, y, 11 + R() * 5, bit)); for (let i = 0; i < 4; i++) lump(...spot(18), 10 + R() * 4, bit); leaves(8, 46, 5); },
    soup() { pool(food); for (let i = 0; i < 9; i++) lump(...spot(42), 7 + R() * 5, bit); leaves(7, 42, 5); },
    noodles() { pool(food); for (let i = 0; i < 34; i++) { const [x, y] = spot(34), a = R() * P, d = 24 + R() * 14; put(`<path d="M${f(x - Math.cos(a) * d)} ${f(y - Math.sin(a) * d)}Q${f(x + Math.sin(a) * 26)} ${f(y - Math.cos(a) * 26)} ${f(x + Math.cos(a) * d)} ${f(y + Math.sin(a) * d)}" fill="none" stroke="${i % 4 ? bit : food}" stroke-width="4" stroke-linecap="round"/>`); } for (let i = 0; i < 6; i++) lump(...spot(17), 7 + R() * 4, food); leaves(6, 24, 7); },
    grains() { pool(food); for (let i = 0; i < 120; i++) { const [x, y] = spot(54); put(`<rect x="${f(x)}" y="${f(y)}" width="8" height="3.4" rx="1.7" fill="${i % 3 ? '#fff' : bit}" opacity="${i % 3 ? .35 : 1}" transform="rotate(${f(R() * 180)} ${f(x)} ${f(y)})"/>`); } for (let i = 0; i < 6; i++) lump(...spot(24), 7 + R() * 4, bit); leaves(9, 36, 5); },
    pieces() { ring(5, 27, R()).forEach(([x, y], i) => { lump(x, y, 19 + R() * 3, i % 2 ? bit : food); }); lump(X, Y, 17, food); leaves(8, 44, 5.5); },
    rounds() { put(circle(X, Y, 40, food, 'opacity=".45"')); ring(6, 30, .3).concat([[X, Y]]).forEach(([x, y]) => put(circle(x + 2, y + 3, 13.5, '#1c0d08', 'opacity=".25"') + circle(x, y, 13.5, bit) + circle(x, y, 9.5, food, 'opacity=".55"') + circle(x - 4, y - 4, 3, '#fff', 'opacity=".4"'))); leaves(6, 46, 4.5); },
    meatballs() { pool(food); ring(6, 31, .2).concat([[X, Y]]).forEach(([x, y]) => lump(x, y, 13.5, bit)); for (let i = 0; i < 16; i++) put(circle(...spot(50), 2.6, green)); leaves(4, 40, 5, '#5b8f3c'); },
    slab() { put(`<g transform="rotate(-18 ${X} ${Y})"><rect x="${X - 44}" y="${Y - 19}" width="92" height="44" rx="19" fill="#1c0d08" opacity=".22"/><rect x="${X - 46}" y="${Y - 23}" width="92" height="44" rx="19" fill="${food}"/>${[-24, -4, 16, 32].map(d => `<path d="M${X + d} ${Y - 18}q-9 18 -3 34" fill="none" stroke="${bit}" stroke-width="5" stroke-linecap="round"/>`).join('')}<path d="M${X - 34} ${Y - 16}h54" stroke="#fff" stroke-opacity=".4" stroke-width="4" stroke-linecap="round"/></g>`); leaves(9, 44, 5); },
    round() { put(circle(X + 2, Y + 4, 49, '#1c0d08', 'opacity=".22"') + circle(X, Y, 49, green === '#d08a25' ? green : bit) + circle(X, Y, 44, food)); for (let i = 0; i < 16; i++) put(blob(...spot(35), 5 + R() * 7, bit).replace('/>', ' opacity=".8"/>')); leaves(5, 30, 4.5); },
    cake() { put(`<g transform="translate(3 5)" opacity=".25"><path d="M${X} ${Y}L${X + 47} ${Y - 14}A49 49 0 1 1 ${X + 25} ${Y - 42}Z"/></g><path d="M${X} ${Y}L${X + 47} ${Y - 14}A49 49 0 1 1 ${X + 25} ${Y - 42}Z" fill="${food}"/><path d="M${X - 4} ${Y + 2}L${X + 38} ${Y - 9}A41 41 0 1 1 ${X + 18} ${Y - 37}Z" fill="${bit}"/><path d="M${X - 36} ${Y - 14}A38 38 0 0 1 ${X - 6} ${Y - 37}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>`); ring(9, 32, 0).slice(1, 8).forEach(([x, y]) => put(circle(x, y, 4.2, green))); },
    pie() { put(circle(X + 2, Y + 4, 52, '#1c0d08', 'opacity=".22"') + ring(16, 46).map(([x, y]) => circle(x, y, 9, food)).join('') + circle(X, Y, 46, food) + circle(X, Y, 38, green)); [[14, 30], [9, 18], [4, 7]].forEach(([n, d]) => ring(n, d, d).forEach(([x, y, a]) => put(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="6.5" ry="10.5" fill="${bit}" stroke="${food}" stroke-width="1.6" transform="rotate(${f(a * 57.3 + 25)} ${f(x)} ${f(y)})"/>`))); },
    eggs() { pool(food); for (let i = 0; i < 9; i++) lump(...spot(48, 10), 7 + R() * 4, green === '#c9742c' ? green : food); ring(4, 27, .6).forEach(([x, y]) => egg(x, y, 14.5)); leaves(8, 48, 5, '#4f8f3a'); },
    burger() { put(blob(X, Y + 3, 53, green, .2) + `<rect x="${X - 36}" y="${Y - 33}" width="72" height="72" rx="5" fill="${bit}" transform="rotate(20 ${X} ${Y})"/>` + circle(X, Y + 2, 41, food) + circle(X + 1, Y + 3, 38, '#1c0d08', 'opacity=".3"') + circle(X, Y - 1, 37, '#dd9440') + circle(X - 5, Y - 6, 27, '#eeb060')); for (let i = 0; i < 22; i++) { const [x, y] = spot(28); put(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="2.5" ry="1.4" fill="#fff3d6" transform="rotate(${f(R() * 180)} ${f(x)} ${f(y)})"/>`); } },
    pizza() { put(circle(X + 2, Y + 4, 54, '#1c0d08', 'opacity=".22"') + circle(X, Y, 54, '#dda24d') + circle(X, Y, 46, food)); for (let i = 0; i < 11; i++) put(blob(...spot(37), 8 + R() * 5, bit)); leaves(6, 34, 8.5); put(ring(3, 54).map(([x, y]) => `<path d="M${f(x)} ${f(y)}L${f(2 * X - x)} ${f(2 * Y - y)}" stroke="#8a3a14" stroke-opacity=".45" stroke-width="1.5"/>`).join('')); },
    shrimp() { pool(food); ring(6, 30, .2).concat([[X, Y, 2]]).forEach(([x, y, a]) => put(`<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a * 57.3 + 40)})"><path d="M-9 5A10 10 0 1 1 8 7" fill="none" stroke="#1c0d08" stroke-opacity=".18" stroke-width="8.5" stroke-linecap="round" transform="translate(1.5 2.5)"/><path d="M-9 5A10 10 0 1 1 8 7" fill="none" stroke="${bit}" stroke-width="8.5" stroke-linecap="round"/><path d="M-9 3A10 10 0 0 1 8 4" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-dasharray="3 4"/><path d="M8 7l5 7-9-1z" fill="#d9502c"/></g>`)); leaves(9, 48, 5); },
    tacos() { [[-28, -17], [27, -13], [0, 23]].forEach(([dx, dy]) => { const x = X + dx, y = Y + dy; put(circle(x + 2, y + 3, 25, '#1c0d08', 'opacity=".22"') + circle(x, y, 25, bit) + circle(x, y, 22, '#fff', 'opacity=".18"')); for (let i = 0; i < 6; i++) lump(x - 13 + i * 5.2, y + (R() - .5) * 13, 6.5, food); for (let i = 0; i < 6; i++) put(circle(x - 12 + R() * 24, y - 6 + R() * 12, 1.9, i % 2 ? '#fff' : '#f3c9d8')); leaf(x - 6, y - 2, 5, '#5aa03e'); leaf(x + 9, y + 3, 5, '#5aa03e'); }); },
    petals() { ring(9, 29, .1).forEach(([x, y, a]) => put(`<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a * 57.3)})"><ellipse cx="1.5" cy="3" rx="19" ry="11" fill="#1c0d08" opacity=".16"/><ellipse rx="19" ry="11" fill="${food}"/><path d="M-12 -5q5 5 0 10M-3 -8q6 8 0 16M7 -7q5 7 0 14" fill="none" stroke="${bit}" stroke-width="2.4"/><circle cx="4" r="4.6" fill="${green}"/><circle cx="4" r="2.4" fill="#dff0c4"/></g>`)); leaves(5, 9, 6); },
    bibimbap() { pool(food); const c = [bit, green, '#f7ecd0', '#6b3a22', '#b8cf6a', '#4a2f22']; ring(6, 52).forEach(([x, y, a], i) => { const b = a + P / 6; put(`<path d="M${X} ${Y}L${f(x)} ${f(y)}A52 52 0 0 1 ${f(X + Math.cos(b) * 52)} ${f(Y + Math.sin(b) * 52)}Z" fill="${c[i]}"/>`); for (let k = 0; k < 7; k++) { const t = a + .12 + R() * (P / 6 - .24), d = 22 + R() * 24; put(`<path d="M${f(X + Math.cos(t) * d)} ${f(Y + Math.sin(t) * d)}l${f(R() * 12 - 6)} ${f(R() * 12 - 6)}" stroke="${k % 2 ? '#fff' : '#1c0d08'}" stroke-opacity=".28" stroke-width="3" stroke-linecap="round"/>`); } }); egg(X, Y, 19); },
    wellington() { [[-27, 10], [0, -2], [27, -14]].forEach(([dx, dy]) => { const x = X + dx, y = Y + dy, e = (rx, ry, c, o = '') => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" fill="${c}" ${o}/>`; put(`<g transform="translate(3 4)" opacity=".25">${e(24, 32, '#1c0d08')}</g>` + e(24, 32, food) + e(20, 28, green) + e(16.5, 24, bit) + e(10, 16, '#c9545a')); }); leaves(6, 50, 5, '#4f8f3a'); },
  }[kind] || (() => pool(food || '#ccc')))();

  return `<svg viewBox="0 0 240 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><clipPath id="${clip}"><circle cx="${X}" cy="${Y}" r="${deep ? 58 : 62}"/></clipPath></defs><rect width="240" height="170" fill="${cloth}"/>`
    + [...Array(7)].map((_, i) => `<path d="M${i * 40} 0V170M0 ${i * 40 - 15}H240" stroke="#fff" stroke-opacity=".28" stroke-width="13"/>`).join('')
    + circle(X + 5, Y + 8, 71, '#1c0d08', 'opacity=".2"') + circle(X, Y, 71, '#fff') + `<circle cx="${X}" cy="${Y}" r="69.5" fill="none" stroke="#2743b0" stroke-width="3.5"/>`
    + circle(X, Y, 60, deep ? '#d9dfec' : '#f3f5fa') + `<g clip-path="url(#${clip})">${out.join('')}</g></svg>`;
}

export const KINDS = ['stew', 'soup', 'noodles', 'grains', 'pieces', 'rounds', 'meatballs', 'slab', 'round', 'cake', 'pie', 'eggs', 'burger', 'pizza', 'shrimp', 'tacos', 'petals', 'bibimbap', 'wellington'];

export const ART_FOR = {
  Beef: 'stew #6a2c1e #8f4a2c #5b8f3c', Pork: 'pieces #c98a4e #a85f2f #5b8f3c', Lamb: 'stew #a5301c #7c3a22 #5b8f3c', Chicken: 'pieces #d8964a #b9702c #5b8f3c',
  Seafood: 'shrimp #f6e7b8 #ee7f52 #4d8a3a', Vegetables: 'stew #8fb04a #e0812f #3f7f33', 'Eggs and cheese': 'eggs #f0c14b #ffffff #4d8a3a', 'Beans and lentils': 'stew #b5662a #e3b765 #4c8f3c',
  'Pasta and rice': 'noodles #e2512e #f0c55c #3f8a3f', Baking: 'round #e3ad55 #c98634 #5b7f3a', Sweets: 'cake #7a3d17 #a8602c #f7e7c8',
};
