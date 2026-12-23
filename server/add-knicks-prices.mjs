// Adds one bridge-only price check to the file the published app reads, so it shows on every device.
//   node server/add-knicks-prices.mjs <ESPN game id> [time it was checked] < listings.txt
import { readFile, writeFile } from 'node:fs/promises';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { addSnapshot, bridgeOf, parsePasted } from '../app/knicks-tickets/core.js';

const FILE = fileURLToPath(new URL('../app/knicks-tickets/data/prices.json', import.meta.url));
const [gameId, when] = process.argv.slice(2), at = when ? Date.parse(when) : Date.now();
if (!/^\d+$/.test(gameId || '') || !Number.isFinite(at)) throw new Error('Usage: node server/add-knicks-prices.mjs <ESPN game id> [time] < listings.txt');
const { listings, skipped } = parsePasted(await text(process.stdin)), bridge = listings.filter(bridgeOf);
if (!bridge.length) throw new Error('No bridge listings found.');
const all = JSON.parse(await readFile(FILE, 'utf8'));
all[gameId] = addSnapshot(all[gameId] || [], { gameId, at, source: 'pasted', complete: 'bridge', listings: bridge });
await writeFile(FILE, `${JSON.stringify(all, null, 1)}\n`);
console.log(`Saved ${bridge.length} bridge listings. Skipped ${skipped} without a price and ${listings.length - bridge.length} off the bridge.`);
