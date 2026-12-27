// Matching: turns a few words into a ranked list of films. No network, no page code.

// Words in one group mean roughly the same thing. The first is what the library uses.
const GROUPS = `
horror scary frightening spooky terrifying creepy fear nightmare chilling
comedy funny hilarious laugh laughs humor humorous lighthearted comedic
romance romantic love lovestory lovers datenight date
sci-fi scifi sciencefiction futuristic
action fight fighting adrenaline actionpacked
thriller suspense suspenseful thrilling tense gripping edgy nailbiting
mystery whodunit detective investigation sleuth clues
crime criminals criminal gangster mafia mob mobster
animation animated cartoon anime pixar
family wholesome
forkids kids kid children child familyfriendly kidfriendly
documentary docu nonfiction
western cowboy cowboys outlaw sheriff
musical singing songs broadway
fantasy magic magical enchanted fairytale wizard
sports sport athlete
war battle soldier soldiers military army
history historical period
space astronaut galaxy planet cosmic outerspace
alien aliens extraterrestrial ufo
robot robots android artificialintelligence ai machine
tearjerker sad crying cry emotional heartbreaking moving weepy
heartwarming sweet uplifting feelgood wholesome inspiring happy cheerful hopeful joyful
cozy comforting comfort gentle warm relaxing calm
twisty twist twists mindbending clever puzzle surprising
smart intelligent thoughtful cerebral witty
slow quiet meditative moody atmospheric
dark bleak gritty grim disturbing
weird strange quirky surreal bizarre whimsical offbeat absurd
silly goofy slapstick dumb zany
violent gory bloody brutal gore
ocean sea water sailing underwater boat ship
beach island tropical summer vacation
snow winter cold ice icy snowy
christmas holiday holidays xmas festive
halloween october
autumn fall
ghost ghosts haunted spirit paranormal supernatural
monster monsters creature beast
zombie zombies undead
vampire vampires dracula
witch witches witchcraft
heist robbery steal thief thieves con burglar
revenge vengeance avenge
spy espionage secretagent undercover
police cop cops fbi
killer serialkiller murder slasher murderer
car cars racing driving chase
plane airplane flying pilot aviation
train trains railroad
roadtrip travel journey traveling
food cooking chef restaurant hungry
music band concert musician rock
dance dancing
highschool teen teenage teenager teenagers school
college university
growingup comingofage childhood youth nostalgic
friendship friends buddy friend pals
father dad daddy parents parent
mother mom mum parents parent
marriage married husband wife divorce wedding
sisters sister siblings
brothers brother siblings
gay lgbt lgbtq queer
women feminist woman female girl
truestory biography biopic real true based
newyork nyc manhattan brooklyn
losangeles hollywood california
paris france french
london england british uk
japan japanese tokyo
korea korean
italy italian rome
india indian bollywood
space nasa
dog dogs puppy animal animals pet
dinosaur dinosaurs
superhero superheroes marvel hero comicbook dc
dragon dragons
pirate pirates treasure
timetravel timeloop time
survival survive stranded isolated
lonely loneliness alone solitude
courtroom lawyer trial legal justice
journalist reporter newspaper news
rich wealthy money luxury glamorous
work office job boss
baseball
basketball hoops nba
football nfl
boxing boxer
desert
prison jail escape
classic old oldfashioned vintage
blackandwhite noir
epic grand sweeping
short quick
long
beautiful gorgeous stunning
80s eighties
90s nineties
70s seventies
60s sixties
50s fifties
apocalypse apocalyptic postapocalyptic dystopian dystopia
storm tornado disaster weather hurricane
nature wilderness outdoors mountains forest
underdog underdogs
rain rainy
lasvegas vegas
sanfrancisco sf
`.trim().split('\n').map(l => l.split(' '));

const STOP = new Set('a an and the of in on to for with or is it its at by from as be movie movies film films something about like really very i me my we want'.split(' '));

export const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
export function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is|\d0s)$/.test(w)) return w.slice(0, -1);
  return w;
}
const key = w => stem(norm(w));

const near = new Map(); // word -> words with a similar meaning
for (const g of GROUPS) {
  const ks = [...new Set(g.map(key))];
  for (const a of ks) {
    if (!near.has(a)) near.set(a, new Set());
    for (const b of ks) if (a !== b) near.get(a).add(b);
  }
}

// "new york, twisty; heist" -> ['new york', 'twisty', 'heist']. Commas keep phrases together.
export function parseWords(text, max = 12) {
  const parts = /[,;\n]/.test(text) ? text.split(/[,;\n]+/) : text.split(/\s+/);
  const seen = new Set(), out = [];
  for (const p of parts) {
    const t = p.trim(), k = key(t);
    if (!k || STOP.has(k) || seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out.slice(0, max);
}

export function parseStarter(text) {
  return text.trim().split('\n').map(l => {
    const [title, year, minutes, rating, genres, tags, pitch] = l.split('|');
    return { title, year: +year, minutes: +minutes, rating, genres: genres.split(','), tags: tags.split(','), pitch, fame: 1, picked: true };
  });
}

// Adds animal tags to the films ANIMALS lists.
export function tagAnimals(films, text) {
  const tags = new Map();
  for (const line of text.trim().split('\n')) {
    const [animal, list] = line.split(/: (.*)/s);
    for (const f of list.split(', ')) { const [t, y] = f.split('|'), id = filmId({ title: t, year: y }); tags.set(id, [...(tags.get(id) || []), animal]); }
  }
  return films.map(f => { const t = tags.get(filmId(f)); return t ? { ...f, tags: [...new Set([...f.tags, ...t, 'animal'])] } : f; });
}

export const filmId = f => `${norm(f.title)}-${f.year}`;

// Moods the catalog never states but its genres and themes suggest. Weaker than a hand tag.
const MOODS = [
  ['cozy', /romantic comedy|family|children|christmas|cozy|baking|village life/], ['silly', /slapstick|parody|spoof|farce|sex comedy|screwball/],
  ['twisty', /psychological thriller|mystery|whodunit|plot twist|conspiracy|giallo|amnesia/], ['sad', /melodrama|tragedy|grief|terminal|death of|loss/],
  ['slow', /arthouse|art film|poetic|minimalis|slow cinema/], ['dark', /noir|crime|serial kill|dystopia|revenge|dark comedy|black comedy/],
  ['weird', /surreal|absurd|experimental|cult|body horror|avant/], ['heartwarming', /family|coming-of-age|friendship|feel-good|children/],
  ['tense', /thriller|survival|hostage|disaster|kidnapping/], ['mindbending', /time travel|time loop|parallel universe|dream|simulat|psychological|surreal/],
  ['epic', /epic|sword-and-sandal|peplum/], ['funny', /comedy|parody|comic/], ['scary', /horror|slasher|supernatural|haunted/],
];

const madeForKids = f => f.genres.some(g => /^(family|children|children's|kids)$/.test(g)) || f.genres.some(g => /animat/.test(g)) && /^P?G$/.test(f.rating);

export function buildIndex(films) {
  const index = new Map();
  films.forEach((f, i) => {
    const mine = new Map();
    const put = (w, weight) => { const k = key(w); if (k && !STOP.has(k) && weight > (mine.get(k) || 0)) mine.set(k, weight); };
    for (const t of [...f.genres, ...f.tags]) { put(t, 1); if (/\s/.test(t)) t.split(/\s+/).forEach(w => w.length > 2 && put(w, .8)); }
    (f.people || []).forEach(p => { put(p, 1); put(p.split(' ').at(-1), /\b(the|and)\b/i.test(p) ? .3 : .9); }); // not Eric Burdon and the Animals
    if (!f.picked) { const about = [...f.genres, ...f.tags].join('|'); const grim = /horror|slasher|serial kill|thriller/.test(about); for (const [m, re] of MOODS) if (re.test(about) && !(grim && /cozy|heartwarming/.test(m))) put(m, .6); }
    // "Family" as a kind of film, not as a topic: plenty of horror is about families.
    if (madeForKids(f)) put('for kids', 1);
    if (madeForKids(f)) put('for ages 10 and up', 1);
    else if (/^PG(-13)?$/.test(f.rating) && ![...f.genres, ...f.tags].some(g => /^(crime|dark|bleak|intense|gritty|drama)$/.test(g)) && [...f.genres, ...f.tags].some(g => /adventure|fantasy|superhero|sci-fi/.test(g))) put('for ages 10 and up', 1);
    // A title word is a weak hint: Office Space is not about space.
    f.title.split(/[\s:,-]+/).forEach(w => w.length > 2 && put(w, .35));
    if (f.year) put(`${String(Math.floor(f.year / 10) * 10).slice(f.year < 2000 ? 2 : 0)}s`, .8);
    for (const [k, w] of mine) { let a = index.get(k); if (!a) index.set(k, a = []); a.push(i, w); }
  });
  return { films, index };
}

// ---- Reading sentences

// Words that carry no wish when they turn up in a sentence.
const FILLER = new Set([...STOP, ...`im ive id ill you your youre he she they them their he's his her us our who what when where which why how this these those there here
am are was were been being do does did doing have has had having can could would should will shall may might must so too very much many more most some any all both each every few lot lots bit kind sort type
if then than because while until into onto over under up down out off again also just only even still maybe perhaps please thanks tonight today night evening weekend time times year years day
want wants wanted need needs looking look find show give get got make makes made making let lets go going come feel feels feeling mood think know see seen seeing watch watching watched keep keeps
something anything everything someone anyone everyone nothing thing things stuff one ones good great nice best better cool awesome amazing fun enjoy loves loved based against hate prefer rather
set takes place story stories plot character characters scene scenes end ending ends start real new old big little long short theme themed vibe vibes full other another same different way people person guy guys man men
not no never without dont doesnt didnt isnt arent wont cant avoid except but bored tired work after before during around through between where that thats its`.split(/\s+/).map(norm)]);
const NOT = new Set('not no without never nothing dont doesnt isnt arent avoid except hate minus neither nor'.split(' '));
const ENDS_NOT = new Set('but just something with about that where instead rather prefer want maybe although though'.split(' '));
const NUMBER = { one: 1, two: 2, three: 3, a: 1, an: 1, ninety: 90 };
const strong = (index, k) => { const a = index.get(k); if (!a) return false; for (let j = 1; j < a.length; j += 2) if (a[j] >= .8) return true; return false; };

// Exact title, then the start of a longer one ("Harry Potter"); the best known film wins.
function filmNamed(lib, words) {
  if (!lib.titles) {
    lib.titles = new Map();
    lib.films.forEach(f => {
      const t = norm(f.title);
      for (const k of [t, t.replace(/^the(?=.{3})/, '')]) if (!((lib.titles.get(k)?.fame || 0) >= (f.fame || 0) && lib.titles.has(k))) lib.titles.set(k, f);
    });
  }
  for (let n = Math.min(9, words.length); n; n--) {
    const k = norm(words.slice(0, n).join('')), exact = lib.titles.get(k);
    if (exact && (n > 1 || exact.fame >= .6) && !(n === 1 && FILLER.has(k))) return { film: exact, n };
    if (n < 2 || n > 5 || k.length < 7 || words.slice(0, n).every(w => FILLER.has(norm(w)))) continue;
    let best = null;
    for (const [t, f] of lib.titles) if (t.startsWith(k) && f.fame >= .6 && f.fame > (best?.fame || 0)) best = f;
    if (best) return { film: best, n };
  }
  return null;
}

const AGE = '(?:\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen)';
const JOIN = '(?:[\\s-]*(?:years?|yrs?)?[\\s-]*(?:olds?)?\\s*(?:,|and|&|to|or|-)\\s*(?:and\\s+)?(?:(?:my|our|an?)\\s+)?)';
const AGES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'.split(' ');
const youngest = text => Math.min(...text.match(new RegExp(AGE, 'g')).map(a => AGES.includes(a) ? AGES.indexOf(a) : +a));

// lines: what was typed, each a word or a whole sentence.
// Returns { words, avoid, like: [films], maxMinutes, maxRating, kids, unknown }
export function understand(lib, lines) {
  const q = { words: [], avoid: [], like: [], maxMinutes: 0, maxRating: '', kids: false, unknown: [] };
  const young = age => {
    q.maxRating = strictest([q.maxRating, age <= 6 ? 'G' : age <= 9 ? 'PG' : age <= 16 ? 'PG-13' : '']);
    if (age <= 12) q.kids = true; // PG-13 from 10 on, still without horror and the like
    return ' , ';
  };
  const put = (list, w) => { const k = key(w); if (!list.some(x => key(x) === k)) list.push(w); };
  for (const line of lines) {
    let text = line.toLowerCase().replace(/[\u2018\u2019']/g, '')
      .replace(/\b(?:under|below|less than|shorter than|no longer than|no more than|max(?:imum)?)\s+(\d+(?:\.\d+)?|one|two|three|an?|ninety)(\s+and an? half)?\s*(hours?|hrs?|h|minutes?|mins?)\b(\s+and an? half)?/g, (_, n, h1, unit, h2) => {
        const v = (NUMBER[n] ?? +n) + (h1 || h2 ? .5 : 0); q.maxMinutes = Math.round(unit[0] === 'h' ? v * 60 : v); return ' , ';
      })
      // The kids are not watching.
      .replace(/\b(?:without|not for|no)\s+(?:(?:the|my|our)\s+)?(?:kids?|children)\b|\b(?:kids?|children)\s+(?:are|will be|is)\s+(?:asleep|in bed|away|out|not)\b|\bafter\s+(?:(?:the|my|our)\s+)?(?:kids?|children)\b[^,.;]*/g, ' , ')
      // "8 and 10 year old", "ages 8-10", "my 8yo": the youngest decides.
      .replace(new RegExp(`\\b(?:ages?|aged)\\s+(${AGE}(?:${JOIN}${AGE})*)\\b(?!\\s*(?:hours?|hrs?|min))`, 'g'), (_, a) => young(youngest(a)))
      .replace(new RegExp(`\\b(?:(?:my|our|an?|the)\\s+)?(${AGE}(?:${JOIN}${AGE})*)[\\s-]*(?:(?:years?|yrs?)[\\s-]*olds?|yos?)\\b`, 'g'), (_, a) => young(youngest(a)))
      .replace(/\b(?:kids?|childrens?|family)[\s-]*(?:friendly|movies?|films?|night|appropriate)\b|\b(?:toddlers?|preschoolers?|little ones?|little kids?)\b/g, m => young(/toddler|preschool|little/.test(m) ? 5 : 8))
      .replace(/^\s*(?:the\s+)?(?:kids?|children|family)\s*$/, () => young(8))
      .replace(/\bfor (?:teens?|teenagers?)\b|\b(?:my|our) teens?(?:agers?)?\b/g, () => young(14))
      // Company is not a wish: "with my wife" is not about marriage. Kids are.
      .replace(/\b(?:with|for)\s+(?:my|the|our)\s+(?:whole\s+)?((?:wife|husband|kids?|children|family|son|daughter|friends?|girlfriend|boyfriend|parents|mom|dad)(?:\s*(?:,|and|&)\s*(?:my\s+|the\s+|our\s+)?(?:wife|husband|kids?|children|family|son|daughter|friends?|parents|mom|dad))*)\b/g, (_, who) => /kid|child|family/.test(who) ? young(8) : ' , ')
      .replace(/\b(?:19|20)(\d0)s\b/g, (m, d) => m.startsWith('19') ? d + 's' : m)
      .replace(/\bnot (?:only|just)\b|\bdont mind\b/g, ' ');
    const tokens = text.match(/[\p{L}\p{N}&-]+|[,.;:!?]/gu) || [], sentence = tokens.length > 2;
    let no = 0; // how many more words a "not" still covers
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i], n = norm(w);
      if (!n) { no = 0; continue; }
      if (NOT.has(n) && sentence || NOT.has(n) && tokens.length > 1) { no = 4; continue; }
      if (ENDS_NOT.has(n) || n === 'seen') { no = 0; if (n !== 'like') continue; }
      if (n === 'like' || n === 'similar') {
        const rest = tokens.slice(i + 1 + (norm(tokens[i + 1] || '') === 'to' ? 1 : 0)), cut = rest.findIndex(t => !norm(t));
        const hit = filmNamed(lib, cut < 0 ? rest : rest.slice(0, cut));
        if (hit && !no) { if (!q.like.includes(hit.film)) q.like.push(hit.film); i += hit.n + (rest.length < tokens.length - i - 1 ? 1 : 0); }
        continue;
      }
      // "new york", "time travel", "tom hanks": the longest run the library knows.
      let took = 0;
      for (const size of [3, 2]) {
        const run = tokens.slice(i, i + size), k = key(run.join(''));
        if (run.length < size || run.some(t => !norm(t)) || !near.has(k) && FILLER.has(norm(run[0])) && FILLER.has(norm(run.at(-1)))) continue;
        // "a sad" is not the name Asad.
        if (near.has(k) || !STOP.has(norm(run[0])) && !STOP.has(norm(run.at(-1))) && strong(lib.index, k)) { put(no ? q.avoid : q.words, run.join(' ')); took = size; break; }
      }
      if (took) { i += took - 1; if (no) no--; continue; }
      const k = key(w), known = near.has(k) || (sentence ? strong(lib.index, k) : lib.index.has(k));
      if (no && (n === 'long' || n === 'old')) { put(q.avoid, w); no--; continue; }
      if (sentence && FILLER.has(n) || STOP.has(n)) continue;
      if (n === 'love' && /^(i|id|we|wed|they|you|kids|would|really|all|both|to)$/.test(norm(tokens[i - 1] || ''))) continue; // "we love", not a love story
      if (known) { put(no ? q.avoid : q.words, w); if (no) no--; }
      else if (!sentence) q.unknown.push(w);
    }
  }
  if (q.kids) q.words.push(q.maxRating === 'PG-13' ? 'for ages 10 and up' : 'for kids');
  q.avoid = q.avoid.filter(a => !q.words.some(w => key(w) === key(a)));
  return q;
}

// Imported catalog, one film per line, tab separated:
// title, year, minutes, rating, genres, tags, people, fame (0-1), TMDB number. Lists use "|".
export function parseCatalog(text) {
  const list = s => s ? s.split('|') : [];
  return text.split('\n').filter(Boolean).map(l => {
    const [title, year, minutes, rating, genres, tags, people, fame, tmdb] = l.split('\t');
    return { title, year: +year || 0, minutes: +minutes || 0, rating, genres: list(genres), tags: list(tags), people: list(people), fame: +fame || 0, tmdb: +tmdb || 0 };
  });
}

// Highest rating allowed. A film with no known rating never passes a limit.
const LEVEL = { G: 1, PG: 2, 'PG-13': 3, R: 4, 'NC-17': 5 };
// Older PG films can be rough (Jaws, Poltergeist), so with kids these stay out whatever the rating says.
const NOT_FOR_KIDS = /\b(horror|raunchy|slasher|thriller|erotic|gory|violent|killer|holocaust|disturbing|serial killer|gangster|war film|sex|sexuality|rape|suicide)\b/;
// Deep cuts: nothing hand-picked and nothing widely known (about the top 5,600 films).
export const isDeepCut = f => !f.picked && (f.fame || 0) < .65;
const chance = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 2 ** 32; };
// How much the catalog says about a film, 0 to 1. A match on a bare title and one genre is a guess.
export const detail = f => Math.min(1, (f.genres.length + f.tags.length + (f.people?.length ? 2 : 0)) / 9);
export function allowed(f, o = {}) {
  if (o.deep && !(isDeepCut(f) && f.year)) return false;
  if (f.minutes ? f.minutes < 45 : f.genres.includes('short')) return false; // not enough for a movie night
  if (o.maxRating && !(LEVEL[f.rating] <= LEVEL[o.maxRating])) return false;
  if (o.kids && (f.genres.some(g => g === 'war') || [...f.genres, ...f.tags].some(g => NOT_FOR_KIDS.test(g)))) return false;
  if (o.maxMinutes && !(f.minutes && f.minutes <= o.maxMinutes)) return false;
  if (o.from && !(f.year >= o.from)) return false;
  if (o.to && !(f.year <= o.to)) return false;
  return !o.skip?.has(filmId(f));
}
// The strictest limit among the people watching and the one picked by hand.
export function strictest(ratings) {
  return ratings.filter(r => LEVEL[r]).sort((a, b) => LEVEL[a] - LEVEL[b])[0] || '';
}

// Taste: what a person's thumbs up and down say about genres, themes and people.
export const decade = f => f.year ? `${String(Math.floor(f.year / 10) * 10).slice(f.year < 2000 ? 2 : 0)}s` : '';
export const features = f => [...new Set([...f.genres, ...f.tags, ...(f.people || [])].map(key).concat(decade(f) || []))];
export function tasteOf(ratings) { // [{ thumb: 1 | -1, features }]
  const sum = new Map();
  for (const r of ratings) for (const k of r.features) {
    const x = sum.get(k) || [0, 0];
    sum.set(k, [x[0] + r.thumb, x[1] + 1]);
  }
  // One thumb is a hint, several in the same direction are a preference.
  return new Map([...sum].map(([k, [s, n]]) => [k, s / (n + 2)]));
}
export function likes(taste, f) { // about -1 to 1
  let s = 0;
  const ks = features(f);
  for (const k of ks) s += taste.get(k) || 0;
  return Math.tanh(s / Math.sqrt(ks.length || 1));
}

function scoreWords({ films, index }, query) {
  const { words, like = [], unknown: missing = [] } = Array.isArray(query) ? { words: query } : query;
  const score = new Map(), unknown = [...missing];
  for (const film of like) {
    const sum = new Map(), label = `like ${film.title}`;
    for (const k of features(film)) {
      const a = index.get(k);
      if (!a) continue;
      const idf = Math.log(films.length / (a.length / 2));
      for (let j = 0; j < a.length; j += 2) if (a[j + 1] >= .8 && films[a[j]] !== film) sum.set(a[j], (sum.get(a[j]) || 0) + a[j + 1] * idf);
    }
    const most = Math.max(...[0].concat([...sum.values()].reduce((m, x) => Math.max(m, x), 0)));
    for (const [i, s] of sum) if (s > most * .3) {
      let r = score.get(i);
      if (!r) score.set(i, r = { score: 0, hits: [] });
      r.score += 4 * s / most; r.hits.push(label);
    }
  }
  for (const word of words) {
    const k = key(word), best = new Map();
    const add = (t, factor) => {
      const a = index.get(t);
      if (!a) return;
      const idf = Math.log(1 + films.length / (a.length / 2));
      for (let j = 0; j < a.length; j += 2) {
        const s = a[j + 1] * factor * (1 + idf / 4);
        if (s > (best.get(a[j]) || 0)) best.set(a[j], s);
      }
    };
    add(k, 1);
    for (const n of near.get(k) || []) add(n, .6);
    if (!best.size) { unknown.push(word); continue; }
    for (const [i, s] of best) {
      let r = score.get(i);
      if (!r) score.set(i, r = { score: 0, hits: [] });
      r.score += s; r.hits.push(word);
    }
  }
  let top = 0;
  // Matching more of the words beats matching one word strongly.
  for (const r of score.values()) { r.score *= 1 + .25 * (r.hits.length - 1); top = Math.max(top, r.score); }
  for (const r of score.values()) r.score /= top;
  return { score, unknown };
}

const AUDIENCE = new Set(['for kids', 'for ages 10 and up']);

// Films that match something the person asked to avoid.
function unwanted({ films, index }, avoid) {
  const out = new Set();
  for (const word of avoid) {
    const k = key(word);
    if (k === 'long' || k === 'old') films.forEach((f, i) => { if (k === 'long' ? f.minutes > 125 : f.year && f.year < 1990) out.add(i); });
    for (const t of [k, ...(near.get(k) || [])]) {
      const a = index.get(t) || [];
      for (let j = 0; j < a.length; j += 2) if (a[j + 1] >= .8) out.add(a[j]);
    }
  }
  return out;
}

// lists: one array of words, or one understand() result, per person (or a single shared one). options.tastes: one taste per person watching.
// Returns { results: [{ film, score, hits }], unknown: [words that match nothing in the library] }
export function recommend(lib, lists, options = {}, limit = 12) {
  if (!Array.isArray(lists) || typeof lists[0] === 'string') lists = [lists];
  const out = unwanted(lib, lists.flatMap(l => l.avoid || [])), liked = new Set(lists.flatMap(l => l.like || []));
  // "For a 10 year old" says who is watching, not what the film is about. If anyone said more, a film has to match some of it.
  const subject = lists.some(l => (l.words || l).some(w => !AUDIENCE.has(w)) || l.like?.length);
  const limits = [options.maxMinutes, ...lists.map(l => l.maxMinutes)].filter(Boolean);
  options = { ...options, maxRating: strictest([options.maxRating, ...lists.map(l => l.maxRating)]), kids: options.kids || lists.some(l => l.kids), maxMinutes: limits.length ? Math.min(...limits) : 0 };
  const scored = lists.map(words => scoreWords(lib, words)), tastes = options.tastes || [];
  const results = [];
  for (const i of new Set(scored.flatMap(s => [...s.score.keys()]))) {
    const film = lib.films[i];
    if (out.has(i) || liked.has(film) || !allowed(film, options)) continue;
    const parts = scored.map(s => s.score.get(i)), each = parts.map(p => p?.score || 0);
    const hits = [...new Set(parts.flatMap(p => p?.hits || []))];
    if (subject && hits.every(h => AUDIENCE.has(h))) continue;
    // Average, plus a share for whoever is served worst, so nobody's words are ignored.
    let score = each.reduce((a, b) => a + b, 0) / each.length + .5 * Math.min(...each) + .2 * (options.deep ? detail(film) : film.fame || 0);
    // Many deep cuts tie; a different few come first each day.
    if (options.deep && options.day) score += .06 * chance(film.title + options.day);
    if (tastes.length) {
      const t = tastes.map(x => likes(x, film));
      score += .3 * t.reduce((a, b) => a + b, 0) / t.length + .2 * Math.min(0, ...t);
    }
    results.push({ film, score, hits });
  }
  results.sort((a, b) => b.score - a.score || a.film.title.localeCompare(b.film.title));
  return { results: results.slice(0, limit), unknown: [...new Set(scored.flatMap(s => s.unknown))] };
}

// Starter entries win over imported ones because they carry mood words.
export function mergeLibraries(starter, extra, also = {}) {
  const at = new Map(starter.map((f, i) => [also[filmId(f)] || filmId(f), i])), out = [...starter];
  for (const f of extra) {
    const i = at.get(filmId(f));
    if (i === undefined) { out.push(f); continue; }
    const s = out[i];
    out[i] = { ...s, people: f.people, tmdb: f.tmdb, fame: .9 + .1 * f.fame, tags: [...new Set([...s.tags, ...f.tags])] };
  }
  return out;
}

// Why a pick was wrong -> what to hold against it, on top of the film itself.
export const REASONS = {
  'Too scary': 'scary', 'Too violent': 'violent', 'Too sad': 'sad', 'Too slow': 'slow', 'Too silly': 'silly', 'Too old': '', 'Just not for us': '',
};
export function complaint(film, reason) {
  const base = features(film);
  let extra = REASONS[reason] ? [key(REASONS[reason]), ...near.get(key(REASONS[reason])) || []] : [];
  if (reason === 'Too old') extra = ['30s', '40s', '50s', '60s', '70s', '80s', '90s'].filter(d => +d.slice(0, 2) <= +(decade(film).slice(-3, -1) || 0) || film.year >= 2000);
  // A named reason says more than the film's other traits, so it counts three times.
  return [...(extra.length ? base.filter(k => extra.includes(k)) : base), ...extra, ...extra, ...extra];
}
