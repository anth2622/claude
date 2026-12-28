// Pure logic: reading ingredients, scaling, diets, pantry matching, filtering and sorting.

export const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").toLowerCase();
const stem = w => w.replace(/ies$/, 'y').replace(/(tomato|potato|mango|avocado)es$/, '$1').replace(/(sh|ch|ss|x)es$/, '$1').replace(/([^s'])s$/, '$1');
const words = s => (fold(s).match(/[a-z0-9']+/g) || []).map(stem);

// ---------- ingredients ----------

const GLYPH = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8 };
const FIXED = new Set(['oz', 'lb', 'tbsp', 'tsp', 'g', 'kg', 'ml', 'l']);
const UNITS = { cup: 'cup', oz: 'oz', ounce: 'oz', lb: 'lb', pound: 'lb', tbsp: 'tbsp', tablespoon: 'tbsp', tsp: 'tsp', teaspoon: 'tsp',
  g: 'g', gram: 'g', kg: 'kg', ml: 'ml', l: 'l', liter: 'l', clove: 'clove', sprig: 'sprig', bunch: 'bunch', pinch: 'pinch', slice: 'slice',
  strip: 'strip', head: 'head', inch: 'inch', quart: 'quart', stalk: 'stalk', piece: 'piece', can: 'can',
  pint: 'pint', sheet: 'sheet', package: 'package', link: 'link', jar: 'jar', stick: 'stick' };
const unitOf = w => UNITS[w.toLowerCase()] || UNITS[w.toLowerCase().replace(/(ch)es$/, '$1').replace(/s$/, '')];

export function readNumber(text) {
  const m = text.match(/^(\d+)\s*\/\s*(\d+)|^(\d+)\s+(\d+)\/(\d+)|^(\d*\.?\d+)?\s*([½¼¾⅓⅔⅛⅜⅝⅞])|^(\d*\.?\d+)/);
  if (!m) return null;
  const n = m[1] ? m[1] / m[2] : m[3] ? +m[3] + m[4] / m[5] : m[7] ? +(m[6] || 0) + GLYPH[m[7]] : +m[8];
  return Number.isFinite(n) && n > 0 ? { n, rest: text.slice(m[0].length).trim() } : null;
}

export function readIngredient(line) {
  const [head, ...tail] = line.split(';');
  const note = tail.join(';').trim(), num = readNumber(head.trim());
  let name = num ? num.rest : head.trim(), unit = '';
  if (num) {
    const [first, ...rest] = name.split(/\s+/);
    if (rest.length && unitOf(first)) { unit = unitOf(first); name = rest.join(' ').replace(/^of /, ''); }
  }
  return { n: num ? num.n : null, unit, name, note, optional: /\boptional\b/.test(note) };
}

export function showNumber(n) {
  if (n >= 20) return String(Math.round(n));
  const whole = Math.floor(n + 0.04), part = n - whole;
  if (part < 0.05) return String(whole || Math.round(n * 100) / 100);
  const [glyph] = Object.entries(GLYPH).reduce((a, b) => Math.abs(b[1] - part) < Math.abs(a[1] - part) ? b : a);
  return `${whole || ''}${glyph}`;
}
export function showAmount({ n, unit }, scale = 1) {
  if (n == null) return '';
  const q = n * scale;
  return showNumber(q) + (unit ? ' ' + (q > 1.04 && !FIXED.has(unit) ? unit.replace(/ch$/, 'che') + 's' : unit) : '');
}
export const showLine = (i, scale = 1) => [showAmount(i, scale), i.name].filter(Boolean).join(' ') + (i.note ? `, ${i.note}` : '');

// ---------- diets ----------

const any = s => new RegExp(`\\b(${s})\\b`);
const MEAT = any('beef|pork|lamb|veal|chicken|turkey|duck|goose|rabbit|venison|bacon|ham|sausages?|chorizo|prosciutto|pancetta|salami|pepperoni|steaks?|sirloin|brisket|ribs|lard|gelatin|meat|meatballs?|bone broth|oxtail|liver|oxtails?|mutton|frankfurters?|andouille|kielbasa|mortadella|guanciale|speck|jamon|hot dogs?|marrow|suet|quail|bison|kangaroo|elk|ostrich|pheasant|goat(?!(?:\'s)? (?:cheese|milk|yogurt|butter))|tripe|tongue');
const FISH = any('fish|cod|salmon|tuna|yellowtail|trout|halibut|tilapia|snapper|sardines?|mackerel|anchov(?:y|ies)|dashi|worcestershire|bonito|shrimps?|prawns?|crabs?|lobsters?|scallops?|clams?|mussels?|oysters?|squid|octopus|calamari|kimchi|caviar|catfish|haddock|crawfish|crayfish|bass|crabmeat|surimi|belacan|(?:red|green|yellow|panang|massaman) curry paste|nuoc cham|thai chile jam|flounder|skate|monkfish|barramundi|sole|perch|pollock|mahi(?:-mahi)?|grouper|swordfish|eel|herring|whitefish|seafood|langoustines?|cockles?|whelks?');
const DAIRY = any('butter|milk|buttermilk|cream|creme|cheese|yogurt|yoghurt|ghee|parmesan|pecorino|gruyere|mozzarella|cheddar|ricotta|feta|mascarpone|halloumi|brie|chocolate|custard|whey|kefir|puff pastry|labneh|paneer|queso|cotija|quark|emmental|manchego|provolone|fontina|stilton|taleggio|gorgonzola|dulce de leche|caramel|khoa|crema|half-and-half|comte|roquefort|curds?|brioche|naan|cookies?|biscuits?|muffins?|croissants?');
const EGG = any('eggs?|yolks?|mayonnaise|mayo|meringue|tagliatelle|egg noodles|brioche|ladyfingers|cookies?|pappardelle|ice cream');
const GLUTEN = any('flour|bread|breadcrumbs|baguette|buns?|spaghetti|linguine|tagliatelle|macaroni|pasta|penne|rigatoni|fettuccine|lasagna|noodles|couscous|bulgur|barley|farro|semolina|rye|pastry|crackers?|panko|injera|soy sauce|miso|gochujang|beer|malt|seitan|bean paste|black beans, fermented|fermented black beans|ya cai|worcestershire|hoisin|oyster sauce|sausages?|pizza dough|wheat|oats|tortillas, flour|pita|naan|sake|freekeh|lavash|phyllo|filo|flatbreads?|taboon|matzo|matzah|kataifi|udon|ramen|soba|orzo|gnocchi|vermicelli|tagliolini|pappardelle|orecchiette|ladyfingers|biscuits?|cookies?|graham|ale|stout|dumpling wrappers|wonton wrappers|egg roll wrappers|teriyaki sauce|roti|paratha|chapati|brioche|rolls?|tempura|wrappers|crumbs|muffins?|ciabatta|sourdough|digestives?|sponge|cake|bucatini|ziti|farfalle|ditalini|fusilli|cavatappi|tortellini|ravioli|trenette|cornflakes|cornbread|fried onions|fried shallots|stuffing mix|croutons?|pretzels?|spelt');
const NUTS = any('almonds?|walnuts?|pecans?|peanuts?|cashews?|pistachios?|hazelnuts?|macadamias?|pine nuts?|nuts?|praline|marzipan|chocolate');
// Phrases that contain one of the words above but don't count.
const HARMLESS = [
  [/\b(coconut|almond|oat|soy) (milk|cream|yogurt)\b/g, m => (m.startsWith('almond') ? 'almond' : m.startsWith('oat') ? 'oat' : '')],
  [/\b(rice|corn|chickpea|almond|coconut|potato|tapioca|teff|cassava|buckwheat) flour\b/g, m => (m.startsWith('almond') ? 'almond' : '')],
  [/\b(sweet potato starch|rice|glass|cellophane|mung bean) (noodles|vermicelli|paper wrappers|wrappers|flakes)\b/g, ''], [/\b(peanut|almond|cashew) butter\b/g, m => m.split(' ')[0]],
  [/\bseafood seasoning\b|\bcrab boil seasoning\b|\bduck sauce\b/g, ''], [/\boyster crackers\b/g, 'crackers'],
  [/\b(bean curd|cocoa butter|rice paper|rice cakes?|rice crackers?|peppermint|cream of tartar|butter beans?|butter lettuce|butternut|nutmeg|oyster mushrooms?|eggplants?)\b/g, ''],
];

export const DIETS = ['Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free', 'No nuts'];
export function dietsOf(ingredients) {
  let t = ' ' + ingredients.map(i => fold(i.name)).join(' , ') + ' ';
  for (const [from, to] of HARMLESS) t = t.replace(from, to);
  const meat = MEAT.test(t) || FISH.test(t), dairy = DAIRY.test(t);
  return DIETS.filter((d, i) => [!meat, !meat && !dairy && !EGG.test(t) && !/\bhoney\b/.test(t), !GLUTEN.test(t), !dairy, !NUTS.test(t)][i]);
}

// ---------- pantry ----------

const ALWAYS = /^(kosher |flaky |fine |sea )?salt$|^salt and black pepper$|^(ground )?black pepper$|^(ice |boiling |lukewarm |hot |cold )?water$/;
// "chicken" at home doesn't mean you have chicken stock.
const CHANGES = new Set(['stock', 'broth', 'paste', 'powder', 'vinegar', 'sauce', 'noodle', 'jam', 'brine', 'starch', 'oil', 'extract', 'syrup', 'seed', 'juice', 'flake', 'canned', 'dried', 'pickled', 'pickle', 'sausage', 'bun', 'flour', 'zest', 'crab']);
export function has(pantry, ing) {
  if (ALWAYS.test(fold(ing.name))) return true;
  return fold(ing.name).split(/ or /).some(option => {
    const w = words(option);
    return pantry.some(p => { const q = words(p); return q.length && q.every(x => w.includes(x)) && !w.some(x => CHANGES.has(x) && !q.includes(x)); });
  });
}
export const missing = (r, pantry) => r.items.filter(i => !i.optional && !has(pantry, i));

// ---------- filter and sort ----------

export const total = r => r.prep + r.cook + r.wait;
export const LEVELS = ['Easy', 'Medium', 'Project'];
export const TIMES = { '30 min or less': 30, '1 hour or less': 60, '2 hours or less': 120, 'Under 30 min hands-on': 'prep' };

// Which meals a recipe suits. Quick mains and eggs do for lunch too; sides go with dinner.
export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Dessert'];
export function mealsOf(r) {
  const quick = r.prep + r.cook <= 45 && r.wait <= 60 && r.level < 3;
  return { Breakfast: r.main === 'Eggs and cheese' ? ['Breakfast', 'Lunch'] : ['Breakfast'], Dessert: ['Dessert'], Soup: ['Lunch', 'Dinner'], Starter: ['Lunch'],
    Side: ['Dinner'], Main: quick || /salad|sandwich|taco|burger|toast|wrap|bowl/i.test(r.title) ? ['Lunch', 'Dinner'] : ['Dinner'] }[r.course] || ['Dinner'];
}

export function prepare(r) {
  const items = r.ingredients.map(readIngredient);
  return { ...r, items, meals: mealsOf(r), diets: items.length ? dietsOf(items) : [], found: {}, search: ' ' + fold([r.title, r.chef, r.cuisine, r.course, r.main, r.about, ...r.ingredients].join(' ')).replace(/[^a-z0-9]+/g, ' ') };
}

// Does it contain this food? Remembered per recipe, because the counts ask again and again.
const FAMILY = {
  pasta: 'spaghetti|linguine|penne|rigatoni|macaroni|tagliatelle|fettuccine|bucatini|orzo|ditalini|lasagna|orecchiette|trenette|pappardelle|gnocchi|vermicelli', noodle: 'udon|ramen|soba|vermicelli',
  cheese: 'parmesan|pecorino|mozzarella|cheddar|gruyere|feta|ricotta|mascarpone|paneer|manchego', beef: 'steak|steaks|sirloin|brisket|oxtail|oxtails', pork: 'bacon|ham|prosciutto|pancetta|guanciale|chorizo',
  fish: 'salmon|cod|tuna|halibut|haddock|trout|yellowtail|snapper|bass|catfish|anchovy|sardine|mackerel', bean: 'chickpea|chickpeas', onion: 'shallot|shallots',
};
const PRODUCT = new Set([...CHANGES].filter(w => !['canned', 'dried', 'juice', 'zest', 'crab', 'sausage'].includes(w)));
export const contains = (r, food) => r.found[food] ??= (q => q.length > 0 && r.items.some(i => fold(i.name).split(/ or /).some(o => {
  const w = words(o);
  if (q.length === 1 && FAMILY[q[0]] && new RegExp(`\\b(${FAMILY[q[0]]})\\b`).test(o)) return true;
  return q.every(x => w.includes(x)) && !w.some(x => PRODUCT.has(x) && !q.includes(x));
})))(words(food));

// Choices in one group widen the results; diets and ingredients narrow them, since you want every one you pick.
const NARROW = ['diet', 'food'];
const TESTS = {
  meal: (r, v) => v.some(m => r.meals.includes(m)), food: (r, v) => v.every(f => contains(r, f)),
  chef: (r, v) => v.includes(r.chef), course: (r, v) => v.includes(r.course), cuisine: (r, v) => v.includes(r.cuisine), main: (r, v) => v.includes(r.main),
  diet: (r, v) => v.every(d => r.diets.includes(d)), level: (r, v) => v.includes(LEVELS[r.level - 1]),
  time: (r, v) => v.some(t => TIMES[t] === 'prep' ? r.prep < 30 : total(r) <= TIMES[t]),
};
export const GROUPS = Object.keys(TESTS);

export function filterRecipes(all, { q = '', picks = {}, saved = null } = {}, skip = '') {
  const terms = fold(q).split(/[^a-z0-9]+/).filter(Boolean);
  return all.filter(r => terms.every(t => r.search.includes(' ' + t)) && (!saved || saved.includes(r.id))
    && GROUPS.every(g => g === skip || !picks[g]?.length || TESTS[g](r, picks[g])));
}
// How many recipes each choice would show, given everything picked in the other groups.
// The list for each group is worked out once per set of filters, since a screen asks for over 150 counts.
const counted = new WeakMap();
export function countFor(all, f, group, value) {
  let lists = counted.get(f); if (lists?.all !== all) counted.set(f, lists = { all });
  const list = lists[group] ||= filterRecipes(all, f, group), v = NARROW.includes(group) ? [...new Set([...(f.picks[group] || []), value])] : [value];
  return list.filter(r => TESTS[group](r, v)).length;
}

const name = (a, b) => fold(a.title).localeCompare(fold(b.title));
const last = s => fold(s).split(' ').pop();
export const SORTS = {
  title: ['Name', name], quick: ['Quickest', (a, b) => total(a) - total(b)], hands: ['Least prep', (a, b) => a.prep - b.prep],
  easy: ['Easiest', (a, b) => a.level - b.level || total(a) - total(b)], few: ['Fewest ingredients', (a, b) => a.items.length - b.items.length],
  chef: ['Chef', (a, b) => last(a.chef).localeCompare(last(b.chef))], cuisine: ['Cuisine', (a, b) => a.cuisine.localeCompare(b.cuisine)],
  rated: ['My rating', (a, b, c) => (c.stars[b.id] || 0) - (c.stars[a.id] || 0)],
  have: ['Fewest to buy', (a, b, c) => missing(a, c.pantry).length - missing(b, c.pantry).length],
};
export function sortRecipes(list, key, ctx = {}, reverse = false) {
  const c = { stars: {}, pantry: [], ...ctx }, by = SORTS[key]?.[1] || name;
  return [...list].sort((a, b) => (reverse ? -1 : 1) * by(a, b, c) || name(a, b));
}

export function showTime(min) {
  if (min >= 1440 && min % 1440 < 180) { const d = Math.round(min / 1440); return `${d} day${d > 1 ? 's' : ''}`; }
  if (min >= 600) return `${Math.round(min / 60)} hr`;
  const h = Math.floor(min / 60), m = min % 60;
  return [h && `${h} hr`, m && `${m} min`].filter(Boolean).join(' ') || '0 min';
}

// Splits a step into text and timers: "simmer for 8 to 10 minutes" gives a timer of 8 minutes.
export function findTimers(step) {
  const out = []; let at = 0;
  for (const m of step.matchAll(/(\d*[½¼¾]|\d+)(?: to (?:\d*[½¼¾]|\d+))? (second|minute|hour)s?\b(?! (?:before|a side))/g)) {
    const secs = readNumber(m[1]).n * { second: 1, minute: 60, hour: 3600 }[m[2]];
    if (secs < 20 || secs > 14400) continue;
    out.push({ text: step.slice(at, m.index) }, { text: m[0], secs }); at = m.index + m[0].length;
  }
  out.push({ text: step.slice(at) });
  return out;
}
