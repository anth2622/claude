import test from 'node:test';
import assert from 'node:assert/strict';
import { ANIMALS, STARTER } from '../app/movie-night/starter.js';
import { bestOffers, makeTmdb } from '../app/movie-night/streaming.js';
import { allowed, buildIndex, complaint, features, filmId, mergeLibraries, parseStarter, parseWords, recommend, strictest, tagAnimals, tasteOf, understand } from '../app/movie-night/engine.js';

const films = parseStarter(STARTER), lib = buildIndex(films);
const top = (text, o, n = 5) => recommend(lib, parseWords(text), o, n).results.map(r => r.film.title);

test('starter library is well formed', () => {
  assert.equal(new Set(films.map(filmId)).size, films.length);
  for (const f of films) {
    assert.ok(f.year > 1900 && f.minutes > 60 && f.pitch && f.genres.length && f.tags.length > 3, f.title);
    assert.match(f.rating, /^(G|PG|PG-13|R|NR)$/, f.title);
  }
});
test('reads words, phrases by comma, no repeats', () => {
  assert.deepEqual(parseWords('a funny Funny heist in vegas with friends tonight please', 5), ['funny', 'heist', 'vegas', 'friends', 'tonight']);
  assert.deepEqual(parseWords('new york, heist'), ['new york', 'heist']);
});
test('five words find the film a person would expect', () => {
  assert.equal(top('scary space monster isolated crew')[0], 'Alien');
  assert.equal(top('christmas kid burglar slapstick snow')[0], 'Home Alone');
  assert.equal(top('cozy murder detective funny mansion')[0], 'Knives Out');
  assert.ok(top('rat cooking paris cozy animated').includes('Ratatouille'));
  assert.ok(top('spooky haunted house family ghosts').includes('Poltergeist'));
});
test('a title word alone does not beat the real subject', () => assert.ok(!top('space astronaut').includes('Office Space')));
test('filters hold', () => {
  const o = { maxRating: 'PG', maxMinutes: 100, from: 1990, to: 1999 };
  const r = recommend(lib, ['funny', 'adventure'], o, 50).results;
  assert.ok(r.length && r.every(x => /^P?G$/.test(x.film.rating) && x.film.minutes <= 100 && x.film.year >= 1990 && x.film.year <= 1999));
  assert.ok(!top('scary space monster isolated crew', { skip: new Set(['alien-1979']) }).includes('Alien'));
  assert.equal(allowed({ title: 'x', year: 2000, genres: [], tags: [] }, { maxRating: 'PG' }), false);
});
test('says which words it did not know', () => assert.deepEqual(recommend(lib, ['heist', 'zxqv']).unknown, ['zxqv']));
test('merging keeps mood words and adds new films', () => {
  const m = mergeLibraries(films, [{ title: 'Alien', year: 1979, genres: [], tags: ['android'], people: ['Ridley Scott'] }, { title: 'New One', year: 2024, genres: ['drama'], tags: [] }]);
  assert.equal(m.length, films.length + 1);
  const a = m.find(f => f.title === 'Alien');
  assert.ok(a.tags.includes('claustrophobic') && a.tags.includes('android'));
});

test('the youngest person sets the rating limit', () => {
  assert.equal(strictest(['', 'PG-13', 'PG', '']), 'PG');
  assert.equal(strictest(['', '']), '');
});
test('a group pick serves everyone, not just the loudest', () => {
  const r = recommend(lib, [['robot', 'space'], ['love', 'sweet']], { maxRating: 'PG' }, 3).results.map(x => x.film.title);
  assert.equal(r[0], 'WALL-E');
});
test('thumbs move the picks', () => {
  const rate = (title, thumb) => ({ thumb, features: features(films.find(f => f.title === title)) });
  const words = ['funny', 'friends'], rank = (t, title) => recommend(lib, words, { tastes: t }, 300).results.findIndex(r => r.film.title === title);
  const noGore = tasteOf([rate('The Shining', -1), rate('Hereditary', -1), rate('The Thing', -1), rate('Get Out', -1)]);
  assert.ok(rank([noGore], 'Shaun of the Dead') > rank([], 'Shaun of the Dead'));
  const horrorFan = tasteOf([rate('The Shining', 1), rate('Hereditary', 1), rate('The Thing', 1)]);
  assert.ok(rank([horrorFan], 'Shaun of the Dead') <= rank([], 'Shaun of the Dead'));
});

// Stand-in for TMDB, in the shape its v3 documentation gives.
const fake = calls => async url => {
  const u = new URL(url); calls.push(u);
  const body = {
    '/3/watch/providers/movie': { results: [{ provider_id: 8, provider_name: 'Netflix', display_priorities: { US: 1 } }, { provider_id: 337, provider_name: 'Disney Plus', display_priorities: { US: 0 } }] },
    '/3/search/movie': { results: [{ id: 5, title: 'Up There', release_date: '2009-01-01' }, { id: 14160, title: 'Up', release_date: '2009-05-28' }] },
    '/3/movie/14160': { id: 14160, poster_path: '/up.jpg', overview: 'Balloons.', 'watch/providers': { results: { US: { link: 'https://www.themoviedb.org/movie/14160/watch', flatrate: [{ provider_id: 337, provider_name: 'Disney Plus' }], rent: [{ provider_id: 2, provider_name: 'Apple TV' }] } } } },
  }[u.pathname];
  return { ok: !!body, status: body ? 200 : 404, json: async () => body };
};
test('streaming: lists services, finds the exact film, reads offers', async () => {
  const calls = [], t = makeTmdb({ key: 'a'.repeat(32), region: 'US', fetch: fake(calls) });
  assert.deepEqual((await t.services()).map(s => s.name), ['Disney Plus', 'Netflix']);
  const d = await t.details({ title: 'Up', year: 2009 });
  assert.deepEqual([d.id, d.stream.map(s => s.name), d.rent.map(s => s.name)], [14160, ['Disney Plus'], ['Apple TV']]);
  assert.equal(calls[0].searchParams.get('api_key').length, 32);
  assert.equal(await t.details({ title: 'Gone', year: 1901, tmdb: 99 }), null);
});
test('streaming: filter counts rentals only when asked', () => {
  const d = { stream: [{ id: 337, name: 'Disney Plus' }], rent: [{ id: 2, name: 'Apple TV' }] };
  assert.equal(bestOffers(d, [337]).length, 1);
  assert.equal(bestOffers(d, [2]).length, 0);
  assert.equal(bestOffers(d, [2], true).length, 1);
  assert.equal(bestOffers(null, [2]).length, 0);
});

const hears = (...lines) => { const q = understand(lib, lines); return [q.words, q.avoid, q.like.map(f => f.title), q.maxMinutes]; };
test('reads wishes out of sentences', () => {
  assert.deepEqual(hears('I want something funny about a heist in New York'), [['funny', 'heist', 'new york'], [], [], 0]);
  assert.deepEqual(hears('a sad movie set in the 1980s based on a true story'), [['sad', '80s', 'true story'], [], [], 0]);
  assert.deepEqual(hears('a feel good movie about love')[0], ['feel good', 'love']);
  assert.deepEqual(hears('we love westerns')[0], ['westerns']);
  assert.deepEqual(hears('cozy'), [['cozy'], [], [], 0]);
});
test('reads what to avoid', () => {
  assert.deepEqual(hears("spooky but not too scary, and don't make it violent").slice(0, 2), [['spooky'], ['scary', 'violent']]);
  assert.deepEqual(hears('nothing sad or slow, but with a dog').slice(0, 2), [['dog'], ['sad', 'slow']]);
  const got = recommend(lib, [understand(lib, ['a funny movie with friends', 'not scary'])], {}, 300).results;
  assert.ok(got.length > 5 && got.every(r => !r.film.genres.includes('horror')));
});
test('reads movies you liked, length and company', () => {
  assert.deepEqual(hears('something like Jurassic Park but funny'), [['funny'], [], ['Jurassic Park'], 0]);
  assert.deepEqual(hears('like the matrix, under two hours')[3], 120);
  assert.deepEqual(hears('under an hour and a half')[3], 90);
  assert.deepEqual(hears('a western to watch with my wife')[0], ['western']);
  const r = recommend(lib, [understand(lib, ['like Knives Out'])], {}, 3).results.map(x => x.film.title);
  assert.ok(!r.includes('Knives Out') && r.includes('Glass Onion'), r.join());
});

test('ages set a hard limit, and kids get films made for them', () => {
  const age = t => { const q = understand(lib, [t]); return [q.maxRating, q.kids]; };
  for (const t of ['a movie for an 8 and 10 year old', 'for my 8 year old and 10 year old', 'ages 8-10', 'my 8yo', 'eight and ten year olds', 'for the kids', 'family movie', 'kids', 'kid friendly'])
    assert.deepEqual(age(t), ['PG', true], t);
  assert.deepEqual(age('something for a 5 and 12 year old'), ['G', true]);
  for (const t of ['for my 10 year old', 'a movie for a 10 and 13 year old', 'ages 10-12']) assert.deepEqual(age(t), ['PG-13', true], t);
  const ten = recommend(lib, [understand(lib, ['a movie for my 10 year old'])], {}, 300).results.map(r => r.film);
  assert.ok(ten.some(f => f.rating === 'PG-13') && ten.every(f => /^(G|PG|PG-13)$/.test(f.rating)));
  for (const t of ['A Quiet Place', 'Jojo Rabbit', 'Jaws']) assert.ok(!ten.some(f => f.title === t), t);
  assert.notEqual(ten[0].title, 'The Dark Knight');
  assert.deepEqual(age('for my 14 year old'), ['PG-13', false]);
  for (const t of ['scary, the kids are asleep', 'a movie without the kids', 'a thriller after the kids go to bed', 'a 20 year old mystery', 'a family secret'])
    assert.deepEqual(age(t), ['', false], t);
  const got = recommend(lib, [understand(lib, ['a movie for an 8 and 10 year old'])], {}, 300).results.map(r => r.film);
  assert.ok(got.length > 20 && got.every(f => /^P?G$/.test(f.rating)));
  for (const t of ['A Quiet Place', 'Jojo Rabbit', 'Jaws', 'Poltergeist', 'Hereditary']) assert.ok(!got.some(f => f.title === t), t);
});
test('short films are not a movie night', () => {
  assert.equal(allowed({ title: 'x', year: 2000, minutes: 26, genres: [], tags: [] }), false);
  assert.equal(allowed({ title: 'x', year: 2000, minutes: 0, genres: ['short'], tags: [] }), false);
  assert.equal(allowed({ title: 'x', year: 2000, minutes: 80, genres: ['short'], tags: [] }), true);
});
test('saying why a pick was bad steers later ones', () => {
  const words = ['funny', 'friends'], at = t => recommend(lib, words, { tastes: t }, 300).results.findIndex(r => r.film.title === 'Shaun of the Dead');
  const taste = tasteOf([{ thumb: -1, features: complaint(films.find(f => f.title === 'Beetlejuice'), 'Too scary') }]);
  assert.ok(taste.get('horror') <= -.5 && !(taste.get('comedy') < 0));
  assert.ok(at([taste]) > at([]));
});

test('deep cuts leave out the well-known films', () => {
  const f = (title, fame, tags, extra) => ({ title, year: 2000, minutes: 90, genres: ['heist'], tags, people: [], fame, ...extra });
  const l = buildIndex([f('Famous', .9, ['paris']), f('Picked', .3, ['paris'], { picked: true }), f('Bare', .5, []), f('Cult', .4, ['paris', 'rain', 'jewel', 'betrayal', 'night'])]);
  const names = deep => recommend(l, ['heist'], { deep }).results.map(r => r.film.title);
  assert.deepEqual(names(true), ['Cult', 'Bare']);
  assert.equal(names(false)[0], 'Famous');
});
test('deep cuts vary by day but not within one', () => {
  const l = buildIndex(Array.from({ length: 30 }, (_, i) => ({ title: `Film ${i}`, year: 2000, minutes: 90, genres: ['heist'], tags: [], people: [], fame: .3 })));
  const first = day => recommend(l, ['heist'], { deep: true, day }).results.map(r => r.film.title).join();
  assert.equal(first('Mon'), first('Mon'));
  assert.notEqual(first('Mon'), first('Tue'));
});
test('a leading "a" does not make a name', () => {
  const l = buildIndex([...films, { title: 'x', year: 2000, genres: [], tags: [], people: ['Asad Khan', 'Asad'] }]);
  assert.deepEqual(understand(l, ['a sad story about sports']).words, ['sad', 'sports']);
});
test('a film never qualifies on age alone when a subject was named', () => {
  for (const t of ['animal movie for my 10 year old', 'animal movie for my 8 year old']) {
    const r = recommend(lib, [understand(lib, [t])], {}, 300).results;
    assert.ok(r.length && r.every(x => x.hits.includes('animal')), t);
  }
  const split = recommend(lib, [understand(lib, ['animal movie']), understand(lib, ['for a 10 year old'])], {}, 300).results;
  assert.ok(split.length && split.every(x => x.hits.includes('animal')));
  assert.ok(recommend(lib, [understand(lib, ['for my 10 year old'])], {}, 5).results.length);
});
test('animal films are tagged with their animal', () => {
  const [f] = tagAnimals([{ title: 'Finding Nemo', year: 2003, tags: [] }], ANIMALS);
  assert.deepEqual(f.tags, ['fish', 'animal']);
});
