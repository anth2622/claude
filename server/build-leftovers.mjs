// Writes last night's edition and the list of lines to record. Usage: node server/build-leftovers.mjs [YYYY-MM-DD]
import { writeFileSync } from 'node:fs';
import { LEAGUES, NEW_YORK, dayKey, loadDay, rank } from '../app/leftovers/feed.js';
import { addPlays } from '../app/leftovers/plays.js';
import { classicLines } from '../app/leftovers/classics.js';
import { writeEdition, allLines, keptLines, clipId } from '../app/leftovers/script.js';

const day = process.argv[2] || dayKey(1); // run with TZ=America/New_York
const { games, failed, pending } = await loadDay(day, LEAGUES.map(l => l.id));
if (failed.length || pending) { console.error(`Not ready: failed ${failed.join(', ') || 'none'}, still playing ${pending}`); process.exit(1); }
await addPlays(games);
const people = [...new Set(games.flatMap(g => [g.away.star?.name, g.home.star?.name, g.play?.who]).filter(Boolean))]; // checked by ear one by one
const lines = new Map([...(games.length ? allLines(writeEdition(rank(games, Object.keys(NEW_YORK)), day)) : []), ...classicLines(), ...keptLines()].map(b => [clipId(b.who, b.text), { id: clipId(b.who, b.text), who: b.who, text: b.text, names: people.filter(n => b.text.includes(n)) }]));
const out = new URL('../app/leftovers/', import.meta.url);
writeFileSync(new URL('edition.json', out), JSON.stringify({ day, games, clips: [...lines.keys()] }));
writeFileSync(new URL('lines.json', out), JSON.stringify([...lines.values()]));
console.log(day, games.length, 'games,', lines.size, 'lines,', games.filter(g => g.play).length, 'big plays');
