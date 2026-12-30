import { existsSync, readdirSync } from 'node:fs';
import { PHOTOS } from '../app/chef-shelf/photos.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHEFS, RECIPES } from '../app/chef-shelf/library.js';
import { REGIONS } from '../app/chef-shelf/cuisines.js';
import { problems } from '../server/check-recipes.mjs';
import { contains, countFor, dietsOf, filterRecipes, findTimers, has, missing, prepare, readIngredient, showAmount, showLine, showTime, sortRecipes, total } from '../app/chef-shelf/kitchen.js';

const all = RECIPES.map(prepare), get = id => all.find(r => r.id === id);
const diets = (...lines) => dietsOf(lines.map(readIngredient));

test('library is well formed', () => {
  assert.equal(all.length, 946);
  assert.deepEqual(all.filter(r => !PHOTOS[r.id]).map(r => r.id), [], 'every recipe has a photo');
  assert.deepEqual(problems(RECIPES, CHEFS), []);
  for (const c of Object.values(REGIONS).flat()) assert.ok(all.some(r => r.cuisine === c), c);
  for (const c of Object.keys(CHEFS)) assert.ok(all.some(r => r.chef === c), c);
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
test('diet labels catch the less obvious foods', () => {
  for (const x of ['green curry paste', 'catfish fillets', 'goat meat', 'nuoc cham dipping sauce', 'andouille sausage']) assert.ok(!diets('1 cup ' + x).includes('Vegetarian'), x);
  for (const x of ['quail', 'goat', 'skate wing fillets', 'flounder', 'bison sirloin', 'seafood stock']) assert.ok(!diets('1 cup ' + x).includes('Vegetarian'), x);
  for (const x of ['bucatini', 'cornflakes', 'crispy fried onions', 'ziti']) assert.ok(!diets('1 cup ' + x).includes('Gluten-free'), x);
  assert.ok(diets('4 oz goat cheese', '1 cup seafood seasoning').includes('Vegetarian'));
  for (const x of ['paneer cheese', 'labneh', 'brioche bread', 'Mexican crema']) assert.ok(!diets('1 cup ' + x).includes('Dairy-free'), x);
  for (const x of ['freekeh', 'lavash', 'frozen udon noodles', 'gingersnap cookies', 'soft dinner rolls']) assert.ok(!diets('1 cup ' + x).includes('Gluten-free'), x);
  for (const x of ['rice paper wrappers', 'dried rice noodles', 'corn tortillas']) assert.ok(diets('1 cup ' + x).includes('Gluten-free'), x);
  assert.ok(diets('4 oz fresh goat cheese').includes('Vegetarian') && diets('1 cup rice flour').includes('Vegan'));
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
test('meals and ingredients', () => {
  const meal = (...m) => filterRecipes(all, { picks: { meal: m } });
  for (const m of ['Breakfast', 'Lunch', 'Dinner', 'Dessert']) assert.ok(meal(m).length > 30, m);
  assert.ok(meal('Breakfast').every(r => r.course === 'Breakfast') && meal('Dinner').every(r => !['Breakfast', 'Dessert'].includes(r.course)));
  assert.ok(all.every(r => r.meals.length));
  const both = filterRecipes(all, { picks: { food: ['chicken', 'coconut milk'], cuisine: ['Thai', 'Indian'] } });
  assert.ok(both.length && both.every(r => contains(r, 'chicken') && contains(r, 'coconut milk')));
  assert.ok(contains(get('bibimbap'), 'eggs') && contains(get('bibimbap'), 'spinach') && !contains(get('french-onion-soup'), 'beef'));
});
test('every photo belongs to a recipe, exists and is credited', () => {
  const dir = new URL('../app/chef-shelf/photos/', import.meta.url);
  for (const [id, [file, author, licence, link]] of Object.entries(PHOTOS)) {
    assert.ok(get(id) && existsSync(new URL(id + '.webp', dir)) && file && author, id);
    assert.match(licence, /^(CC0|CC BY(-SA)? \d|Public domain|PD)/i, id);
    assert.ok(link || !/^CC BY/.test(licence), id);
  }
  assert.equal(readdirSync(dir).length, Object.keys(PHOTOS).length);
});
