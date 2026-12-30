// Pixel art. Sprites are the left half of a 16 x 16 picture, one letter per pixel, mirrored when drawn.
// Colors come from these tables only, never from saved text.
export const SKINS = { green: ['Swamp', 0, '#4be04b', '#178a2e', '#c8ff9a'], blue: ['Ice', 40, '#55d8ff', '#1f6fd0', '#e4fbff'], pink: ['Neon', 60, '#ff55d4', '#a3148c', '#ffd0f4'], gold: ['Gold', 100, '#ffd23c', '#b97a00', '#fff4b8'], red: ['Lava', 150, '#ff5a36', '#a81616', '#ffd08a'], night: ['Shadow', 250, '#8d86ff', '#43389e', '#d9d5ff'] };
export const HATS = { none: ['Nothing', 0], shades: ['Shades', 50], mohawk: ['Mohawk', 120], crown: ['Crown', 220] };
const PIX = { K: '#000', W: '#fff', R: '#ff3b3b', Y: '#ffd23c', C: '#55d8ff', M: '#e54be5', S: '#d8a05a', E: '#8f1f1f', T: '#1f6fd0', P: '#7a1b8a', V: '#c9c9d8' };
const px = (rows, pal = PIX) => `<svg viewBox="0 0 16 ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rows.map((r, y) => [...r, ...[...r].reverse()].map((c, x) => c === '.' ? '' : `<path fill="${pal[c]}" d="M${x} ${y}h1v1h-1z"/>`).join('')).join('')}</svg>`;
const FROG = ['........', '..GGG...', '.GGGGG..', '.GDDDG..', '.GWKKGGG', '.GWKKGGG', '.GGGGGGG', 'GGGGGGGG', 'GDDDDDDD', 'GGGGGGGG', '.GGLLLLL', 'GGGLLLLL', 'GGGDLLLL', 'GGGGDLLL', 'DGGGDDDD', 'DDD.....'];
const MOODS = { happy: {}, gulp: { 3: '.GWWWG..', 8: 'GKKKKKKK', 9: 'GKRRRRRR', 10: '.GKKKKKK' }, ouch: { 3: '.GKGKG..', 4: '.GGKGGGG', 5: '.GKGKGGG', 8: 'GGGDDDDD', 9: 'GGDGGGGG' } };
const TOPS = { shades: { 3: 'MMMMMMMM', 4: 'MTCTTMGG', 5: '.MTTMGGG' }, mohawk: { 0: '.......M', 1: '..GGG..M', 2: '.GGGGG.M', 3: '.GDDDG.M' }, crown: { 1: '..GGG.Y.', 2: '.GGGGGYY', 3: '.GDDDGYY' } };
export const frog = (skin = 'green', hat = 'none', mood = 'happy') => {
  const [, , G, D, L] = SKINS[skin] || SKINS.green, rows = [...FROG];
  for (const over of [MOODS[mood], TOPS[hat]]) for (const y in over || {}) rows[y] = over[y];
  return px(rows, { ...PIX, G, D, L });
};
// What each enemy does is in app.js. Names and drawings are this game's own.
export const FOES = {
  snapper: ['Snapper', 'Swims in a straight line.', ['........', '......SS', '.....SKS', '.....SSS', '.SS.RRRR', 'SSSRRRRR', '.SRREERR', '..RRERRR', '..REERRE', '..RRERRR', '.SRREERR', 'SSSRRRRR', '.SS.RRRR', '.......S', '.......S', '........']],
  drifter: ['Drifter', 'Turns when you least expect it.', ['........', '....C...', '.....C.C', 'VV...CCC', 'VVVV.CRC', '.VVVVCCC', '..VVVCCC', '....CCCC', '..CCTTTT', '.C..CCCC', '.C.CTTTT', '..C.CCCC', '.C..TTTT', '.....CCC', '......TC', '.......C']],
  stalker: ['Stalker', 'Hunts you down.', ['........', '...YYY..', '...YKY.Y', '..YYYYYY', '..YYYYYY', '...YYYYY', '...WYYYY', '...YYYYY', '...WYYYY', '...YYYYY', '....WYYY', '....YYYY', '....WYYY', '....YKYY', '.....YYY', '........']],
  sludge: ['Sludge', 'Refills squares you already cleared.', ['........', '........', '......MM', '....MMMM', '...MMMMM', '..MMWWMM', '..MMWKMM', '.MMMMMMM', '.MMMMMMM', '.MMKKKKK', '.MMMKWKW', 'MMMMMMMM', 'MMMMMMMM', 'MPMMPMMP', 'M.MP.MM.', '........']],
};
export const foe = kind => px(FOES[kind][2]);

// Night swamp title picture, drawn on a coarse pixel grid
export const scene = (skin, hat) => {
  const out = [], box = (x, y, w, h, c) => out.push(`<path fill="${c}" d="M${x} ${y}h${w}v${h}h${-w}z"/>`);
  for (const [x, y] of [[9, 6], [24, 15], [38, 5], [52, 12], [98, 4], [148, 9], [139, 22], [17, 26], [66, 4], [154, 28]]) box(x, y, 1, 1, '#fff');
  for (let y = -12; y <= 12; y++) { const w = Math.round(Math.sqrt(150 - y * y)); box(118 - w, 20 + y, w * 2, 1, y > 6 ? '#e54be5' : y > 0 ? '#ff7ab8' : '#ffd23c'); }
  for (const y of [22, 25, 28, 31]) box(100, y, 36, 1, '#0a0014');
  [14, 9, 17, 11, 6, 13, 19, 10, 15, 7, 12, 18, 8, 14, 10, 16].forEach((h, i) => { box(i * 10, 42 - h, 10, h, '#1d0b38'); box(i * 10 + 3, 40 - h, 4, 2, '#1d0b38'); });
  box(0, 42, 160, 28, '#12305e'); box(0, 42, 160, 1, '#55d8ff');
  for (const [x, y, w] of [[104, 45, 28], [109, 48, 18], [113, 51, 10], [6, 47, 12], [30, 52, 9], [136, 56, 14], [12, 61, 16], [116, 63, 12]]) box(x, y, w, 1, x > 100 && x < 115 && y < 52 ? '#ff7ab8' : '#2f6db4');
  for (const [x, h] of [[4, 30], [9, 22], [14, 34], [146, 32], [152, 24], [157, 36]]) { box(x, 70 - h, 1, h, '#0f6a3a'); box(x - 1, 70 - h, 3, 7, '#8a4a1f'); }
  box(28, 57, 4, 2, '#0f6a3a'); box(36, 57, 4, 2, '#0f6a3a'); box(29, 57, 2, 1, '#ffd23c'); box(37, 57, 2, 1, '#ffd23c');
  box(56, 63, 48, 4, '#178a2e'); box(60, 62, 40, 1, '#4be04b'); box(60, 67, 40, 1, '#0b4f1c');
  return `<div class="scene" aria-hidden="true"><svg viewBox="0 0 160 70" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges">${out.join('')}</svg><div class="hero">${frog(skin, hat)}</div></div>`;
};

// One 16 x 16 picture per game, for the menu
const MARKS = {
  skyfall: ['......R.', '.....R.R', '.....RRY', '....RRYY', '....RYYW', '....RSSS', '...RSSSS', '...RSSES', '....SSSS', '........', '........', '........', '..C.....', '.CCC..C.', '.CCC.CCC', 'TTTTTTTT'],
  vault: ['........', '.VVVVVVV', '.VTTTTTT', '.VTTTTTT', '.VTTTTYY', '.VTTTYTT', 'VVTTYTTY', 'VVTTYTYY', '.VTTYTYY', '.VTTYTTY', '.VTTTYTT', '.VTTTTYY', '.VTTTTTT', '.VVVVVVV', '..VV....', '........'],
  sonar: ['........', '.....GGG', '...GG...', '..G.....', '.G....GG', '.G...G..', 'G...G...', 'G...G..Y', 'G...G..Y', 'G...G...', '.G...G..', '.G....GG', '..G.....', '...GG...', '.....GGG', '........'],
  market: ['.......Y', '......YY', '......SS', '.....SSS', '....RRRR', '...RRYYY', '..RRYYWW', '..RRYWWW', '..RRYWWW', '..RRYYWW', '...RRYYY', '....RRRR', '.....SSS', '......SS', '.......Y', '.......Y'],
  blackwater: ['.......R', '......RR', '.....RRR', '.....VYY', '.....VYY', '.....VVV', '.....VVV', '....VVVV', '....VVVV', '....VVEE', '...VVVEE', '...VVVEE', 'TTTTTTTT', 'CTTCCTTT', 'TTTTTTCC', '........'],
  lab: ['.....VVV', '......V.', '......V.', '......V.', '......V.', '.....V..', '....V...', '....VMMM', '...VMMMM', '..VMMWMM', '..VMMMMM', '.VMMMMWM', '.VMMMMMM', '.VVVVVVV', '........', '........'],
};
export const mark = id => id === 'gulp' ? frog() : px(MARKS[id], { ...PIX, G: '#4be04b' });
