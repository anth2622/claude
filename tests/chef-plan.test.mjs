import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES } from '../app/chef-shelf/library.js';
import { prepare, total } from '../app/chef-shelf/kitchen.js';
import { addDays, drop, fillDinners, itemsOn, put, weekList, weekOf } from '../app/chef-shelf/plan.js';

const all = RECIPES.map(prepare), get = id => all.find(r => r.id === id);
const dish = (serves, ...ingredients) => prepare({ title: 'x', course: 'Main', main: 'Beef', serves, prep: 0, cook: 0, wait: 0, level: 1, steps: [], ingredients });

test('weeks run Monday to Sunday, across months and clock changes', () => {
  assert.deepEqual([weekOf('2026-12-28')[0], weekOf('2027-01-03')[0], weekOf('2027-01-03')[6]], ['2026-12-28', '2026-12-28', '2027-01-03']);
  assert.equal(addDays('2026-10-31', 2), '2026-11-02'); assert.equal(addDays('2026-03-07', 7), '2026-03-14'); assert.equal(addDays('2027-01-01', -1), '2026-12-31');
});
test('adding and removing', () => {
  let p = put({}, '2026-12-28', 'Dinner', { title: 'Leftovers' }); p = put(p, '2026-12-28', 'Breakfast', { id: 'bibimbap', title: 'Bibimbap' });
  assert.deepEqual(itemsOn(p, '2026-12-28').map(x => [x.meal, x.title, x.n]), [['Breakfast', 'Bibimbap', 0], ['Dinner', 'Leftovers', 0]]);
  assert.deepEqual(drop(drop(p, '2026-12-28', 'Dinner', 0), '2026-12-28', 'Breakfast', 0), {});
});
test('picks a varied dinner for each empty day', () => {
  const days = weekOf('2026-12-28'), start = put({}, days[2], 'Dinner', { title: 'Eating out' });
  for (let t = 0; t < 20; t++) {
    const p = fillDinners(start, days, all), ids = days.map(k => p[k].Dinner[0].id).filter(Boolean), dishes = days.map(k => get(p[k].Dinner[0].id));
    assert.equal(new Set(ids).size, 6); assert.equal(p[days[2]].Dinner[0].title, 'Eating out');
    assert.ok(dishes.filter(Boolean).every(r => total(r) <= 75 && r.level < 3 && r.course === 'Main'));
    for (let i = 1; i < 7; i++) assert.ok(!dishes[i] || dishes[i].main !== dishes[i - 1]?.main);
  }
});
test('one shopping list for the week', () => {
  const a = dish(4, '2 onions; diced', '1.5 cups milk', '8 oz ground beef', 'salt', '2 tbsp butter', '3 eggs'), b = dish(2, '1 onion', '4 tbsp milk', '0.5 lb ground beef', '1 cup dill; optional');
  assert.deepEqual(weekList([a, b], 4, ['butter']), ['1 cup butter'].slice(1).concat(['2 cups dill, optional', '3 eggs', '1½ lb ground beef', '2 cups milk', '4 onions']));
  assert.deepEqual(weekList([dish(4, '3 eggs', '2 tsp cumin')], 2, []), ['1 tsp cumin', '2 eggs']);
});
test('every planned week makes a readable list', () => {
  for (const l of weekList(all, 4, [])) assert.ok(!/NaN|undefined|^0 /.test(l), l);
});
