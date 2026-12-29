// Turns a typed prompt ("teach me how to draw a puppy please") into matching tutorials.
const FILLER = new Set(('a an the of and or to in on at for from with my me i we you it its is are be can could would will want wanna like '
  + 'love need please how do does draw drawing drawn sketch sketching doodle make create teach show learn tutorial video videos lesson step '
  + 'by steps easy simple cute cool really very some something kid kids beginner beginners his her their your that this up picture pictures '
  + 'as wearing dressed holding playing doing eating having going').split(' '));
const SAME = {
  doggy: 'dog', doggie: 'dog', pup: 'puppy', kitty: 'kitten', kitties: 'kitten', bunnies: 'bunny', puppies: 'puppy', ponies: 'pony',
  butterflies: 'butterfly', fairies: 'fairy', people: 'person', wolves: 'wolf', dino: 'dinosaur', rex: 'trex', xmas: 'christmas',
  automobile: 'car', lorry: 'truck', mountains: 'mountain', dunking: 'dunk', shoot: 'player', pokémon: 'pokemon', charley: 'charlie',
  snoopys: 'snoopy', peanut: 'peanuts', knight: 'castle', footballer: 'soccer', shades: 'shading',
  danced: 'dance', dances: 'dance', dancing: 'dance', sleeping: 'sleep', sleepy: 'sleep', asleep: 'sleep', hugging: 'hug', leaves: 'leaf',
  skating: 'skate', santas: 'santa', valentines: 'valentine', aviator: 'pilot',
};

export function wordsOf(text) {
  return text.toLowerCase().replace(/['’]s\b/g, '').replace(/t[\s-]+rex/g, 'trex').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
}

const root = w => SAME[w] || (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? SAME[w.slice(0, -1)] || w.slice(0, -1) : w);

// What the person wants drawn, without "how do I draw a...".
export function subject(prompt) {
  const all = wordsOf(prompt);
  const kept = all.filter(w => !FILLER.has(w));
  return { words: [...new Set(kept.map(root))], text: kept.join(' ') || all.join(' ') };
}

// exact: tutorials that cover every word asked for. close: ones that cover only some, so the app can say so.
export function find(prompt, library) {
  const { words } = subject(prompt);
  if (!words.length) return { exact: [], close: [] };
  const scored = library.map((v, i) => {
    const tags = wordsOf(v.words).map(root), title = wordsOf(v.title).map(root);
    let score = 0, hits = 0;
    for (const w of words) {
      const at = tags.indexOf(w);
      if (at >= 0) { hits++; score += 10 - Math.min(at, 5); }
      else if (title.includes(w)) { hits++; score += 4; }
    }
    // Between equals, prefer the tutorial about just this ("snoopy" before "snoopy halloween").
    return { v, i, hits, score: score - tags.length * 0.5 };
  }).filter(s => s.hits).sort((a, b) => b.hits - a.hits || b.score - a.score || a.i - b.i);
  return {
    exact: scored.filter(s => s.hits === words.length).map(s => s.v),
    close: scored.filter(s => s.hits < words.length).slice(0, 12).map(s => s.v),
  };
}

export const searchPhrase = prompt => 'how to draw ' + subject(prompt).text;
export const youtubeLink = prompt => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(searchPhrase(prompt));

const plain = s => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);

// Live search through YouTube's official API, with the person's own free key.
export async function searchYouTube(prompt, key, get = fetch) {
  const q = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict', maxResults: '12', q: searchPhrase(prompt), key });
  let res;
  try { res = await get('https://www.googleapis.com/youtube/v3/search?' + q); }
  catch { throw new Error("Couldn't reach YouTube. Check your connection and try again."); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = body.error?.errors?.[0]?.reason || '';
    if (/quota|rateLimit/i.test(reason)) throw new Error("You've used today's free YouTube searches. They reset at midnight Pacific time.");
    if (res.status === 400 || res.status === 403) throw new Error('YouTube refused the key. Check it in Settings, and that YouTube Data API v3 is turned on for it.');
    throw new Error("YouTube search isn't working right now. Try again in a minute.");
  }
  return (body.items || []).filter(i => i.id?.videoId)
    .map(i => ({ id: i.id.videoId, title: plain(i.snippet.title), by: plain(i.snippet.channelTitle) }));
}
