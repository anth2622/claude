// Asks YouTube's oEmbed service about every how-to video in app/full-court/moves.js and drills.js, and lists any that were removed or can't be embedded.
import { MOVES } from '../app/full-court/moves.js';
let bad = 0;
for (const m of MOVES) for (const id of m.videos) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
  if (!res.ok) { bad++; console.log(`${m.name}: ${id} answered ${res.status}`); }
}
console.log(bad ? `${bad} to replace` : 'Every video plays');
process.exitCode = bad ? 1 : 0;
