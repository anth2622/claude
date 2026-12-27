import test from 'node:test';
import assert from 'node:assert/strict';
import { STYLES, ideas, understand } from '../app/chef-shelf/improvise.js';
import { fold, prepare } from '../app/chef-shelf/kitchen.js';
import { drawDish } from '../app/chef-shelf/art.js';

const POOL = 'chicken thighs,ground beef,steak,pork chops,sausages,bacon,salmon,canned tuna,shrimp,tofu,chickpeas,eggs,potatoes,carrots,broccoli,zucchini,mushrooms,spinach,lettuce,avocado,onions,garlic,ginger,jalapeño,pasta,rice noodles,rice,quinoa,bread,corn tortillas,cheddar,cream,yogurt,milk,butter,coconut milk,chicken stock,canned tomatoes,lemon,rice vinegar,basil,thyme,cumin,sriracha,pesto,soy sauce,honey,mustard,salsa,peanuts,olive oil,flour,bananas'.split(',');
let seed = 5; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;

test('knows a food by its whole name', () => {
  const role = x => understand([x]).known[0]?.role;
  assert.deepEqual(['chicken stock', 'Chicken Thighs', 'peanut butter', 'coconut milk', 'sweet potatoes', 'tomatoes', 'jalapeños'].map(role), ['stock', 'bird', 'paste', 'coconut', 'hard', 'quick', 'chile']);
  assert.deepEqual(understand(['dragonfruit']).unknown, ['dragonfruit']);
});
test('1,500 random kitchens: every ingredient is used in the steps, meat has a safe finish', () => {
  for (let n = 0; n < 1500; n++) {
    const list = [...new Set(Array.from({ length: 1 + Math.floor(R() * 10) }, () => POOL[Math.floor(R() * POOL.length)]))];
    const style = ['', ...Object.keys(STYLES)][n % 7];
    for (const r of ideas(list, style).recipes) {
      const steps = fold(r.steps.join(' ')), where = `${r.title} from ${list} (${style})\n${r.steps.join('\n')}`;
      assert.doesNotMatch(JSON.stringify(r), /undefined|null|false|NaN|\bthe (and|\.|,)|  /, where);
      for (const i of prepare(r).items) if (!/^(salt and black pepper|olive oil)$/.test(i.name)) assert.ok(steps.includes(fold(i.name).replace(/^ground /, '')), `${i.name} missing: ${where}`);
      if (/chicken thighs|ground beef|pork chops|sausages|salmon/.test(r.ingredients.join())) assert.match(steps, /1[46]5°f/, where);
      assert.ok(r.steps.length >= 2 && r.title.length < 90, where); assert.doesNotMatch(drawDish('invented', r.art), /NaN|undefined/);
    }
  }
});
test('one main ingredient is enough, seasonings alone are not', () => {
  for (const x of ['chicken', 'carrots', 'eggs, cheddar', 'shrimp', 'chickpeas']) assert.ok(ideas(x.split(', ')).recipes.length, x);
  assert.equal(ideas(['cumin', 'milk']).recipes.length, 0);
});
