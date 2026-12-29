import test from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY } from '../app/how-to-draw/library.js';
import { find, searchPhrase, searchYouTube, subject } from '../app/how-to-draw/search.js';

const top = p => find(p, LIBRARY).exact[0];

test('library entries are complete and unique', () => {
  assert.equal(new Set(LIBRARY.map(v => v.id)).size, LIBRARY.length);
  for (const v of LIBRARY) { assert.match(v.id, /^[\w-]{11}$/); assert.ok(v.title && v.by && v.group && v.words, v.id); }
  assert.ok(LIBRARY.filter(v => v.group === 'snoopy').length >= 25);
});

test('prompts find the right tutorial', () => {
  assert.equal(top('Snoopy').words, 'snoopy');
  assert.match(top('how do I draw Snoopy on his doghouse?').words, /doghouse/);
  assert.match(top("Snoopy's face").words, /face/);
  assert.match(top('teach me to draw a puppy please').words, /^dog/);
  assert.match(top('a T-Rex').words, /trex/);
  assert.match(top('butterflies').words, /^butterfly/);
  assert.match(top('Spider-Man').words, /^spiderman/);
  assert.match(top('eyes').words, /^eye/);
});

test('Snoopy outfits and places can be asked for in plain words', () => {
  for (const [ask, word] of [['Snoopy dressed as a cowboy', 'cowboy'], ['snoopy as a vampire', 'vampire'], ['Snoopy ice skating', 'skating'],
    ['Snoopy playing baseball', 'baseball'], ['Snoopy wearing sunglasses', 'sunglasses'], ['Snoopy sleeping', 'sleeping'],
    ['snoopy dancing', 'dancing'], ['Snoopy in a santa hat', 'santa'], ['Snoopy eating ice cream', 'cream'], ['Snoopy in autumn leaves', 'leaves']])
    assert.ok(top(ask)?.words.split(' ').includes(word), ask);
  assert.ok(LIBRARY.filter(v => v.group === 'snoopy').length >= 220);
});

test('Charlie Brown and Woodstock can be asked for by name, place and holiday', () => {
  assert.equal(top('Charlie Brown').words, 'charlie brown peanuts');
  assert.equal(top('Woodstock').words, 'woodstock peanuts bird');
  for (const [ask, ...words] of [['Woodstock riding a bike', 'woodstock', 'bike'], ['Charlie Brown Christmas', 'charlie', 'christmas'],
    ['Charlie Brown as a ghost', 'charlie', 'ghost'], ['Charlie Brown and Woodstock', 'charlie', 'woodstock'], ['Woodstock pixel art', 'woodstock', 'pixel'], ['painting Charlie Brown', 'charlie', 'paint']])
    for (const w of words) assert.ok(top(ask)?.words.split(' ').includes(w), `${ask}: ${top(ask)?.words}`);
});

test('partial matches are not passed off as exact', () => {
  const r = find('a dragon riding a skateboard', LIBRARY);
  assert.equal(r.exact.length, 0);
  assert.match(r.close[0].words, /dragon/);
  assert.deepEqual(find('zeppelin', LIBRARY), { exact: [], close: [] });
  assert.deepEqual(find('how to draw', LIBRARY), { exact: [], close: [] });
});

test('YouTube search is safe, embeddable and drops the filler words', async () => {
  let url;
  const items = [{ id: { videoId: 'abcdefghijk' }, snippet: { title: 'Tom &amp; Sam&#39;s', channelTitle: 'Art' } }, { id: {}, snippet: {} }];
  const got = await searchYouTube('please show me how to draw a giraffe', 'K', async u => { url = new URL(u); return { ok: true, json: async () => ({ items }) }; });
  assert.equal(url.searchParams.get('q'), 'how to draw giraffe');
  assert.equal(url.searchParams.get('safeSearch'), 'strict');
  assert.equal(url.searchParams.get('videoEmbeddable'), 'true');
  assert.deepEqual(got, [{ id: 'abcdefghijk', title: "Tom & Sam's", by: 'Art' }]);
  assert.equal(searchPhrase('é'), 'how to draw é');
  assert.equal(subject('horses').words[0], 'horse');
});

test('YouTube errors say what to do', async () => {
  const fail = (status, reason) => async () => ({ ok: false, status, json: async () => ({ error: { errors: [{ reason }] } }) });
  await assert.rejects(searchYouTube('cat', 'K', fail(403, 'quotaExceeded')), /reset/);
  await assert.rejects(searchYouTube('cat', 'K', fail(400, 'badRequest')), /key/);
  await assert.rejects(searchYouTube('cat', 'K', async () => { throw new TypeError(); }), /connection/);
});
