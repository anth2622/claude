// Matching: turns up to five words into a ranked list of films. No network, no page code.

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
family kids kid children child wholesome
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
export function parseWords(text, max = 5) {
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

export const filmId = f => `${norm(f.title)}-${f.year}`;

export function buildIndex(films) {
  const index = new Map();
  films.forEach((f, i) => {
    const mine = new Map();
    const put = (w, weight) => { const k = key(w); if (k && !STOP.has(k) && weight > (mine.get(k) || 0)) mine.set(k, weight); };
    for (const t of [...f.genres, ...f.tags]) { put(t, 1); if (/\s/.test(t)) t.split(/\s+/).forEach(w => w.length > 2 && put(w, .8)); }
    (f.people || []).forEach(p => { put(p, 1); put(p.split(' ').at(-1), .9); });
    // A title word is a weak hint: Office Space is not about space.
    f.title.split(/[\s:,-]+/).forEach(w => w.length > 2 && put(w, .35));
    if (f.year) put(`${String(Math.floor(f.year / 10) * 10).slice(f.year < 2000 ? 2 : 0)}s`, .8);
    for (const [k, w] of mine) { let a = index.get(k); if (!a) index.set(k, a = []); a.push(i, w); }
  });
  return { films, index };
}

// Typed one word at a time, "new york" arrives as two words; put it back together when the library knows it.
export function joinPairs({ index }, words) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const both = i + 1 < words.length && norm(words[i] + words[i + 1]);
    if (both && (index.has(key(both)) || near.has(key(both)))) out.push(`${words[i]} ${words[++i]}`);
    else out.push(words[i]);
  }
  return out;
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
export function allowed(f, o = {}) {
  if (o.maxRating && !(LEVEL[f.rating] <= LEVEL[o.maxRating])) return false;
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
export const features = f => [...new Set([...f.genres, ...f.tags, ...(f.people || [])].map(key))];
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

function scoreWords({ films, index }, words) {
  const score = new Map(), unknown = [];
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

// lists: one array of words per person (or a single shared one). options.tastes: one taste per person watching.
// Returns { results: [{ film, score, hits }], unknown: [words that match nothing in the library] }
export function recommend(lib, lists, options = {}, limit = 12) {
  if (!Array.isArray(lists[0])) lists = [lists];
  const scored = lists.map(words => scoreWords(lib, words)), tastes = options.tastes || [];
  const results = [];
  for (const i of new Set(scored.flatMap(s => [...s.score.keys()]))) {
    const film = lib.films[i];
    if (!allowed(film, options)) continue;
    const parts = scored.map(s => s.score.get(i)), each = parts.map(p => p?.score || 0);
    // Average, plus a share for whoever is served worst, so nobody's words are ignored.
    let score = each.reduce((a, b) => a + b, 0) / each.length + .5 * Math.min(...each) + .2 * (film.fame || 0);
    if (tastes.length) {
      const t = tastes.map(x => likes(x, film));
      score += .3 * t.reduce((a, b) => a + b, 0) / t.length + .2 * Math.min(0, ...t);
    }
    results.push({ film, score, hits: [...new Set(parts.flatMap(p => p?.hits || []))] });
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
    out[i] = { ...s, people: f.people, tmdb: f.tmdb, tags: [...new Set([...s.tags, ...f.tags])] };
  }
  return out;
}
