// Optional: runs Lineup Lab from your own computer, for when DraftKings refuses your browser.
//   node server/lineup-lab.mjs          this computer only
//   node server/lineup-lab.mjs --lan    also phones on the same Wi-Fi
// Serves app/lineup-lab and passes GET /dk/... to DraftKings' public API. No login, nothing stored.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../app/lineup-lab', import.meta.url));
const PORT = Number(process.env.PORT) || 8787;
const LAN = process.argv.includes('--lan');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
// Only the feeds the app uses.
const ALLOWED = /^\/(draftgroups\/v1\/(draftgroups\/\d+\/draftables)?|lineups\/v1\/gametypes\/\d+\/rules)$/;

createServer(async (req, res) => {
  const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-cache' }); res.end(body); };
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method !== 'GET') return send(405, 'text/plain', 'GET only');
    if (path.startsWith('/dk/')) {
      const target = path.slice(3);
      if (!ALLOWED.test(target)) return send(404, 'text/plain', 'Not found');
      const r = await fetch(`https://api.draftkings.com${target}`, { signal: AbortSignal.timeout(20000) });
      return send(r.status, r.headers.get('content-type') || 'application/json', Buffer.from(await r.arrayBuffer()));
    }
    const file = normalize(join(ROOT, path.endsWith('/') ? `${path}index.html` : path));
    if (!file.startsWith(ROOT + sep)) return send(404, 'text/plain', 'Not found');
    send(200, TYPES[extname(file)] || 'application/octet-stream', await readFile(file));
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') send(404, 'text/plain', 'Not found');
    else send(502, 'text/plain', e.message);
  }
}).listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Lineup Lab: http://localhost:${PORT}`);
  if (LAN) for (const a of Object.values(networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`On your phone: http://${a.address}:${PORT}`);
});
