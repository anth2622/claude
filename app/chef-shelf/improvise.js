// Comes up with a recipe from whatever is in the kitchen. No network: it knows what common foods
// are for, picks a kind of dish they suit, and writes amounts, times and steps to match.
import { fold } from './kitchen.js';

// role | words that name it | amount for two | how to cut it
// Longer names are matched first, so "chicken stock" is a stock, not a chicken.
const FOODS = `
bird | chicken breast, chicken thigh, chicken tender, turkey breast, chicken, turkey | 12 oz | in bite-size pieces
mince | ground beef, ground turkey, ground chicken, ground pork, ground lamb, mince, hamburger meat, beef mince | 8 oz |
redmeat | steak, sirloin, flank steak, beef, lamb, lamb chop | 10 oz | in thin strips
pork | pork chop, pork tenderloin, pork loin, pork | 10 oz | in thin strips
sausage | italian sausage, sausage, chorizo, bratwurst, kielbasa | 8 oz | sliced
cured | bacon, ham, pancetta, prosciutto | 4 oz | chopped
fish | salmon, cod, tilapia, halibut, trout, haddock, white fish, fish fillet, fish | 12 oz | in large pieces
tinned | canned tuna, canned salmon, tuna, sardine | 5 oz | drained
shrimp | shrimp, prawn | 12 oz | peeled
tofu | tofu, tempeh | 12 oz | in cubes, patted dry
bean | canned chickpea, canned black bean, canned kidney bean, black bean, kidney bean, white bean, cannellini bean, pinto bean, chickpea, garbanzo bean, lentil, bean | 1.5 cups | cooked or canned, drained
egg | egg | 4 |
hard | sweet potato, butternut squash, squash, pumpkin, potato, carrot, beet, parsnip, turnip, brussels sprout, eggplant | 2 cups | in ¾-inch pieces
quick | broccoli, cauliflower, celery, bell pepper, red pepper, green pepper, zucchini, courgette, mushroom, corn, pea, green bean, snow pea, snap pea, asparagus, cherry tomato, tomato, cabbage, bok choy, okra, fennel | 1.5 cups | in small pieces
leaf | baby spinach, spinach, kale, chard, collard green, arugula, beet green | 3 cups | chopped
raw | romaine, lettuce, cucumber, avocado, radish, mixed greens, salad greens | 1 cup | chopped
onion | red onion, green onion, yellow onion, spring onion, scallion, shallot, leek, onion | 1 | chopped
garlic | garlic | 2 cloves | minced
ginger | ginger | 1 tbsp | grated
chile | jalapeno, serrano, green chile, chile, chili pepper, hot pepper | 1 | finely chopped
pasta | spaghetti, penne, macaroni, linguine, fettuccine, rigatoni, orzo, gnocchi, pasta | 6 oz |
noodle | rice noodle, egg noodle, ramen noodle, ramen, udon, soba, noodle | 6 oz |
rice | brown rice, white rice, cooked rice, rice | 3 cups | cooked and cooled
grain | couscous, quinoa, bulgur, farro, barley | 2 cups | cooked
bread | sourdough, bread, baguette, bagel, english muffin, pita, naan | 4 slices | toasted
wrap | corn tortilla, flour tortilla, tortilla, taco shell | 6 | warmed
melt | cheddar, mozzarella, monterey jack, gruyere, parmesan, pecorino, feta, goat cheese, cheddar cheese, cheese | 3 oz | grated or crumbled
cream | heavy cream, sour cream, cream cheese, creme fraiche, cream | 0.33 cup |
yogurt | greek yogurt, yogurt | 0.5 cup |
milk | almond milk, oat milk, soy milk, buttermilk, milk | 0.25 cup |
butter | butter, ghee | 1 tbsp |
coconut | coconut milk | 1 cup |
stock | chicken stock, vegetable stock, beef stock, chicken broth, vegetable broth, beef broth, bone broth, stock, broth | 3 cups |
sauce | canned tomato, crushed tomato, diced tomato, tomato sauce, marinara sauce, marinara, pasta sauce, passata | 1.5 cups |
acid | lemon, lime | 1 | juiced
acid2 | lemon juice, lime juice, rice vinegar, balsamic vinegar, red wine vinegar, white wine vinegar, cider vinegar, vinegar | 1 tbsp |
herb | basil, cilantro, parsley, dill, mint, chive | 0.25 cup | chopped
woody | dried thyme, dried oregano, dried rosemary, thyme, oregano, rosemary, italian seasoning | 1 tsp | chopped if fresh
spice | curry powder, garam masala, cumin, paprika, smoked paprika, chili powder, turmeric, coriander, taco seasoning, za’atar, five spice, cajun seasoning | 1.5 tsp |
hot | sriracha, hot sauce, chile flake, red pepper flake, cayenne, gochujang, harissa, chipotle, sambal | 1 tsp |
paste | curry paste, red curry paste, green curry paste, tomato paste, miso, pesto, tahini, peanut butter | 2 tbsp |
umami | soy sauce, tamari, fish sauce, oyster sauce, hoisin sauce, worcestershire sauce, teriyaki sauce | 1.5 tbsp |
sweet | honey, maple syrup, sugar, brown sugar | 1 tsp |
mustard | dijon mustard, mustard | 1 tsp |
salsa | salsa, guacamole | 0.5 cup |
nut | peanut, cashew, almond, walnut, pecan, pine nut, sesame seed, pumpkin seed | 0.25 cup | chopped if large
oil | olive oil, vegetable oil, sesame oil, canola oil, avocado oil, coconut oil, oil | 2 tbsp |
flour | all-purpose flour, flour | 1 cup |
fruit | strawberry, blueberry, raspberry, berry, banana, apple, pear, peach, mango, orange, pineapple, grape | 1 cup | sliced
other | ice cream, chocolate, breadcrumb, almond flour, coconut flour, coffee, cereal, jam, jelly, cookie |  |
basic | salt, pepper, black pepper, water, salt and pepper | |
`;
const one = w => w.replace(/ies$/, 'y').replace(/(tomato|potato)es$/, '$1').replace(/leaves$/, 'leaf').replace(/(sh|ch|ss)es$/, '$1').replace(/([^su])s$/, '$1');
const tidy = s => fold(s).replace(/[^a-z' ]+/g, ' ').trim().split(/\s+/).map(one).join(' ');
const TABLE = FOODS.trim().split('\n').flatMap(l => {
  const [role, names, amount, cut] = l.split('|').map(s => s.trim());
  return names.split(', ').map(n => ({ role, key: tidy(n), amount, cut }));
}).sort((a, b) => b.key.length - a.key.length);

export function understand(list) {
  const known = [], unknown = [];
  for (const raw of list) {
    const text = ` ${tidy(raw)} `, hit = TABLE.find(f => text.includes(` ${f.key} `));
    if (!hit) unknown.push(raw); else if (!known.some(k => k.name === raw)) known.push({ ...hit, name: hit.amount === '1' ? short(raw.trim()) : raw.trim() });
  }
  return { known, unknown };
}

const PROTEIN = ['bird', 'redmeat', 'pork', 'mince', 'sausage', 'shrimp', 'fish', 'tofu', 'bean', 'tinned', 'cured'];
const VEG = ['quick', 'leaf', 'hard'];
const MAIN = { bird: 'Chicken', redmeat: 'Beef', mince: 'Beef', pork: 'Pork', sausage: 'Pork', cured: 'Pork', shrimp: 'Seafood', fish: 'Seafood', tinned: 'Seafood', tofu: 'Vegetables', bean: 'Beans and lentils', egg: 'Eggs and cheese' };
// Browning each protein in a hot pan, with the point at which it's safe.
const SEAR = {
  bird: n => `Brown the ${n} for 6 to 8 minutes, turning, until the pieces reach 165°F.`, redmeat: n => `Sear the ${n} over high heat for 2 to 4 minutes, until browned and at least 145°F.`,
  pork: n => `Sear the ${n} for 4 to 5 minutes, until the meat reaches 145°F.`, mince: n => `Crumble in the ${n} and cook for 7 minutes, until browned and 165°F with no pink left.`,
  sausage: n => `Brown the ${n} for 8 minutes, until 165°F inside.`, cured: n => `Crisp the ${n} for 5 minutes. Pour off all but a tablespoon of the fat.`,
  shrimp: n => `Cook the ${n} for 3 minutes, until pink and just firm.`, fish: n => `Cook the ${n} for 6 to 8 minutes, turning once, until the flesh flakes and reaches 145°F.`,
  tofu: n => `Fry the ${n} for 8 minutes, turning, until golden.`, bean: n => `Add the ${n} and cook for 3 minutes, until hot and a little crisp.`, tinned: n => `Fold in the ${n} for 1 minute to warm.`,
};
const ROAST = { bird: ['25 minutes', '165°F'], redmeat: ['12 minutes', '145°F'], pork: ['18 minutes', '145°F'], sausage: ['25 minutes', '165°F'], fish: ['12 minutes', '145°F and flaking'], shrimp: ['8 minutes', 'pink and firm'], tofu: ['25 minutes', 'golden'], bean: ['20 minutes', 'crisp'] };

// Seasonings for a chosen style. Anything you don't have is offered as optional.
export const STYLES = {
  'Italian': ['1 tsp dried oregano', '0.25 tsp chile flakes'], 'Mexican': ['1 tsp ground cumin', '1 tsp chili powder'], 'Indian': ['2 tsp curry powder', '1 tbsp ginger; grated'],
  'Chinese': ['1.5 tbsp soy sauce', '1 tsp sesame oil'], 'Middle Eastern': ['1 tsp ground cumin', '1 tsp paprika'], 'French': ['1 tsp dried thyme', '1 tsp Dijon mustard'],
};

const and = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const short = s => s.replace(/\S+$/, w => /(hummus|couscous|asparagus|greens)$/i.test(w) ? w : one(w));
const cap = s => s[0].toUpperCase() + s.slice(1);
const art = (kind, food, bit, green = '#4f9a3c') => `${kind} ${food} ${bit} ${green}`;

// Each kind of dish: what it needs, what it can use (role: how many), and how to cook it.
// g is what it's using: g.p the protein, g.v vegetables, g.fast and g.slow split by cooking time.
const CORE = { onion: 1, garlic: 1, chile: 1, ginger: 1 }, FINISH = { herb: 2, acid: 1, acid2: 1 }, TASTE = { spice: 2, woody: 1, hot: 1 };
const DISHES = [
  { id: 'pasta', needs: h => h('pasta'), uses: { pasta: 1, protein: 1, veg: 3, ...CORE, sauce: 1, cream: 1, butter: 1, melt: 1, paste: 1, ...FINISH, ...TASTE, nut: 1 }, bonus: 4, cook: 25, course: 'Main', main: 'Pasta and rice',
    name: g => `Pasta with ${g.stars}`, art: g => g.has('sauce') ? art('noodles', '#e2512e', '#f0c55c') : art('noodles', '#f3dc9a', '#e6b84f'),
    steps: g => ['Boil the pasta in salted water until just tender. Save a cup of the water before you drain it.', g.base('a large skillet'), g.first, g.sear, g.veg, g.wet('Simmer for 5 minutes.'), `Toss in the pasta with a splash of its water until glossy.`, g.finish] },
  { id: 'friedrice', needs: h => h('rice') && (h('egg') || h.protein || h.veg), uses: { rice: 1, egg: 1, protein: 1, veg: 3, ...CORE, umami: 2, hot: 1, spice: 1, butter: 1, herb: 1, acid: 1, nut: 1 }, bonus: 4, cook: 15, course: 'Main', main: 'Pasta and rice',
    name: g => `Fried rice with ${g.stars}`, art: () => art('grains', '#edc56a', '#e0812f'),
    steps: g => [g.has('egg') && `Beat the ${g.n('egg')}. Scramble in a hot oiled skillet for 1 minute until set, then set aside.`, g.base('the same skillet over high heat'), g.first, g.sear, g.veg, `Add the ${g.n('rice')} and press it into the pan. Fry for 4 minutes, turning now and then, until hot all through.`, g.wet('Toss for 1 minute.'), g.has('egg') && `Return the ${g.n('egg')} and break them up.`, g.finish] },
  { id: 'noodles', needs: h => h('noodle'), uses: { noodle: 1, protein: 1, veg: 3, egg: 0, ...CORE, umami: 2, sweet: 1, hot: 1, paste: 1, ...FINISH, nut: 1 }, bonus: 4, cook: 20, course: 'Main', main: 'Pasta and rice',
    name: g => `Tossed noodles with ${g.stars}`, art: () => art('noodles', '#a8703c', '#eec373'),
    steps: g => [`Cook the ${g.n('noodle')} as the packet says. Drain and rinse with cold water.`, g.base('a large skillet over high heat'), g.first, g.sear, g.veg, `Add the ${g.n('noodle')}. ${g.wet('Toss for 2 minutes until coated.') || 'Toss for 2 minutes until hot.'}`, g.finish] },
  { id: 'tacos', needs: h => h('wrap') && (h.protein || h.veg || h('egg')), uses: { wrap: 1, protein: 1, veg: 2, ...CORE, ...TASTE, raw: 2, melt: 1, salsa: 1, yogurt: 1, herb: 1, acid: 1 }, bonus: 4, cook: 15, course: 'Main',
    name: g => `${cap(g.thin)} tacos`, art: () => art('tacos', '#a85f2f', '#f0cf86'),
    steps: g => [g.base('a large skillet'), g.first, g.sear, g.veg, g.dry, `Warm the ${g.n('wrap')} in a dry pan for 30 seconds a side.`, `Fill with the ${g.stars}${g.top}.`, g.finish] },
  { id: 'curry', needs: h => (h('coconut') || h('sauce') || h('yogurt')) && (h.protein || h.veg), uses: { coconut: 1, sauce: 1, yogurt: 1, protein: 1, veg: 3, ...CORE, ...TASTE, paste: 1, umami: 1, sweet: 1, ...FINISH, rice: 1, bread: 0 }, bonus: 3, cook: 35, course: 'Main',
    name: g => g.has('coconut') ? `Coconut stew with ${g.stars}` : `Simmered ${g.stars}`, art: g => g.has('coconut') ? art('stew', '#e0a53c', '#f4e3c0') : art('stew', '#c24a26', '#e3a765'),
    steps: g => [g.base('a deep skillet'), g.sear, g.slow.length && `Add the ${and(g.slow)} and stir for 2 minutes.`, `${g.wet('Add a cup of water and simmer, partly covered,')} ${g.slow.length ? 'for 20 minutes, until the vegetables are tender' : 'for 10 minutes, until slightly thick'}.`, g.fast.length && `Stir in the ${and(g.fast)} for the last 5 minutes.`, g.late, g.has('yogurt') && `Take it off the heat and stir in the ${g.n('yogurt')}, so it doesn’t split.`, g.finish, g.has('rice') && `Serve over the hot ${g.n('rice')}.`] },
  { id: 'frittata', needs: h => h('egg') && (h.veg || h('melt') || h('cured') || h('sausage')), uses: { egg: 1, veg: 3, protein: 1, onion: 1, garlic: 1, chile: 1, melt: 1, milk: 1, cream: 1, butter: 1, herb: 1, woody: 1 }, bonus: 2, cook: 22, course: 'Breakfast', main: 'Eggs and cheese', skip: ['fish', 'bean', 'tofu', 'redmeat', 'shrimp'],
    name: g => `${cap(g.thin)} frittata`, art: () => art('round', '#f2c84b', '#e39a3a'),
    steps: g => ['Heat the oven to 375°F.', g.base('an ovenproof skillet'), g.first, g.sear, g.veg, g.dry, `Beat the ${g.n('egg')} with ${and([...g.all('milk', 'cream'), 'plenty of salt and pepper'])}. Pour into the skillet${g.has('melt') ? ` and scatter with the ${g.n('melt')}` : ''}.`, `Bake for 10 to 12 minutes, until puffed and set in the middle, at 160°F.${g.has('herb') ? ` Finish with the ${g.n('herb')}.` : ''}`] },
  { id: 'soup', needs: h => (h('stock') || h('sauce')) && (h.veg || h('bean') || h.protein), uses: { stock: 1, sauce: 1, protein: 1, veg: 4, ...CORE, ...TASTE, pasta: 1, cream: 1, melt: 1, ...FINISH }, bonus: 2.5, cook: 35, course: 'Soup',
    name: g => `${cap(g.thin)} soup`, art: g => g.has('sauce') ? art('soup', '#c8452a', '#f0b04a') : art('soup', '#d9a441', '#e8762e'),
    steps: g => [g.base('a soup pot'), g.sear, g.slow.length && `Add the ${and(g.slow)} and stir for 2 minutes.`, `Pour in the ${and([...g.all('stock', 'sauce')])}${g.has('stock') ? '' : ' and 2 cups of water'}. ${g.season}Simmer for 20 minutes.`, g.has('pasta') && `Add the ${g.n('pasta')} and cook for 10 minutes until tender.`, g.fast.length && `Add the ${and(g.fast)} for the last 5 minutes.`, g.late, g.has('cream') && `Stir in the ${g.n('cream')} off the heat.`, g.finish] },
  { id: 'roast', needs: h => h.slow || (h.protein && !h('mince') && !h('tinned')), uses: { protein: 1, veg: 3, onion: 1, garlic: 1, ...TASTE, mustard: 1, sweet: 1, melt: 1, yogurt: 1, ...FINISH, nut: 1 }, bonus: 1.5, cook: 40, course: 'Main', skip: ['mince', 'tinned', 'cured'],
    name: g => `Sheet-pan ${g.stars}`, art: () => art('pieces', '#d8964a', '#c8662a'),
    steps: g => {
      const r = ROAST[g.p?.role], first = and([...g.slow, ...g.all('onion')]), rub = and(['2 tablespoons of oil', ...g.spices, ...g.all('hot', 'mustard', 'sweet', 'garlic')]);
      return ['Heat the oven to 425°F and line a rimmed baking sheet.', first && `Toss the ${first} with half the oil, salt and pepper. Roast for 20 minutes.`, `Mix ${rub.replace('2 tablespoons of oil', first ? 'the rest of the oil' : '2 tablespoons of oil')} with salt and pepper. Coat the ${and([g.p?.name, ...g.fast].filter(Boolean)) || first} with it.`,
        r ? `Add to the sheet and roast for about ${r[0]}, until the ${g.p.name} is ${/^\d/.test(r[1]) ? 'at ' : ''}${r[1]}.` : 'Return to the oven for 10 to 15 minutes, until browned and tender.', (g.has('melt') || g.has('yogurt')) && `Top with the ${and(g.all('melt', 'yogurt'))}.`, g.finish];
    } },
  { id: 'toast', needs: h => h('bread') && (h('egg') || h('melt') || h.veg || h('raw') || h('tinned') || h('bean')), uses: { bread: 1, egg: 1, veg: 2, protein: 1, raw: 1, onion: 1, garlic: 1, melt: 1, butter: 1, herb: 1, acid: 1, hot: 1, mustard: 1, paste: 1 }, bonus: 2, cook: 12, course: 'Breakfast', main: 'Baking', skip: ['redmeat', 'pork', 'mince', 'bird', 'fish'],
    name: g => `${cap(and([g.n('egg'), g.stars].filter((x, i, a) => x && a.indexOf(x) === i)))} on toast`, art: () => art('slab', '#dda24d', '#8a5a2a'),
    steps: g => [g.base('a skillet'), g.first, g.sear, g.veg, g.dry, g.has('egg') && `Fry the ${g.n('egg')} in the same pan for 3 minutes, until the whites are set and the yolks are as firm as you like.`, `Toast the ${g.n('bread')}${g.all('butter', 'mustard', 'paste').length ? ` and spread with the ${and(g.all('butter', 'mustard', 'paste'))}` : ''}.`, `Pile everything on top${g.top}.`, g.finish] },
  { id: 'bowl', needs: h => h('raw') || h('grain') || h('leaf') || h('bean'), uses: { grain: 1, rice: 1, raw: 3, protein: 1, veg: 2, egg: 0, onion: 1, melt: 1, nut: 1, yogurt: 1, mustard: 1, sweet: 1, ...FINISH }, bonus: 1, cook: 12, course: 'Main',
    name: g => `${cap(g.thin)} ${g.has('grain') || g.has('rice') ? 'grain bowl' : 'salad'}`, art: () => art('grains', '#9cc25a', '#e0632f'),
    steps: g => [(g.sear || g.veg || g.first) && 'Heat a little of the oil in a skillet.', g.first, g.sear, g.veg, `Whisk the rest of the oil with ${and([...(g.all('acid', 'acid2').length ? [] : ['a splash of vinegar or lemon juice']), ...[...g.all('acid', 'acid2', 'yogurt', 'mustard', 'sweet'), ...g.spices].map(x => 'the ' + x), 'salt and pepper'])} for the dressing.`, `Toss the dressing with ${and([...g.all('grain', 'rice', 'raw', 'onion').map(x => 'the ' + x), (g.p || g.fast.length || g.slow.length) && 'everything from the pan'].filter(Boolean))}.`, g.all('melt', 'nut', 'herb').length && `Scatter with the ${and(g.all('melt', 'nut', 'herb'))}.`] },
  { id: 'crepes', needs: h => h('flour') && h('egg') && h('milk'), uses: { flour: 1, egg: 1, milk: 1, butter: 1, fruit: 2, sweet: 1, yogurt: 1, cream: 1, nut: 1 }, amounts: { egg: '2', milk: '1.25 cups', butter: '2 tbsp' }, bonus: 3, cook: 15, course: 'Breakfast', main: 'Baking', sweet: true,
    name: g => g.has('fruit') ? `Crêpes with ${g.n('fruit')}` : 'Thin crêpes', art: () => art('round', '#efc06a', '#c98a3a', '#c4213c'),
    steps: g => [`Whisk the ${g.n('flour')} and a pinch of salt with the ${g.n('egg')} and a little of the ${g.n('milk')} until smooth, then whisk in the rest.${g.has('butter') ? ` Melt the ${g.n('butter')} and stir it in.` : ''}`, 'Let the batter rest for 10 minutes while you get everything else ready.', 'Heat a skillet over medium heat and wipe it with a little of the oil. Pour in ¼ cup of batter and swirl until thin.', 'Cook for 1 to 2 minutes until the edges brown, then flip for 30 seconds. Repeat with the rest.', g.all('fruit', 'sweet', 'yogurt', 'cream', 'nut').length && `Fill with the ${and(g.all('fruit', 'sweet', 'yogurt', 'cream', 'nut'))} and fold.`] },
  { id: 'stirfry', needs: h => h.protein || h.veg, uses: { protein: 1, veg: 4, ...CORE, umami: 2, sweet: 1, ...TASTE, paste: 1, butter: 1, ...FINISH, nut: 1, rice: 1, grain: 1 }, bonus: 1.2, cook: 18, course: 'Main',
    name: g => `Skillet ${g.stars}`, art: () => art('stew', '#a8622c', '#e0a04a'),
    steps: g => [g.base('a large skillet over medium-high heat'), g.first, g.sear, g.veg, g.wet('Stir for 1 minute until everything is coated.'), g.all('rice', 'grain').length && `Spoon over the hot ${and(g.all('rice', 'grain'))}.`, g.finish] },
];

function pickFor(dish, known) {
  const used = [], left = { ...dish.uses };
  for (const k of known) {
    if (dish.skip?.includes(k.role)) continue;
    const slot = left[k.role] !== undefined ? k.role : PROTEIN.includes(k.role) ? 'protein' : VEG.includes(k.role) ? 'veg' : '';
    if (slot && left[slot] > 0) { left[slot]--; used.push(k); }
  }
  return used;
}

const style_ = (dish, style) => dish.sweet ? [] : STYLES[style];

function build(dish, used, style) {
  const all = (...roles) => used.filter(k => roles.includes(k.role)).map(k => k.name), has = r => all(r).length > 0, n = r => and(all(r));
  const p = used.find(k => PROTEIN.includes(k.role)), veg = used.filter(k => VEG.includes(k.role));
  const spices = [...all('spice', 'woody'), ...(style ? style_(dish, style).map(s => s.replace(/^[\d.]+ \S+ /, '').replace(/;.*/, '')) : [])].filter((x, i, a) => a.findIndex(y => tidy(y) === tidy(x)) === i);
  const extras = style ? style_(dish, style).filter(s => !used.some(k => tidy(s.replace(/;.*/, '')).includes(tidy(k.name)))) : [];
  const stars = and([p?.name, ...veg.map(v => v.name)].filter(Boolean).slice(0, 2)) || n('melt') || n('raw') || n('egg') || n('grain') || 'garlic and oil';
  const slow = veg.filter(v => v.role === 'hard').map(v => v.name), fast = veg.filter(v => v.role !== 'hard').map(v => v.name);
  const soft = [...all('onion')], sharp = [...all('garlic', 'ginger', 'chile')];
  const g = { p, slow, fast, stars, thin: stars.split(' and ').map(short).join(' and '), all, has, n,
    top: all('raw', 'melt', 'salsa', 'yogurt').length ? ` and top with the ${and(all('raw', 'melt', 'salsa', 'yogurt'))}` : '',
    season: [...spices, ...all('hot')].length ? `Add the ${and([...spices, ...all('hot')])}. ` : '',
    late: { shrimp: `Add the ${p?.name} for the last 3 minutes, until pink and just firm.`, fish: `Slip in the ${p?.name} for the last 6 to 8 minutes, until the flesh flakes and reaches 145°F.`, tinned: `Stir in the ${p?.name} at the end to warm.` }[p?.role],
    base: pan => `Heat the oil${has('butter') && dish.id !== 'toast' && dish.id !== 'pasta' ? ` and ${n('butter')}` : ''} in ${pan}. ` + (soft.length ? `Cook the ${and(soft)} for 5 minutes until soft. ` : '') + (sharp.length ? `Add the ${and(sharp)} for 1 minute.` : ''),
    sear: p && !(['soup', 'curry'].includes(dish.id) && ['shrimp', 'fish', 'tinned'].includes(p.role)) && SEAR[p.role](p.name),
    first: slow.length && `Add the ${and(slow)} with ¼ cup of water. Cover and cook for 10 to 12 minutes until tender, then uncover and let the water boil off.`,
    veg: fast.length && `Add the ${and(fast)} and cook for 4 to 5 minutes until just tender.`,
    dry: [...spices, ...all('hot')].length && `Stir in the ${and([...spices, ...all('hot')])}.`, spices,
    wet: then => { const w = [...all('sauce', 'coconut', 'cream', 'paste', 'umami', 'sweet', ...(dish.id === 'pasta' ? ['butter'] : []), 'hot'), ...spices]; return w.length ? `Stir in the ${and(w)}. ${then}` : /water/.test(then) ? then : ''; },
    finish: all('herb', 'acid', 'acid2', 'nut').length || (has('melt') && ['pasta', 'soup'].includes(dish.id)) ? `Finish with the ${and([...all('acid', 'acid2', 'herb', 'nut'), ...(['pasta', 'soup'].includes(dish.id) ? all('melt') : [])])}, then taste for salt.` : 'Taste for salt and pepper and serve.' };
  const steps = dish.steps(g).filter(Boolean).map(s => s.replace(/\s+/g, ' ').trim());
  const cutOf = k => k.role === 'rice' && dish.id !== 'friedrice' ? 'cooked' : k.cut;
  const line = k => [dish.amounts?.[k.role] || k.amount, k.name].filter(Boolean).join(' ') + (cutOf(k) ? `; ${cutOf(k)}` : '');
  const ingredients = [...used.map(line), ...extras.map(s => `${s}${s.includes(';') ? ',' : ';'} optional`), ...(used.some(k => k.role === 'oil') ? [] : ['2 tbsp olive oil']), 'salt and black pepper'];
  return { id: 'invented', title: dish.name(g), chef: 'My kitchen', cuisine: style || 'Home', course: dish.course, main: dish.main || MAIN[p?.role] || 'Vegetables', prep: Math.min(25, 6 + used.length * 2), cook: dish.cook, wait: 0, level: 1, serves: 2,
    about: 'Made up from what you have, so taste as you go.', art: dish.art(g), ingredients, steps };
}

// All the ideas these ingredients support, best use of them first.
export function ideas(list, style = '') {
  const { known, unknown } = understand(list), roles = new Set(known.map(k => k.role));
  const h = r => roles.has(r); h.protein = PROTEIN.some(h); h.veg = VEG.some(h); h.slow = h('hard');
  const found = DISHES.filter(d => d.needs(h)).map(d => ({ d, used: pickFor(d, known) })).filter(x => x.used.length)
    .map(x => ({ ...x, score: x.used.filter(k => k.role !== 'oil').length + x.d.bonus })).sort((a, b) => b.score - a.score);
  return { unknown, recipes: found.map(({ d, used }) => {
    const oil = known.find(k => k.role === 'oil'), mine = oil && !used.includes(oil) ? [...used, oil] : used;
    return { ...build(d, mine, STYLES[style] ? style : ''), unused: known.filter(k => !mine.includes(k) && k.role !== 'basic').map(k => k.name) };
  }) };
}
