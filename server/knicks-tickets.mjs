// Optional: runs Knicks Tickets from your own computer and records StubHub's lowest price per game, every 6 hours.
//   STUBHUB_CLIENT_ID=... STUBHUB_CLIENT_SECRET=... node server/knicks-tickets.mjs [--lan]
//   add --once to record prices one time and exit (for cron)
// Uses StubHub's official API only. Prices are saved in server/knicks-lows.json.

import { createServer } from 'node:http';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getToken, matchLows, mergeLows, searchKnicks } from '../app/knicks-tickets/lows.js';
import { loadSchedule } from '../app/knicks-tickets/schedule.js';

const ROOT = fileURLToPath(new URL('../app/knicks-tickets', import.meta.url));
const FILE = process.env.KNICKS_LOWS || fileURLToPath(new URL('knicks-lows.json', import.meta.url));
const PORT = Number(process.env.PORT) || 8788;
const LAN = process.argv.includes('--lan'), ONCE = process.argv.includes('--once');
const { STUBHUB_CLIENT_ID: ID, STUBHUB_CLIENT_SECRET: SECRET } = process.env;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// A missing file is a fresh start. A damaged one stops here, so its history is never overwritten.
const saved = async () => {
  let text;
  try { text = await readFile(FILE, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
  return JSON.parse(text);
};

async function collect() {
  const games = (await loadSchedule()).filter(g => g.date > Date.now());
  const found = matchLows(games, await searchKnicks(await getToken(ID, SECRET)));
  await writeFile(`${FILE}.tmp`, JSON.stringify(mergeLows(await saved(), found)));
  await rename(`${FILE}.tmp`, FILE);
  console.log(`${new Date().toLocaleString()}: prices for ${Object.keys(found).length} of ${games.length} games`);
}

if (ONCE) {
  if (!ID || !SECRET) throw new Error('Set STUBHUB_CLIENT_ID and STUBHUB_CLIENT_SECRET first.');
  await collect();
} else {
  createServer(async (req, res) => {
    const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache' }); res.end(body); };
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (req.method !== 'GET') return send(405, 'text/plain', 'GET only');
      if (path === '/api/lows') return send(200, 'application/json', JSON.stringify(await saved()));
      const file = normalize(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
      if (!file.startsWith(ROOT + sep)) return send(404, 'text/plain', 'Not found');
      send(200, TYPES[extname(file)] || 'application/octet-stream', await readFile(file));
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'EISDIR') send(404, 'text/plain', 'Not found');
      else send(500, 'text/plain', e.message);
    }
  }).listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`Knicks Tickets: http://localhost:${PORT}`);
    if (LAN) for (const a of Object.values(networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`On your phone: http://${a.address}:${PORT}`);
    if (!ID || !SECRET) return console.log('No StubHub API keys set, so prices are not recorded automatically.');
    const run = () => collect().catch(e => console.error(`Prices not recorded: ${e.message}`));
    run();
    setInterval(run, 6 * 36e5);
  });
}
