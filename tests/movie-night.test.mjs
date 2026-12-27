import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER } from '../app/movie-night/starter.js';
import { allowed, buildIndex, filmId, mergeLibraries, parseStarter, parseWords, recommend } from '../app/movie-night/engine.js';

const films = parseStarter(STARTER), lib = buildIndex(films);
const top = (text, o, n = 5) => recommend(lib, parseWords(text), o, n).results.map(r => r.film.title);

test('starter library is well formed', () => {
  assert.equal(new Set(films.map(filmId)).size, films.length);
  for (const f of films) {
    assert.ok(f.year > 1900 && f.minutes > 60 && f.pitch && f.genres.length && f.tags.length > 3, f.title);
    assert.match(f.rating, /^(G|PG|PG-13|R|NR)$/, f.title);
  }
});
test('reads five words, phrases by comma, no repeats', () => {
  assert.deepEqual(parseWords('a funny Funny heist in vegas with friends tonight please'), ['funny', 'heist', 'vegas', 'friends', 'tonight']);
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
  const o = { family: true, maxMinutes: 100, from: 1990, to: 1999 };
  const r = recommend(lib, ['funny', 'adventure'], o, 50).results;
  assert.ok(r.length && r.every(x => /^P?G$/.test(x.film.rating) && x.film.minutes <= 100 && x.film.year >= 1990 && x.film.year <= 1999));
  assert.ok(!top('scary space monster isolated crew', { skip: new Set(['alien-1979']) }).includes('Alien'));
  assert.equal(allowed({ title: 'x', year: 2000 }, { family: true }), false);
});
test('says which words it did not know', () => assert.deepEqual(recommend(lib, ['heist', 'zxqv']).unknown, ['zxqv']));
test('merging keeps mood words and adds new films', () => {
  const m = mergeLibraries(films, [{ title: 'Alien', year: 1979, genres: [], tags: ['android'], people: ['Ridley Scott'] }, { title: 'New One', year: 2024, genres: ['drama'], tags: [] }]);
  assert.equal(m.length, films.length + 1);
  const a = m.find(f => f.title === 'Alien');
  assert.ok(a.tags.includes('claustrophobic') && a.tags.includes('android'));
});
