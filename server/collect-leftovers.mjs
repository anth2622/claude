// Keeps finished recordings between nights. "plan" lists the lines still missing one; "finish" keeps only what
// tonight's show and the reusable lines need, and tells the app which recordings exist.
// Usage: node server/collect-leftovers.mjs plan|finish
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const at = p => new URL(`../app/leftovers/${p}`, import.meta.url), read = p => JSON.parse(readFileSync(at(p)));
mkdirSync(at('audio/'), { recursive: true });
const lines = read('lines.json'), has = l => existsSync(at(`audio/${l.id}.mp3`));
if (process.argv[2] === 'plan') {
  const todo = lines.filter(l => !has(l)).sort((a, b) => b.text.length - a.text.length); // long ones first, so machines finish together
  writeFileSync(at('todo.json'), JSON.stringify(todo));
  const machines = Math.min(12, Math.ceil(todo.length / 12));
  console.error(`${lines.length} lines, ${todo.length} to record on ${machines} machines`);
  console.log(`shards=${JSON.stringify([...Array(machines).keys()].map(i => `${i}/${machines}`))}`);
} else {
  const need = new Set(lines.map(l => `${l.id}.mp3`));
  for (const f of readdirSync(at('audio/'))) if (!need.has(f)) rmSync(at(`audio/${f}`));
  const edition = read('edition.json');
  edition.clips = lines.filter(has).map(l => l.id);
  writeFileSync(at('edition.json'), JSON.stringify(edition));
  console.log(`${edition.day}: ${edition.clips.length} of ${lines.length} lines have a recording`);
}
