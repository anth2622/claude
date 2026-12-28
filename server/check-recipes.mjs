// Checks recipe library files. Usage: node server/check-recipes.mjs [app/chef-shelf/library/file.js ...]
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHEFS, parseRecipes, RECIPES } from '../app/chef-shelf/recipes.js';
import { REGIONS } from '../app/chef-shelf/cuisines.js';
import { ART_FOR, KINDS, drawDish } from '../app/chef-shelf/art.js';
import { fold, prepare } from '../app/chef-shelf/kitchen.js';

const COURSES = ['Breakfast', 'Starter', 'Soup', 'Main', 'Side', 'Dessert'], CUISINES = Object.values(REGIONS).flat();
const SAFE = { Chicken: /16[5-9]°F|17\d°F|18\d°F|19\d°F|20\d°F|cooked through|no longer pink|falls? (off|apart)|falling|shred|tender|cooked chicken/ };

export function problems(list, chefs) {
  const out = [], ids = new Set(), titles = new Set();
  for (const r of list) {
    const bad = m => out.push(`${r.id}: ${m}`);
    if (!/^[a-z0-9-]+$/.test(r.id) || ['recipes', 'shopping', 'add', 'make', 'plan', 'deleted'].includes(r.id)) bad('bad id');
    if (ids.has(r.id)) bad('id already used'); ids.add(r.id);
    if (titles.has(fold(r.title))) bad('title already used'); titles.add(fold(r.title));
    if (r.chef !== 'Traditional' && !chefs[r.chef]) bad(`unknown chef ${r.chef}`);
    if (!CUISINES.includes(r.cuisine)) bad(`unknown cuisine ${r.cuisine}`);
    if (!COURSES.includes(r.course)) bad(`unknown course ${r.course}`);
    if (!ART_FOR[r.main]) bad(`unknown main ingredient ${r.main}`);
    for (const k of ['prep', 'cook', 'wait']) if (!Number.isInteger(r[k]) || r[k] < 0) bad(`${k} must be whole minutes`);
    if (![1, 2, 3].includes(r.level)) bad('level must be 1 to 3');
    if (!(r.serves >= 1 && r.serves <= 24)) bad('serves');
    if (!/^[a-z]+( #[0-9a-f]{6}){3}$/.test(r.art || '') || !KINDS.includes(r.art.split(' ')[0])) bad(`picture "${r.art}"`);
    else if (/NaN|undefined/.test(drawDish(r.id, r.art))) bad('picture does not draw');
    if (!r.about || r.about.length > 110) bad('needs a description under 110 characters');
    if (r.ingredients.length < 3) bad('too few ingredients');
    if (r.steps.length < 3) bad('too few steps');
    for (const i of prepare(r).items) {
      if (!i.name || /[(),]/.test(i.name)) bad(`ingredient "${i.name}": put notes after a semicolon`);
      if (i.n == null && !/salt|pepper|to taste/.test(fold(i.name)) && !i.optional) bad(`ingredient "${i.name}" needs an amount`);
    }
    if (SAFE[r.main] && !SAFE[r.main].test(r.steps.join(' '))) bad('say how to tell the chicken is done, such as 165°F');
    if (/[—–]/.test(JSON.stringify(r))) bad('no dashes as punctuation');
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL('../app/chef-shelf/library/', import.meta.url));
  const files = process.argv.slice(2).length ? process.argv.slice(2).map(f => resolve(f)) : readdirSync(dir).filter(f => f.endsWith('.js')).map(f => dir + f);
  const seen = new Set(RECIPES.map(r => r.id)), chefs = { ...CHEFS }, all = [...RECIPES];
  for (const f of files) { const m = await import(pathToFileURL(f)); Object.assign(chefs, m.chefs); for (const r of parseRecipes(m.default)) if (!seen.has(r.id) || !RECIPES.some(x => x.id === r.id && x.title === r.title)) all.push(r); }
  const out = problems(all, chefs), added = all.slice(RECIPES.length), tally = key => Object.entries(added.reduce((t, r) => ({ ...t, [r[key]]: (t[r[key]] || 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ');
  console.log(out.join('\n') || 'No problems'); console.log(`${added.length} new recipes\n${tally('cuisine')}\n${tally('chef')}\n${tally('course')}\n${tally('main')}`);
  process.exitCode = out.length ? 1 : 0;
}
