// The weekly meal plan: dates, filling in dinners, and one shopping list for the week.
// A plan is { '2026-12-28': { Dinner: [{ id, title }, { title: 'Leftovers' }] } }. Items without an id were just typed in.
import { MEALS, fold, has, showLine, total } from './kitchen.js';

export const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dateOf = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (key, n) => { const d = dateOf(key); return keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
// Weeks run Monday to Sunday.
export const weekOf = key => { const start = addDays(key, -((dateOf(key).getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(start, i)); };

export const itemsOn = (plan, key) => MEALS.flatMap(meal => (plan[key]?.[meal] || []).map((item, n) => ({ ...item, meal, n })));
export function put(plan, key, meal, item) { return { ...plan, [key]: { ...plan[key], [meal]: [...(plan[key]?.[meal] || []), item] } }; }
export function drop(plan, key, meal, n) {
  const day = { ...plan[key], [meal]: (plan[key]?.[meal] || []).filter((_, i) => i !== n) }, next = { ...plan, [key]: day };
  if (!day[meal].length) delete day[meal];
  if (!Object.keys(day).length) delete next[key];
  return next;
}

// Picks a dinner for each day without one: nothing long or hard, no dish twice, and not the same main two days running.
// Saved, highly rated and your own dishes are four times as likely.
export function fillDinners(plan, days, recipes, { liked = () => false, random = Math.random } = {}) {
  const mainOf = key => (plan[key]?.Dinner || []).map(x => recipes.find(r => r.id === x.id)?.main);
  const pool = recipes.filter(r => r.meals.includes('Dinner') && r.course === 'Main' && r.level < 3 && total(r) <= 75);
  const used = new Set(days.flatMap(k => itemsOn(plan, k).map(x => x.id)));
  for (const key of days) {
    if (plan[key]?.Dinner?.length) continue;
    const near = [...mainOf(addDays(key, -1)), ...mainOf(addDays(key, 1))], fresh = pool.filter(r => !used.has(r.id));
    const varied = fresh.filter(r => !near.includes(r.main)), from = (varied.length ? varied : fresh).flatMap(r => liked(r) ? [r, r, r, r] : [r]);
    const r = from[Math.floor(random() * from.length)]; if (!r) break;
    used.add(r.id); plan = put(plan, key, 'Dinner', { id: r.id, title: r.title });
  }
  return plan;
}

// One line per food: 2 onions here and 1 onion there become 3 onions. Spoons add up to cups, and ounces to pounds.
const SIZE = { tsp: ['spoon', 1], tbsp: ['spoon', 3], cup: ['spoon', 48], oz: ['weight', 1], lb: ['weight', 16] };
const plain = s => fold(s).split(/\s+/).map(w => w.replace(/ies$/, 'y').replace(/(tomato|potato)es$/, '$1').replace(/([^s'])s$/, '$1')).join(' ');
function nice(n, kind) {
  if (kind === 'weight') return n >= 16 ? [n / 16, 'lb'] : [n, 'oz'];
  return n >= 12 ? [n / 48, 'cup'] : n >= 3 ? [n / 3, 'tbsp'] : [n, 'tsp'];
}
export function weekList(meals, people, pantry) {
  const sums = new Map();
  for (const r of meals) for (const i of r.items) {
    if (has(pantry, i)) continue;
    const [kind, size] = SIZE[i.unit] || [i.unit, 1], id = `${plain(i.name)}|${i.n == null ? '' : kind}`, s = sums.get(id);
    const n = i.n == null ? null : i.n * size * people / r.serves;
    if (s) { s.n = n == null ? null : s.n + n; s.optional &&= i.optional; if (/s$/.test(i.name)) s.name = i.name; } else sums.set(id, { n, kind, name: i.name, optional: i.optional });
  }
  return [...sums.values()].sort((a, b) => plain(a.name).localeCompare(plain(b.name))).map(({ n, kind, name, optional }) => {
    const [amount, unit] = n != null && ['spoon', 'weight'].includes(kind) ? nice(n, kind) : [n, kind];
    // You can't buy part of an egg or a can, so round whole things up.
    const whole = n != null && !['spoon', 'weight', 'g', 'kg', 'ml', 'l', 'inch', 'pinch', 'quart', 'pint'].includes(kind);
    return showLine({ n: whole ? Math.ceil(amount - .05) : amount, unit, name, note: optional ? 'optional' : '' });
  });
}
