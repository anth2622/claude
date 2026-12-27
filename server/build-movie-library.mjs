// Builds app/movie-night/data/*.tsv from Wikidata (public domain, CC0).
// Run: node server/build-movie-library.mjs [cache folder]. Resumable: finished batches stay in the cache.
import fs from 'node:fs';
import path from 'node:path';

const cache = process.argv[2] || path.join(import.meta.dirname, '../.movie-cache');
const out = path.join(import.meta.dirname, '../app/movie-night/data');
fs.mkdirSync(cache, { recursive: true });
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const id = u => u.slice(u.lastIndexOf('/') + 1);

// Rows of a query as arrays, from Wikidata's TSV output.
async function query(name, sparql) {
  const file = path.join(cache, name + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let attempt = 0; ; attempt++) {
    let wait = 3000 * 2 ** attempt;
    try {
      const res = await fetch('https://query.wikidata.org/sparql', {
        method: 'POST', body: new URLSearchParams({ query: sparql }), signal: AbortSignal.timeout(75000),
        headers: { Accept: 'text/tab-separated-values', 'User-Agent': 'movie-library-builder/1.0' },
      });
      const text = await res.text();
      // A query that fails half way still says 200: it ends in a Java stack trace, or mid-line.
      if (res.ok && text.endsWith('\n') && !/TimeoutException|QueryTimeout/.test(text.slice(-3000))) {
        const rows = text.slice(0, -1).split('\n').slice(1).map(l => l.split('\t').map(c =>
          c.startsWith('<') ? id(c.slice(0, -1)) : c.startsWith('"') ? c.slice(1, c.lastIndexOf('"')).replace(/\\(.)/g, (_, x) => 'tnr'.includes(x) ? ' ' : x) + (/@mul$/.test(c) ? '\u0001' : '') : c));
        fs.writeFileSync(file + '.tmp', JSON.stringify(rows));
        fs.renameSync(file + '.tmp', file);
        return rows;
      }
      if (res.status === 429) wait = Math.max(wait, 1000 * (+res.headers.get('retry-after') || 10));
      if (attempt > 6) throw Object.assign(new Error(`${name}: HTTP ${res.status}`), { fatal: true });
    } catch (e) { if (e.fatal || attempt > 6) throw e; }
    await sleep(wait);
  }
}
async function pool(jobs, size = 4) {
  const results = []; let next = 0, done = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < jobs.length) { const i = next++; results[i] = await jobs[i](); if (++done % 50 === 0) console.log(`  ${done}/${jobs.length}`); }
  }));
  return results;
}
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const values = ids => ids.map(x => 'wd:' + x).join(' ');

const classes = await query('classes', 'SELECT DISTINCT ?c WHERE { ?c wdt:P279* wd:Q11424 }');
const kinds = classes.map(r => r[0]);
// "Film" itself is one huge class; the rest go in groups.
const lists = await pool([['Q11424'], ...chunks(kinds.filter(k => k !== 'Q11424'), 100)].map((g, i) => () =>
  query(`ids-${i}`, `SELECT DISTINCT ?f WHERE { VALUES ?c { ${values(g)} } ?f wdt:P31 ?c }`)));
const ids = [...new Set(lists.flat().map(r => r[0]))].filter(x => /^Q\d+$/.test(x)).sort((a, b) => a.slice(1) - b.slice(1));
console.log(`${ids.length} films`);

const films = new Map(ids.map(x => [x, { links: 0, year: 0, minutes: 0, genres: new Set(), tags: new Set(), people: [], rating: '' }]));
const base = chunks(ids, 1500);
console.log('titles, years, lengths');
const facts = await pool(base.flatMap((b, i) => [
  () => query(`title-${i}`, `SELECT ?f ?t ?s WHERE { VALUES ?f { ${values(b)} } ?f rdfs:label ?t; wikibase:sitelinks ?s. FILTER(LANG(?t) IN ("en","mul")) }`),
  () => query(`date-${i}`, `SELECT ?f (MIN(YEAR(?d)) AS ?y) (MAX(?m) AS ?min) WHERE { VALUES ?f { ${values(b)} } OPTIONAL { ?f wdt:P577 ?d } OPTIONAL { ?f wdt:P2047 ?m } } GROUP BY ?f`),
]));
const num = s => +(String(s ?? '').match(/-?\d+(\.\d+)?/) || [0])[0];
facts.forEach((rows, i) => {
  for (const [f, a, b] of rows) {
    const x = films.get(f); if (!x) continue;
    if (i % 2) { x.year = num(a); x.minutes = Math.round(num(b)); continue; }
    x.links = num(b);
    const mul = a.endsWith('\u0001'), t = mul ? a.slice(0, -1) : a;
    if (!mul || !x.title) x.title = t; // the English label wins over the all-languages one
  }
});

console.log('genres, subjects, places, ratings');
const props = await pool(base.map((b, i) => () =>
  query(`prop-${i}`, `SELECT ?f ?p ?v WHERE { VALUES ?f { ${values(b)} } VALUES ?p { wdt:P136 wdt:P921 wdt:P840 wdt:P1657 } ?f ?p ?v }`)));
// Wikidata often says "animated film" as the type of film and not as its genre.
for (const [genre, kind] of [['animation', 'Q202866'], ['documentary', 'Q93204'], ['short', 'Q24862']]) {
  const rows = await query(`kind-${genre}`, `SELECT DISTINCT ?f WHERE { ?c wdt:P279* wd:${kind}. ?f wdt:P31 ?c }`);
  console.log(`  ${rows.length} ${genre}`);
  for (const [f] of rows) films.get(f)?.genres.add(genre);
}
console.log('TMDB numbers');
for (const [f, v] of (await pool(base.map((b, i) => () =>
  query(`tmdb-${i}`, `SELECT ?f ?v WHERE { VALUES ?f { ${values(b)} } ?f wdt:P4947 ?v }`)))).flat()) films.get(f).tmdb = num(v);
console.log('people');
const known = ids.filter(x => films.get(x).links >= 5);
const cast = await pool(chunks(known, 800).map((b, i) => () =>
  query(`cast-${i}`, `SELECT ?f ?p ?v WHERE { VALUES ?f { ${values(b)} } VALUES ?p { wdt:P57 wdt:P161 } ?f ?p ?v }`)));

const people = new Map(); // film -> { directors, actors }
const roles = new Map();
for (const [f, p, v] of cast.flat()) {
  if (!people.has(f)) people.set(f, { d: [], a: [] });
  people.get(f)[p === 'P57' ? 'd' : 'a'].push(v);
  roles.set(v, (roles.get(v) || 0) + films.get(f).links);
}
const kept = new Map([...people].map(([f, { d, a }]) => [f, [...d.slice(0, 2), ...a.sort((x, y) => roles.get(y) - roles.get(x)).slice(0, 5)]]));
const things = [...new Set([...props.flat().map(r => r[2]), ...[...kept.values()].flat()])].filter(x => /^Q\d+$/.test(x));
console.log(`names for ${things.length} genres, subjects and people`);
const labels = new Map();
for (const [v, l] of (await pool(chunks(things, 1500).map((b, i) => () =>
  query(`label-${i}`, `SELECT ?v ?l WHERE { VALUES ?v { ${values(b)} } ?v rdfs:label ?l FILTER(LANG(?l) IN ("en","mul")) }`)))).flat()) {
  const mul = l.endsWith('\u0001');
  if (!mul || !labels.has(v)) labels.set(v, mul ? l.slice(0, -1) : l);
}

const clean = s => s.replace(/[\t\n|]+/g, ' ').trim();
const RATING = /^(G|PG|PG-13|R|NC-17)$/;
const adult = new Set();
for (const [f, p, v] of props.flat()) {
  const l = labels.get(v), x = films.get(f); if (!l || !x) continue;
  if (p === 'P1657') { if (RATING.test(l)) x.rating = l; continue; }
  if (p === 'P136') {
    if (/porn|hentai|erotic|sexploitation/i.test(l)) adult.add(f);
    const g = l.toLowerCase().replace(/science fiction/g, 'sci-fi').replace(/-related| (film|movie|cinema|fiction)$/g, '').replace(/^(film|fiction)$/, '');
    if (g) x.genres.add(clean(g));
  } else x.tags.add(clean(l.toLowerCase()));
}
for (const [f, ps] of kept) films.get(f).people = ps.map(p => labels.get(p)).filter(Boolean).map(clean);

const good = [...films].filter(([f, x]) => x.title && !/^Q\d+$/.test(x.title) && !adult.has(f)).map(([, x]) => x).sort((a, b) => b.links - a.links);
const most = Math.log(1 + good[0].links);
const line = x => [clean(x.title), x.year || '', x.minutes || '', x.rating, [...x.genres].slice(0, 6).join('|'), [...x.tags].slice(0, 8).join('|'), x.people.join('|'), (Math.log(1 + x.links) / most).toFixed(2), x.tmdb || ''].join('\t');
const main = good.filter(x => x.links >= 5), rest = good.filter(x => x.links < 5);
fs.writeFileSync(path.join(out, 'films.tsv'), main.map(line).join('\n') + '\n');
fs.writeFileSync(path.join(out, 'films-more.tsv'), rest.map(line).join('\n') + '\n');
console.log(`kept ${good.length}: ${main.length} well known, ${rest.length} more. Skipped ${adult.size} adult films and ${ids.length - good.length - adult.size} without an English or shared title.`);
