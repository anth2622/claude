// Adds one price check to the file the published app reads, so it shows on every device.
//   node server/add-knicks-prices.mjs <ESPN game id> [time it was checked] [levels] < listings.txt
// Levels are the ones the list covers in full, such as 100,bridge,400. Default: bridge. Others in the list are left out.
import { readFile, writeFile } from 'node:fs/promises';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { addSnapshot, LEVELS, levelOf, parsePasted, shorten } from '../app/knicks-tickets/core.js';

const FILE = fileURLToPath(new URL('../app/knicks-tickets/data/prices.json', import.meta.url));
const [gameId, when, levelList = 'bridge'] = process.argv.slice(2), at = when ? Date.parse(when) : Date.now();
const levels = levelList.split(',');
if (!levels.every(k => k in LEVELS)) throw new Error(`Levels are ${Object.keys(LEVELS).join(', ')}.`);
if (!/^\d+$/.test(gameId || '') || !Number.isFinite(at)) throw new Error('Usage: node server/add-knicks-prices.mjs <ESPN game id> [time] < listings.txt');
const { listings, skipped } = parsePasted(await text(process.stdin)), kept = listings.filter(l => levels.includes(levelOf(l)));
const missing = levels.filter(k => !kept.some(l => levelOf(l) === k));
if (missing.length) throw new Error(`No listings found for: ${missing.join(', ')}.`);
const all = JSON.parse(await readFile(FILE, 'utf8'));
all[gameId] = addSnapshot(all[gameId] || [], { gameId, at, source: 'pasted', complete: levelList === 'bridge' ? 'bridge' : levels, listings: kept });
for (const id in all) all[id] = shorten(all[id]);
// One check per line: small, and each day's change is easy to see in git.
const games = Object.entries(all).map(([id, h]) => `${JSON.stringify(id)}: [\n${h.map(s => JSON.stringify(s)).join(',\n')}\n]`);
await writeFile(FILE, `{\n${games.join(',\n')}\n}\n`);
console.log(`Saved ${kept.length}: ${levels.map(k => `${LEVELS[k]} ${kept.filter(l => levelOf(l) === k).length}`).join(', ')}. Skipped ${skipped} without a price and ${listings.length - kept.length} on other levels.`);
