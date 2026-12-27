import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFS, RECIPES } from '../app/chef-shelf/recipes.js';
import { drawDish } from '../app/chef-shelf/art.js';
import { countFor, dietsOf, filterRecipes, findTimers, has, missing, prepare, readIngredient, showAmount, showLine, showTime, sortRecipes, total } from '../app/chef-shelf/kitchen.js';

const all = RECIPES.map(prepare), get = id => all.find(r => r.id === id);
const diets = (...lines) => dietsOf(lines.map(readIngredient));

test('library is well formed', () => {
  assert.equal(new Set(all.map(r => r.id)).size, all.length);
  for (const r of all) {
    assert.ok(CHEFS[r.chef] && r.about && r.cuisine && r.main, r.id);
    assert.ok(['Breakfast', 'Starter', 'Soup', 'Main', 'Side', 'Dessert'].includes(r.course), r.id);
    for (const k of ['prep', 'cook', 'wait', 'level', 'serves']) assert.ok(Number.isFinite(r[k]), `${r.id} ${k}`);
    assert.ok(r.items.length >= 3 && r.steps.length >= 4 && r.level >= 1 && r.level <= 3, r.id);
    assert.doesNotMatch(drawDish(r.id, r.art), /NaN|undefined/, r.id);
  }
  for (const c of Object.keys(CHEFS)) assert.ok(all.filter(r => r.chef === c).length >= 3, c);
});
test('reads and scales amounts', () => {
  assert.equal(showLine(readIngredient('1 1/2 cups flour; sifted')), '1½ cups flour, sifted');
  assert.equal(showAmount(readIngredient('0.5 cup milk'), 4), '2 cups');
  assert.equal(showAmount(readIngredient('⅔ cup sugar'), 2), '1⅓ cups');
  assert.equal(showAmount(readIngredient('1 bunch dill'), 2), '2 bunches');
  assert.equal(showLine(readIngredient('salt'), 3), 'salt');
  assert.deepEqual(readIngredient('6 whole cloves').unit, '');
});
test('diets', () => {
  assert.deepEqual(diets('1 cup coconut milk', '1 cup rice flour', '1 eggplant'), ['Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free', 'No nuts']);
  assert.deepEqual(diets('1 cup almond milk'), ['Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free']);
  assert.deepEqual(diets('2 cups chicken stock', '1 tbsp soy sauce'), ['Dairy-free', 'No nuts']);
  assert.ok(!get('bolognese').diets.includes('Vegetarian') && !get('pan-pizza').diets.includes('Vegan') && !get('kung-pao-chicken').diets.includes('No nuts'));
});
test('pantry knows chicken is not chicken stock', () => {
  assert.ok(has(['chicken'], readIngredient('8 bone-in chicken thighs')));
  assert.ok(!has(['chicken'], readIngredient('1 cup chicken stock')));
  assert.ok(has(['onions'], readIngredient('1 onion')) && has(['tomato'], readIngredient('2 tomatoes')));
  assert.ok(!has(['rice'], readIngredient('2 tbsp rice vinegar')) && has([], readIngredient('salt')));
  assert.deepEqual(missing(get('french-omelette'), ['eggs', 'butter', 'chives']), []);
});
test('filters combine and counts agree', () => {
  const picks = { chef: ['Julia Child', 'Maangchi'], course: ['Main'] };
  const list = filterRecipes(all, { picks });
  assert.ok(list.length && list.every(r => picks.chef.includes(r.chef) && r.course === 'Main'));
  assert.equal(countFor(all, { picks }, 'course', 'Main'), list.length);
  assert.ok(filterRecipes(all, { picks: { diet: ['Vegan', 'Gluten-free'] } }).every(r => r.diets.includes('Vegan') && r.diets.includes('Gluten-free')));
  assert.ok(filterRecipes(all, { picks: { time: ['30 min or less'] } }).every(r => total(r) <= 30));
  assert.ok(filterRecipes(all, { q: 'pepin souffle' }).some(r => r.id === 'cheese-souffle'));
});
test('sorts, reverses and shows times', () => {
  const quick = sortRecipes(all, 'quick').map(total);
  assert.deepEqual(quick, [...quick].sort((a, b) => a - b));
  assert.equal(total(sortRecipes(all, 'quick', {}, true)[0]), Math.max(...quick));
  assert.equal(sortRecipes(all, 'rated', { stars: { bibimbap: 5 } })[0].id, 'bibimbap');
  assert.deepEqual([75, 2160, 2910, 720].map(showTime), ['1 hr 15 min', '36 hr', '2 days', '12 hr']);
});
test('finds timers in steps', () => {
  const secs = s => findTimers(s).filter(t => t.secs).map(t => t.secs);
  assert.deepEqual(secs('Simmer for 8 to 10 minutes, then rest for 1¼ hours.'), [480, 4500]);
  assert.equal(findTimers('Cook 5 minutes more.').map(t => t.text).join(''), 'Cook 5 minutes more.');
});
