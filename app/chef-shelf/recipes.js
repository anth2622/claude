// The built-in library. Each recipe is a home version, written for this app, of a dish the chef is
// known for. None of it is copied from their books, so keep it that way when you add more.
//
// # id | title | chef | cuisine | course | main ingredient | prep | cook | wait (minutes) | level 1-3 | serves | picture
// > one-line description
// - ingredient; note        (start with a number so servings can scale; end the note with "optional" if it is)
// * step
//
// Picture: kind, then food, pieces and garnish colours. Kinds are in art.js.
// Diets are worked out from the ingredients in kitchen.js.

export const CHEFS = {
  'Julia Child': 'American, taught French home cooking on television',
  'Jacques Pépin': 'French-born master of technique and thrift',
  'Marcella Hazan': 'Brought simple, exact Italian cooking to American kitchens',
  'Samin Nosrat': 'Iranian American teacher of salt, fat, acid and heat',
  'Madhur Jaffrey': 'Delhi-born actor and guide to Indian home cooking',
  'Yotam Ottolenghi': 'London chef of bright, vegetable-led Middle Eastern food',
  'J. Kenji López-Alt': 'Tests the science behind American comfort food',
  'Edna Lewis': 'Voice of seasonal Virginia and Southern cooking',
  'Leah Chase': 'New Orleans’ Queen of Creole Cuisine',
  'Rick Bayless': 'Chicago chef devoted to regional Mexican cooking',
  'Nobu Matsuhisa': 'Japanese chef with a Peruvian streak',
  'Maangchi': 'Korean home cook who taught the internet',
  'Gordon Ramsay': 'British chef of classic, high-heat cooking',
  'Ina Garten': 'The Barefoot Contessa, queen of easy entertaining',
  'Marcus Samuelsson': 'Ethiopian-born, Swedish-raised, cooking in Harlem',
  'Fuchsia Dunlop': 'English cook trained in Sichuan',
};

const TEXT = `
# boeuf-bourguignon | Boeuf bourguignon | Julia Child | French | Main | Beef | 40 | 190 | 0 | 3 | 6 | stew #6a2c1e #8f4a2c #e9c99a
> Beef braised in red wine until a spoon cuts it, with glazed onions and mushrooms added at the end.
- 6 oz thick-cut bacon; cut into batons
- 3 lb beef chuck; in 2-inch cubes, patted dry
- 1 carrot; sliced
- 1 onion; sliced
- 2 tbsp all-purpose flour
- 3 cups red wine; a dry Pinot Noir
- 2 cups beef stock
- 1 tbsp tomato paste
- 2 cloves garlic; crushed
- 1 tsp dried thyme
- 1 bay leaf
- 18 pearl onions; peeled
- 1 lb mushrooms; quartered
- 3 tbsp butter
- salt and black pepper
* Heat the oven to 325°F. Crisp the bacon in a heavy ovenproof pot, then lift it out and keep the fat.
* Brown the beef in the fat in batches, leaving space between pieces. Set it with the bacon.
* Soften the carrot and sliced onion in the same pot. Return the meat, sprinkle over the flour and stir for 3 minutes.
* Add the wine, stock, tomato paste, garlic, thyme and bay leaf. Bring to a simmer, cover and braise in the oven for 2½ to 3 hours, until fork-tender.
* Meanwhile, simmer the pearl onions in half the butter and a splash of stock for 35 minutes until glazed. Brown the mushrooms in the rest of the butter over high heat.
* Skim the fat from the sauce and simmer it until it coats a spoon. Fold in the onions and mushrooms, season and serve.

# coq-au-vin | Coq au vin | Julia Child | French | Main | Chicken | 30 | 75 | 0 | 2 | 4 | stew #5d2436 #b06a3a #f0ddb0
> Chicken simmered in red wine with bacon, mushrooms and little onions.
- 4 oz thick-cut bacon; cut into batons
- 3 lb chicken thighs and drumsticks; patted dry
- 12 pearl onions; peeled
- 0.5 lb mushrooms; quartered
- 2 cloves garlic; crushed
- 1 tbsp tomato paste
- 3 cups red wine
- 1 cup chicken stock
- 1 bay leaf
- 3 sprigs thyme
- 2 tbsp butter; softened
- 2 tbsp all-purpose flour
- salt and black pepper
* Crisp the bacon in a wide heavy pot. Lift it out, leaving the fat.
* Season the chicken and brown it well on all sides, about 10 minutes. Set aside.
* Brown the onions and mushrooms in the pot, then set them with the bacon.
* Stir in the garlic and tomato paste for 1 minute. Return the chicken, add the wine, stock, bay leaf and thyme, and simmer covered for 30 minutes, until the chicken reaches 175°F.
* Lift out the chicken. Mash the butter and flour together, whisk into the bubbling sauce and simmer until glossy.
* Return everything to the pot, warm through for 5 minutes and season.

# french-onion-soup | French onion soup | Julia Child | French | Soup | Vegetables | 20 | 100 | 0 | 2 | 4 | soup #8a4b1f #f0c96a #fff0c2
> Onions cooked slowly to deep brown, then topped with toast and melted Gruyère.
- 2 lb yellow onions; thinly sliced
- 3 tbsp butter
- 1 tbsp olive oil
- 1 tsp salt
- 0.5 tsp sugar
- 2 tbsp all-purpose flour
- 6 cups beef stock; hot
- 0.5 cup dry white wine
- 1 bay leaf
- 8 slices baguette; toasted hard
- 6 oz Gruyère cheese; grated
- black pepper
* Melt the butter with the oil in a heavy pot. Add the onions, cover and cook on low for 15 minutes.
* Uncover, stir in the salt and sugar, and cook over medium heat for 40 minutes, stirring often, until deeply golden.
* Stir in the flour for 3 minutes. Add the hot stock, wine and bay leaf and simmer partly covered for 35 minutes. Season.
* Ladle into ovenproof bowls, float the toasts on top and cover with cheese.
* Broil for 2 to 4 minutes until bubbling and browned.

# chocolate-almond-cake | Chocolate almond cake | Julia Child | French | Dessert | Sweets | 35 | 25 | 60 | 2 | 8 | cake #3a1d14 #2a120c #f4e3c4
> The Reine de Saba: a small, rich cake left slightly soft in the middle.
- 4 oz dark chocolate; chopped
- 2 tbsp strong coffee
- 0.5 cup butter; softened
- 0.67 cup sugar
- 3 eggs; separated
- 0.33 cup almond flour
- 0.25 tsp almond extract
- 0.5 cup cake flour
- 1 pinch salt
- 2 oz dark chocolate; for the glaze
- 3 tbsp butter; for the glaze
* Heat the oven to 350°F. Butter and flour an 8-inch round pan. Melt the 4 oz of chocolate with the coffee.
* Beat the butter and sugar until pale, then beat in the yolks. Stir in the chocolate, almond flour and almond extract.
* Whip the whites with the salt to stiff peaks. Fold them into the batter in turns with the cake flour.
* Bake for 22 to 25 minutes, until the edge is set and the middle still moves slightly. Cool completely.
* Melt the glaze chocolate with its butter, let it thicken and spread over the cake.

# french-omelette | Classic French omelette | Jacques Pépin | French | Breakfast | Eggs and cheese | 5 | 3 | 0 | 2 | 1 | slab #f6cf4d #ffe28a #4d8a3a
> Pale, smooth outside and creamy inside. Three minutes, all in the wrist.
- 3 eggs
- 1 tbsp butter
- 1 tbsp chives; finely chopped
- salt and black pepper
* Beat the eggs with the herbs, salt and pepper until no streaks of white remain.
* Melt the butter in an 8-inch nonstick pan over medium-high heat until the foam settles.
* Pour in the eggs. Shake the pan while stirring fast with the flat of a fork, so the curds stay tiny.
* While the top is still moist, stop stirring and tilt the pan. Fold the near edge over, then the far lip.
* Roll it seam-side down onto a plate and rub with a little butter.

# crispy-chicken-thighs | Crispy chicken thighs with mushrooms | Jacques Pépin | French | Main | Chicken | 15 | 35 | 0 | 1 | 4 | pieces #d8964a #b9702c #5b8f3c
> Thighs cooked skin-side down in their own fat, with a quick mushroom pan sauce.
- 8 bone-in chicken thighs; skin on
- 1 onion; chopped
- 8 oz mushrooms; diced
- 3 cloves garlic; chopped
- 0.33 cup dry white wine
- 1 tbsp chives; chopped
- salt and black pepper
* Trim the skin and cut ½ inch deep along each side of the bone so the thighs cook evenly. Season.
* Lay them skin-side down in a cold large nonstick skillet. Cook over high heat for 2 minutes, then cover and cook on medium for 18 to 20 minutes without turning, until the skin is crisp and the meat reaches 175°F.
* Keep the thighs warm, skin up. Pour off all but 2 tablespoons of fat.
* Sauté the onion, mushrooms and garlic for 5 minutes. Add the wine and scrape up the browned bits until syrupy.
* Spoon the sauce onto plates, set the chicken on top and scatter with chives.

# cheese-souffle | Easy cheese soufflé | Jacques Pépin | French | Main | Eggs and cheese | 15 | 40 | 0 | 2 | 4 | round #e8b04a #f7d580 #4d8a3a
> His mother’s shortcut: whole eggs, no whipping, and it still rises.
- 6 tbsp butter
- 6 tbsp all-purpose flour
- 2 cups whole milk; cold
- 5 eggs
- 6 oz Gruyère cheese; grated
- 3 tbsp chives; chopped
- salt and black pepper
* Heat the oven to 400°F and butter a 6-cup gratin dish.
* Melt the butter in a saucepan, whisk in the flour and cook for 10 seconds. Add the milk all at once and whisk until it boils and thickens.
* Take it off the heat, season and let it cool for 10 minutes.
* Beat the eggs well and stir them into the sauce with the cheese and chives.
* Pour into the dish and bake for 30 to 40 minutes, until puffed and browned. Serve at once.

# apple-galette | Free-form apple galette | Jacques Pépin | French | Dessert | Sweets | 25 | 65 | 0 | 2 | 6 | pie #d99a45 #f3d58c #b8472a
> A rustic tart with crisp pastry and no pan to line.
- 1.5 cups all-purpose flour
- 0.25 tsp salt
- 10 tbsp cold butter; in small pieces
- 0.33 cup ice water
- 4 apples; Golden Delicious, peeled and sliced
- 3 tbsp sugar
- 0.5 tsp ground cinnamon
- 1 tbsp butter; to dot on top
- 2 tbsp apricot jam; warmed
* Heat the oven to 400°F. Pulse the flour, salt and cold butter for 5 seconds, so the butter stays in visible bits.
* Add the ice water and pulse just until it gathers. Roll into a rough 14-inch round and set on a lined baking sheet.
* Arrange the apples in the middle, leaving a 2-inch border. Sprinkle with the sugar and cinnamon and dot with butter.
* Fold the border up over the fruit.
* Bake for 60 to 65 minutes until the crust is deep brown. Brush the apples with the warm jam.

# tomato-butter-sauce | Tomato sauce with onion and butter | Marcella Hazan | Italian | Main | Pasta and rice | 5 | 45 | 0 | 1 | 4 | noodles #e2512e #f0c55c #3f8a3f
> Three ingredients and 45 minutes. The onion comes out before serving.
- 28 oz canned whole tomatoes; San Marzano if you can
- 5 tbsp butter
- 1 onion; peeled and halved
- 1 lb spaghetti
- 2 oz Parmesan cheese; grated, optional
- salt
* Put the tomatoes with their juice, the butter, the onion halves and a good pinch of salt in a saucepan.
* Simmer uncovered on low for 45 minutes, stirring now and then and crushing the tomatoes against the side.
* When the fat floats free of the tomato, taste for salt and lift out the onion.
* Boil the spaghetti in salted water, drain and toss with the sauce. Serve with Parmesan.

# bolognese | Bolognese meat sauce | Marcella Hazan | Italian | Main | Beef | 20 | 240 | 0 | 2 | 6 | noodles #b5472a #f0cf7a #7a2d1a
> Milk first, then wine, then tomatoes, at the gentlest simmer you can manage.
- 1 tbsp vegetable oil
- 4 tbsp butter
- 0.5 cup onion; chopped
- 0.67 cup celery; chopped
- 0.67 cup carrot; chopped
- 0.75 lb ground beef chuck
- 1 cup whole milk
- 1 pinch grated nutmeg
- 1 cup dry white wine
- 1.5 cups canned whole tomatoes; chopped, with juice
- 1.25 lb tagliatelle
- 2 oz Parmesan cheese; grated
- salt and black pepper
* Cook the onion in the oil and 3 tablespoons of the butter until translucent. Add the celery and carrot for 2 minutes.
* Add the beef and a large pinch of salt. Crumble and cook just until it loses its raw color.
* Add the milk and simmer until it has bubbled away completely. Stir in the nutmeg.
* Add the wine and simmer until it evaporates. Stir in the tomatoes.
* Turn the heat as low as it goes, so a bubble breaks only now and then. Cook uncovered for 3 hours or more, adding ½ cup of water whenever it sticks.
* Toss with the cooked tagliatelle and the last tablespoon of butter. Serve with Parmesan.

# lemon-roast-chicken | Roast chicken with two lemons | Marcella Hazan | Italian | Main | Chicken | 15 | 80 | 0 | 1 | 4 | pieces #e0a24e #c47a30 #f4d742
> No butter, no oil, no basting. The lemons inside do everything.
- 1 whole chicken; 3 to 4 lb
- 2 small lemons
- salt and black pepper
* Heat the oven to 350°F. Pat the chicken very dry and rub it inside and out with salt and pepper.
* Roll the lemons on the counter to soften them, then prick each one at least 20 times.
* Put both lemons in the cavity. Close the opening with toothpicks, but not airtight.
* Roast breast-side down for 30 minutes. Turn breast-side up and roast 30 minutes more.
* Raise the oven to 400°F and roast for about 20 minutes, until the thickest part of the thigh reaches 165°F.
* Carve and spoon over the lemony juices.

# minestrone | Slow vegetable minestrone | Marcella Hazan | Italian | Soup | Vegetables | 40 | 180 | 0 | 1 | 8 | soup #b9742f #5f9a3f #e2512e
> Vegetables added one at a time until they turn mellow and thick.
- 0.33 cup olive oil
- 3 tbsp butter
- 1 cup onion; thinly sliced
- 1 cup carrot; diced
- 1 cup celery; diced
- 2 cups potatoes; peeled and diced
- 2 cups zucchini; diced
- 1 cup green beans; diced
- 3 cups savoy cabbage; shredded
- 6 cups vegetable stock
- 0.67 cup canned whole tomatoes; with juice
- 1.5 cups cooked cannellini beans
- 2 oz Parmesan cheese; grated
- salt
* Soften the onion in the oil and butter in a large pot until pale gold.
* Add the carrot, celery, potatoes, zucchini and green beans one after another, giving each 2 to 3 minutes before the next.
* Stir in the cabbage for 5 minutes. Add the stock, tomatoes and a pinch of salt.
* Cover and cook at a slow simmer for 2½ hours. Add water if it gets too thick.
* Add the beans for the last 15 minutes. Stir in the Parmesan and season.

# buttermilk-chicken | Buttermilk roast chicken | Samin Nosrat | American | Main | Chicken | 15 | 60 | 1440 | 1 | 4 | pieces #b8682c #8e451b #f6efe0
> A day in salted buttermilk makes the meat tender and the skin dark brown.
- 1 whole chicken; about 4 lb
- 2 cups buttermilk
- 2 tbsp kosher salt; Diamond Crystal, or half as much fine salt
* The day before, season the chicken with a little salt and let it sit for 30 minutes.
* Dissolve the 2 tablespoons of salt in the buttermilk. Seal it in a bag with the chicken and refrigerate for 24 hours, turning once or twice.
* Take the chicken out an hour before cooking. Heat the oven to 425°F.
* Scrape off the excess buttermilk, tie the legs and set the bird in a skillet.
* Roast at the back of the oven for 20 minutes. Lower to 400°F and roast 40 minutes more, turning the pan once, until the thigh reaches 165°F.
* Rest for 10 minutes and carve.

# cacio-e-pepe | Cacio e pepe | Samin Nosrat | Italian | Main | Pasta and rice | 5 | 15 | 0 | 2 | 4 | noodles #f3dc9a #e6c56f #3b332b
> Pecorino, black pepper and starchy water shaken into a glossy sauce.
- 1 lb spaghetti
- 2 tbsp olive oil
- 1 tbsp black peppercorns; coarsely crushed
- 4 oz Pecorino Romano cheese; very finely grated
- salt
* Boil the spaghetti in well-salted water until just short of al dente. Save 2 cups of the water.
* Meanwhile, sizzle the pepper in the oil in a large pan for 20 seconds. Add ¾ cup of pasta water and let it bubble.
* Add the drained pasta and toss. Take the pan off the heat.
* Shower in most of the Pecorino while tossing hard, adding pasta water until the sauce is creamy.
* Top with the last of the cheese and more pepper.

# ligurian-focaccia | Ligurian focaccia | Samin Nosrat | Italian | Side | Baking | 30 | 30 | 900 | 2 | 12 | slab #e3ad55 #c98634 #5b7f3a
> An overnight dough dimpled with brine, so it bakes up salty and crisp.
- 2.5 cups lukewarm water
- 0.5 tsp active dry yeast
- 2.5 tsp honey
- 5.33 cups all-purpose flour
- 2 tbsp kosher salt
- 0.25 cup olive oil; plus more for the pan and to finish
- 1.5 tsp kosher salt; for the brine
- 0.33 cup lukewarm water; for the brine
- 1 tsp flaky salt
* Stir the yeast and honey into the water. Mix in the flour, 2 tablespoons of salt and the oil until no dry patches remain.
* Cover and leave at room temperature for 12 to 14 hours, until doubled.
* Oil an 18-by-13-inch rimmed baking sheet well. Stretch the dough to the edges, waiting 5 minutes if it springs back.
* Press deep dimples all over with your fingertips. Stir the brine together, pour it over and let the dough rise for 45 minutes, until bubbly.
* Bake at 450°F for 25 to 30 minutes, until golden brown underneath. Brush with plenty of oil and sprinkle with flaky salt.

# persian-rice | Persian-ish rice with tahdig | Samin Nosrat | Persian | Side | Pasta and rice | 15 | 50 | 0 | 3 | 6 | round #e9b440 #f8dc8a #d08a25
> Fluffy rice turned out under its own golden crust.
- 2 cups basmati rice
- 3 tbsp plain yogurt
- 3 tbsp butter
- 3 tbsp vegetable oil
- 1 pinch saffron; ground and steeped in 1 tbsp hot water, optional
- salt
* Rinse the rice in several changes of water until it runs clear. Soak it for 10 minutes in salted water.
* Boil it in a large pot of heavily salted water for 6 to 8 minutes, until the outside is soft and the center firm. Drain and rinse with cold water.
* Mix 1 cup of the rice with the yogurt and saffron.
* Heat the oil and butter in a 10-inch nonstick skillet. Spread in the yogurt rice, then mound the rest on top and poke 5 or 6 holes to the bottom.
* Cook over medium heat for 15 to 20 minutes, turning the pan, until the edge is golden. Cover loosely with a towel-wrapped lid and cook on low for 15 minutes more.
* Loosen the edge, set a plate on top and flip with confidence.

# chana-masala | Sour chickpeas | Madhur Jaffrey | Indian | Main | Beans and lentils | 20 | 45 | 0 | 1 | 4 | stew #b5662a #e3b765 #4c8f3c
> Khatte chhole: chickpeas in a dark, tangy onion and tomato sauce.
- 3 tbsp vegetable oil
- 2 onions; finely chopped
- 1 cup canned chopped tomatoes
- 1 tbsp ground coriander
- 1 tbsp ground cumin
- 0.5 tsp ground turmeric
- 0.25 tsp cayenne pepper
- 30 oz canned chickpeas; drained
- 1 tbsp ginger; finely grated
- 1 green chile; finely chopped
- 3 tbsp lemon juice
- 2 tsp garam masala
- 1 tsp salt
* Mix 2 tablespoons of the onion with the chile, ginger and lemon juice. Set aside.
* Fry the rest of the onion in the oil for 10 minutes until reddish brown.
* Add the tomatoes and cook down until the oil separates. Stir in the coriander, cumin, turmeric and cayenne for 1 minute.
* Add the chickpeas, salt and 1½ cups of water. Cover and simmer for 20 minutes.
* Stir in the garam masala and the sour onion mixture. Heat through and serve.

# rogan-josh | Red lamb stew | Madhur Jaffrey | Indian | Main | Lamb | 25 | 90 | 0 | 2 | 4 | stew #a5301c #7c3a22 #f3ead8
> Rogan josh: lamb in whole spices, paprika and yogurt.
- 2 inches ginger; chopped
- 8 cloves garlic; peeled
- 2 lb boneless lamb shoulder; in 1-inch cubes
- 5 tbsp vegetable oil
- 10 cardamom pods
- 2 bay leaves
- 6 whole cloves
- 1 cinnamon stick
- 2 onions; finely chopped
- 1 tsp ground coriander
- 2 tsp ground cumin
- 4 tsp paprika
- 0.5 tsp cayenne pepper
- 6 tbsp plain yogurt
- 0.25 tsp garam masala
- 1.25 tsp salt
* Blend the ginger and garlic to a paste with 4 tablespoons of water.
* Brown the lamb in the oil in batches and set aside.
* Fry the cardamom, bay, cloves and cinnamon in the same oil for a few seconds. Add the onions and cook for 5 minutes until brown.
* Add the ginger paste for 30 seconds, then the coriander, cumin, paprika, cayenne and salt.
* Return the lamb. Stir in the yogurt a spoonful at a time so it doesn’t split.
* Add 1 cup of water, cover and simmer for about 1 hour until tender. Boil off extra liquid, then dust with garam masala.

# lemony-chicken | Lemony chicken with cilantro | Madhur Jaffrey | Indian | Main | Chicken | 20 | 40 | 0 | 1 | 4 | stew #c9a53c #dcb872 #3f8a3f
> A whole bunch of cilantro and a sharp lemon finish.
- 2 inches ginger; chopped
- 6 cloves garlic; finely chopped
- 5 tbsp vegetable oil
- 2.5 lb chicken thighs and drumsticks; skinned
- 4 cups cilantro; finely chopped
- 1 green chile; finely chopped
- 0.25 tsp cayenne pepper
- 2 tsp ground cumin
- 1 tsp ground coriander
- 0.5 tsp ground turmeric
- 2 tbsp lemon juice
- 1 tsp salt
* Blend the ginger with 4 tablespoons of water.
* Brown the chicken in the oil in batches. Set aside.
* Fry the garlic until pale brown. Add the ginger paste and stir for 1 minute.
* Add the cilantro, chile, cayenne, cumin, coriander, turmeric and salt for 1 minute.
* Return the chicken with ⅔ cup of water and the lemon juice. Cover and simmer for 25 to 30 minutes, turning once, until it reaches 175°F.

# aloo-gobi | Cauliflower with potatoes | Madhur Jaffrey | Indian | Side | Vegetables | 20 | 30 | 0 | 1 | 4 | stew #e0b53c #f5ecd0 #4c8f3c
> Aloo gobi: dry-fried with cumin until browned at the edges.
- 0.5 lb potatoes; boiled, cooled and diced
- 1 cauliflower; in small florets
- 5 tbsp vegetable oil
- 1 tsp cumin seeds
- 1 tsp ground cumin
- 0.5 tsp ground coriander
- 0.25 tsp ground turmeric
- 0.25 tsp cayenne pepper
- 1 green chile; finely chopped
- 1 tsp salt
* Soak the florets in water for 10 minutes, then drain and dry well.
* Sizzle the cumin seeds in the oil for a few seconds. Add the cauliflower and stir for 2 minutes until it browns in spots.
* Cover and cook on low for 4 to 6 minutes, until nearly tender.
* Add the potatoes, ground cumin, coriander, turmeric, cayenne, chile and salt. Stir gently for 3 minutes until hot.

# shakshuka | Shakshuka with peppers | Yotam Ottolenghi | Middle Eastern | Breakfast | Eggs and cheese | 15 | 35 | 0 | 1 | 4 | eggs #d2452a #ffffff #3f8a3f
> Eggs poached in a sweet, smoky pan of peppers and tomatoes.
- 0.5 tsp cumin seeds
- 0.5 cup olive oil
- 2 onions; sliced
- 2 red bell peppers; in strips
- 2 yellow bell peppers; in strips
- 2 tsp sugar
- 2 bay leaves
- 4 sprigs thyme; leaves picked
- 28 oz canned chopped tomatoes
- 0.25 tsp cayenne pepper
- 8 eggs
- 0.5 cup cilantro; chopped
- salt and black pepper
* Toast the cumin seeds in a large dry pan for 2 minutes. Add the oil and onions and cook for 5 minutes.
* Add the peppers, sugar, bay and thyme and cook on high for 5 to 10 minutes until colored.
* Add the tomatoes and cayenne. Simmer for 15 minutes, adding water to keep it saucy. Season and remove the bay leaves.
* Make 8 gaps, break in the eggs and season them.
* Cover and cook on low for 10 to 12 minutes, until the whites are set. Scatter with cilantro.

# eggplant-pomegranate | Roasted eggplant with yogurt and pomegranate | Yotam Ottolenghi | Middle Eastern | Starter | Vegetables | 20 | 40 | 0 | 1 | 4 | pieces #7b4a2a #4c2440 #c4213c
> Scored, roasted until custardy and served under a cool, garlicky sauce.
- 2 large eggplants; halved lengthwise, stalks on
- 0.33 cup olive oil
- 1.5 tsp thyme leaves
- 1 pomegranate; seeds only
- 1 tsp za’atar
- 0.5 cup buttermilk
- 0.5 cup Greek yogurt
- 1 clove garlic; crushed
- salt and black pepper
* Heat the oven to 400°F. Score the cut faces in a deep diamond pattern without piercing the skin.
* Brush with the oil until it is all absorbed. Season and sprinkle with thyme.
* Roast cut-side up for 35 to 40 minutes until soft and browned. Let them cool.
* Whisk the buttermilk, yogurt, garlic, a little oil and a pinch of salt.
* Spoon the sauce over the eggplant and finish with za’atar and pomegranate seeds.

# mejadra | Mejadra | Yotam Ottolenghi | Middle Eastern | Main | Beans and lentils | 20 | 60 | 0 | 2 | 4 | grains #b98a4a #7a4420 #4c3018
> Lentils and spiced rice under a heap of crisp fried onions.
- 1.25 cups green or brown lentils
- 4 onions; thinly sliced
- 3 tbsp all-purpose flour
- 1 cup vegetable oil; for frying
- 2 tsp cumin seeds
- 1.5 tbsp coriander seeds
- 1 cup basmati rice
- 2 tbsp olive oil
- 0.5 tsp ground turmeric
- 1.5 tsp ground allspice
- 1.5 tsp ground cinnamon
- 1 tsp sugar
- salt and black pepper
* Boil the lentils for 12 to 15 minutes, until softened but with some bite. Drain.
* Toss the onions with the flour and 1 teaspoon of salt. Fry in batches in the hot oil for 5 to 7 minutes until brown and crisp. Drain on paper.
* Wipe out the pan and toast the cumin and coriander seeds for 1 minute. Add the rice, olive oil, turmeric, allspice, cinnamon, sugar and seasoning and stir to coat.
* Add the lentils and 1½ cups of water. Boil, cover and simmer on very low for 15 minutes.
* Rest off the heat for 10 minutes with a towel under the lid. Fold in half the onions and pile on the rest.

# zaatar-chicken | Roast chicken with sumac, za’atar and lemon | Yotam Ottolenghi | Middle Eastern | Main | Chicken | 15 | 45 | 240 | 1 | 4 | pieces #c98a3e #a0482c #f4d742
> Marinated with sliced onions and lemon, then finished with buttery pine nuts.
- 3 lb bone-in chicken pieces
- 2 red onions; thinly sliced
- 2 cloves garlic; crushed
- 4 tbsp olive oil
- 1.5 tsp ground allspice
- 1 tsp ground cinnamon
- 1 tbsp sumac
- 1 lemon; thinly sliced
- 0.75 cup chicken stock
- 1.5 tsp salt
- 2 tbsp za’atar
- 1.5 tbsp butter
- 0.33 cup pine nuts
- 0.25 cup parsley; chopped
* Mix the chicken with the onions, garlic, oil, allspice, cinnamon, sumac, lemon, stock and salt. Refrigerate for 4 hours or overnight.
* Heat the oven to 400°F. Spread everything on a large rimmed sheet, skin up, and sprinkle with za’atar.
* Roast for 35 to 45 minutes, until browned and at least 165°F in the thickest part.
* Fry the pine nuts in the butter until golden.
* Scatter the nuts and parsley over the chicken.

# smash-burgers | Smashed burgers | J. Kenji López-Alt | American | Main | Beef | 10 | 5 | 0 | 1 | 2 | burger #6d3a1f #f5b72e #6aa343
> Pressed hard onto a very hot pan for a lacy brown crust.
- 0.5 lb ground beef chuck; in 4 loose balls
- 2 slices American cheese
- 2 soft burger buns; toasted
- 1 tbsp mayonnaise
- 1 tsp ketchup
- 1 dill pickle; sliced
- 0.25 onion; thinly sliced
- salt and black pepper
* Stir the mayonnaise and ketchup together and spread on the buns. Add the pickles and onion.
* Heat a stainless or cast iron pan over high heat for 3 minutes, until it just smokes.
* Add the beef balls and smash them flat with a stiff spatula, leaning on it for 10 seconds. Season generously.
* Cook for about 1½ minutes, until the tops turn gray and the edges are brown. Scrape them up with every bit of crust.
* Flip, add the cheese to two patties and stack the others on top. Cook until the beef reaches 160°F, then put them in the buns.

# crispy-potatoes | The crispiest roast potatoes | J. Kenji López-Alt | American | Side | Vegetables | 15 | 70 | 0 | 1 | 6 | pieces #e6a93e #c67f24 #4d7f3a
> Baking soda in the water roughs up the edges, which turn to crackling.
- 4 lb russet potatoes; peeled, in large chunks
- 0.5 tsp baking soda
- 5 tbsp olive oil
- 1 tbsp rosemary; finely chopped
- 3 cloves garlic; minced
- 0.25 cup parsley; chopped
- 2 tbsp kosher salt; for the water
- salt and black pepper
* Heat the oven to 450°F, or 400°F with convection. Boil 2 quarts of water with the salt and baking soda.
* Simmer the potatoes for about 10 minutes, until a knife meets little resistance.
* Warm the oil, rosemary and garlic until the garlic just turns gold. Strain, keeping both the oil and the bits.
* Drain the potatoes, let them steam dry for 30 seconds, then toss roughly with the oil until they look coated in mash.
* Roast for 20 minutes without touching. Turn and roast for 30 to 40 minutes more until deep brown. Toss with the garlic bits and parsley.

# pan-pizza | No-knead pan pizza | J. Kenji López-Alt | American | Main | Baking | 20 | 20 | 720 | 2 | 4 | pizza #d9472b #f8e3a4 #3f8a3f
> An overnight dough that rises right in the skillet.
- 2.75 cups bread flour
- 2 tsp kosher salt
- 0.5 tsp instant yeast
- 1.25 cups water
- 2 tbsp olive oil; plus more for the pans
- 1 cup canned tomato sauce
- 10 oz low-moisture mozzarella cheese; grated
- 0.25 cup basil leaves
* Stir the flour, salt, yeast, water and oil until no dry flour is left. Cover and leave for 8 to 12 hours.
* Halve the dough. Put each half in a well-oiled 10-inch cast iron skillet, turn to coat and let rise for 2 hours.
* Heat the oven to 550°F, or as hot as it goes. Press the dough to the edges and pop the big bubbles.
* Spread on the sauce and take the cheese right to the edge.
* Bake for 12 to 15 minutes until browned and bubbling. If the base is pale, crisp it on the stove for a minute or two.

# halal-cart-chicken | Halal cart-style chicken and rice | J. Kenji López-Alt | American | Main | Chicken | 25 | 35 | 60 | 2 | 6 | grains #edb63a #a8602c #ffffff
> The New York street plate: lemony chicken, yellow rice, white sauce.
- 2 lb boneless chicken thighs; skinless
- 3 tbsp lemon juice
- 1 tbsp oregano; chopped
- 0.5 tsp ground coriander
- 3 cloves garlic; chopped
- 0.25 cup olive oil
- 2 tbsp butter
- 0.5 tsp ground turmeric
- 0.25 tsp ground cumin
- 1.5 cups basmati rice
- 2.5 cups chicken stock
- 0.5 cup mayonnaise
- 0.5 cup Greek yogurt
- 1 tbsp sugar
- 2 tbsp white vinegar
- 1 head iceberg lettuce; shredded
- 1 tomato; in wedges
- salt and black pepper
* Blend 2 tablespoons of the lemon juice with the oregano, coriander, garlic, oil, salt and pepper. Coat the chicken in half of it and refrigerate for 1 hour.
* Whisk the mayonnaise, yogurt, sugar, vinegar and the last of the lemon juice with plenty of pepper for the white sauce.
* Sear the chicken for about 6 minutes a side until it reaches 165°F. Chop it and toss with the rest of the marinade, simmering for 1 minute.
* Melt the butter with the turmeric and cumin, toast the rice in it for 4 minutes, then add the stock. Cover and simmer for 15 minutes. Rest for 10.
* Serve the chicken over the rice with lettuce, tomato and the white sauce.

# buttermilk-biscuits | Buttermilk biscuits | Edna Lewis | Southern | Breakfast | Baking | 15 | 14 | 0 | 1 | 6 | rounds #e8b863 #f9e2ac #c98a3a
> Tall and tender, with a light hand and a very hot oven.
- 3 cups all-purpose flour
- 4 tsp baking powder
- 0.5 tsp baking soda
- 1.5 tsp salt
- 0.67 cup cold lard or butter; in pieces
- 1.25 cups cold buttermilk
- 2 tbsp butter; melted
* Heat the oven to 450°F. Whisk the flour, baking powder, baking soda and salt.
* Rub in the fat quickly until the pieces are the size of peas.
* Pour in the buttermilk and stir only until a sticky dough forms.
* Turn out, knead gently 8 to 10 times and roll ¾ inch thick. Prick with a fork and stamp out rounds without twisting.
* Bake for 12 to 14 minutes until golden. Brush with melted butter.

# pan-fried-chicken | Virginia pan-fried chicken | Edna Lewis | Southern | Main | Chicken | 25 | 40 | 720 | 3 | 4 | pieces #c77f2e #9e5519 #f3d28a
> Rested in buttermilk and fried slowly in butter-rich fat flavored with ham.
- 1 whole chicken; cut into 8 pieces
- 4 cups buttermilk
- 2 tbsp kosher salt
- 1 lb lard or vegetable shortening
- 0.5 cup butter
- 1 slice country ham; in strips
- 1 cup all-purpose flour
- 2 tbsp cornstarch
- 1 tsp black pepper
* Dissolve the salt in the buttermilk, add the chicken and refrigerate for 8 to 12 hours.
* Melt the lard, butter and ham over low heat for 30 minutes, skimming. Lift out the ham and heat the fat to 335°F.
* Drain the chicken on a rack. Mix the flour, cornstarch and pepper and coat each piece, patting off the excess.
* Fry skin-side down without crowding for 8 to 10 minutes a side, until deep gold and 165°F in the breast, 175°F in the thigh.
* Drain well on crumpled paper towels. It is good hot, warm or cold.

# shrimp-grits | Shrimp and grits | Edna Lewis | Southern | Breakfast | Seafood | 20 | 50 | 0 | 2 | 4 | shrimp #f6e7b8 #ee7f52 #4d8a3a
> Slow stone-ground grits under quickly sautéed buttery shrimp.
- 1 cup stone-ground grits
- 2 cups whole milk
- 2 cups water
- 0.25 cup heavy cream
- 6 tbsp butter
- 1 lb large shrimp; peeled and deveined
- 1 clove garlic; minced
- 0.25 tsp cayenne pepper
- 1 tbsp lemon juice
- 1 tbsp parsley; chopped
- salt and black pepper
* Bring the milk and water to a simmer. Skim any chaff from the grits, then whisk them in.
* Cook on low for 40 to 50 minutes, stirring often, until thick and tender. Stir in the cream, 2 tablespoons of the butter and salt.
* Melt the rest of the butter in a skillet. Add the garlic, shrimp, cayenne and salt and cook for 3 to 4 minutes until pink and just firm.
* Finish with lemon juice and parsley. Spoon over the grits.

# peach-cobbler | Deep-dish peach cobbler | Edna Lewis | Southern | Dessert | Sweets | 35 | 50 | 30 | 2 | 8 | pie #e58a34 #f6cf7a #c8562a
> Ripe summer peaches under a flaky lattice, with nutmeg and butter.
- 2.5 cups all-purpose flour
- 1 cup cold butter; in small pieces
- 0.5 tsp salt
- 0.33 cup ice water
- 8 cups ripe peaches; peeled and sliced
- 0.75 cup sugar
- 0.25 tsp grated nutmeg
- 4 tbsp butter; thinly sliced, for the filling
* Rub the cold butter into the flour and salt, add the ice water and gather into a dough. Chill for 30 minutes.
* Heat the oven to 425°F. Roll out two thirds of the dough and line an 8-inch square deep dish.
* Toss the peaches with the sugar and nutmeg, pile them in and lay the sliced butter on top.
* Roll out the rest, cut into strips and weave a lattice over the fruit.
* Bake for 10 minutes, lower to 375°F and bake for 40 minutes more, until brown and bubbling.

# gumbo-zherbes | Gumbo z’herbes | Leah Chase | Creole | Main | Vegetables | 45 | 120 | 0 | 3 | 10 | stew #3c5a26 #8a3f24 #f1e7cf
> The Holy Thursday green gumbo, with an odd number of greens for luck.
- 1 bunch collard greens; washed
- 1 bunch mustard greens; washed
- 1 bunch turnip greens; washed
- 1 bunch spinach; washed
- 0.5 green cabbage; chopped
- 2 onions; chopped
- 4 cloves garlic; chopped
- 1 lb smoked sausage; sliced
- 1 lb smoked ham; diced
- 1 lb beef stew meat; in small cubes
- 0.5 lb hot sausage; such as chaurice, crumbled
- 0.33 cup all-purpose flour
- 1 tsp dried thyme
- 0.5 tsp cayenne pepper
- 1 tbsp filé powder
- 6 cups cooked white rice
- salt
* Put all the greens, the cabbage, onions and garlic in a very large pot. Cover with water, boil and simmer for 30 minutes. Strain, saving the liquid, and purée the greens.
* Simmer the smoked sausage, ham and beef in 2 cups of the liquid for 15 minutes.
* Cook the hot sausage in a skillet until done. Set it aside and keep the fat.
* Stir the flour into the fat over medium heat for 5 minutes to make a light roux. Stir it into the meats.
* Add the greens, thyme, cayenne, hot sausage and enough of the liquid to make a thick soup. Simmer for about 1 hour, until the beef is tender.
* Take it off the heat, stir in the filé and serve over rice.

# creole-gumbo | Creole gumbo | Leah Chase | Creole | Main | Seafood | 40 | 90 | 0 | 3 | 8 | stew #5b3218 #d9713f #5b8f3c
> Crab, shrimp, sausage and chicken in one dark, generous pot.
- 4 hard-shell crabs; cleaned and halved
- 0.5 lb smoked sausage; sliced
- 0.5 lb hot sausage; sliced
- 0.5 lb beef stew meat; in small cubes
- 0.5 lb smoked ham; diced
- 0.25 cup vegetable oil
- 0.25 cup all-purpose flour
- 1 cup onion; chopped
- 3 quarts water
- 6 chicken wings; split
- 1 lb shrimp; peeled and deveined
- 1 tbsp paprika
- 3 cloves garlic; chopped
- 1 tsp dried thyme
- 0.25 cup parsley; chopped
- 1 tbsp filé powder
- 5 cups cooked white rice
- salt
* Cook the crabs, sausages, beef and ham in a large heavy pot over medium heat for 30 minutes, stirring often.
* In a skillet, stir the flour into the oil until it turns golden brown. Add the onion and cook until soft.
* Scrape the roux into the pot. Stir in the water until smooth and bring to a boil.
* Add the chicken wings, paprika, garlic, thyme and salt. Simmer for 45 minutes.
* Add the shrimp and parsley and cook for 5 to 10 minutes, until the shrimp are pink.
* Take it off the heat, stir in the filé and serve over rice.

# shrimp-clemenceau | Shrimp Clemenceau | Leah Chase | Creole | Main | Seafood | 25 | 30 | 0 | 2 | 4 | shrimp #e2b45a #f08a5b #5aa03e
> Garlicky shrimp with crisp potatoes, mushrooms and peas.
- 2 russet potatoes; peeled, in ½-inch dice
- 1 cup vegetable oil; for frying
- 0.5 cup butter
- 2 lb shrimp; peeled and deveined
- 3 cloves garlic; minced
- 8 oz mushrooms; sliced
- 1 cup green peas
- 0.25 cup dry white wine
- 1 tbsp parsley; chopped
- 0.25 tsp cayenne pepper
- salt
* Fry the potatoes in the oil for about 10 minutes until golden and tender. Drain and salt.
* Melt the butter in a large skillet. Add the shrimp and garlic and cook for 3 minutes.
* Add the mushrooms and cook for 4 minutes. Stir in the peas, wine, cayenne and salt.
* Fold in the potatoes and parsley. Simmer for 2 to 3 minutes, until the shrimp are opaque.

# red-beans-rice | Red beans and rice | Leah Chase | Creole | Main | Beans and lentils | 20 | 150 | 480 | 1 | 8 | grains #f4ead2 #8a2f1f #5b8f3c
> The Monday pot of New Orleans, creamy from beans mashed against the side.
- 1 lb dried red kidney beans
- 1 lb smoked sausage; sliced
- 0.5 lb smoked ham; diced
- 1 onion; chopped
- 1 green bell pepper; chopped
- 2 stalks celery; chopped
- 4 cloves garlic; chopped
- 2 bay leaves
- 1 tsp dried thyme
- 0.25 tsp cayenne pepper
- 6 cups cooked white rice
- salt
* Soak the beans in plenty of cold water overnight. Drain and rinse.
* Cover the beans with 2 quarts of fresh water and boil hard for 10 minutes, which makes kidney beans safe to eat. Lower to a simmer for 1 hour.
* Brown the sausage and ham in a skillet. Soften the onion, bell pepper, celery and garlic in the fat.
* Add it all to the beans with the bay, thyme and cayenne. Simmer for about 1¼ hours, until the beans are very soft.
* Mash some beans against the side to thicken the pot. Salt to taste and serve over rice.

# tortilla-soup | Tortilla soup with pasilla chile | Rick Bayless | Mexican | Soup | Chicken | 20 | 45 | 0 | 2 | 4 | soup #a8381f #e8b84a #6aa343
> Dark, toasty broth over crisp tortillas, avocado and melting cheese.
- 4 corn tortillas; in thin strips
- 0.25 cup vegetable oil
- 2 dried pasilla chiles; stemmed and seeded
- 15 oz canned fire-roasted tomatoes
- 1 white onion; sliced
- 3 cloves garlic; peeled
- 6 cups chicken stock
- 1 sprig epazote; optional
- 1 lb boneless chicken breast; in ½-inch cubes
- 6 oz Monterey Jack cheese; diced
- 1 avocado; diced
- 1 lime; in wedges
- salt
* Fry the tortilla strips in the oil until crisp. Drain, leaving a tablespoon of oil in the pot.
* Toast the chiles in the oil for a few seconds until fragrant. Move them to a blender with the tomatoes.
* Brown the onion and garlic in the pot for 7 minutes, then blend them with the chiles and tomatoes.
* Return the purée to the hot pot and cook, stirring, for 6 minutes until thick as tomato paste. Add the stock and epazote and simmer for 15 minutes.
* Add the chicken and simmer for 4 to 5 minutes until cooked through. Salt well.
* Divide the cheese, avocado and tortilla strips between bowls and ladle over the soup. Serve with lime.

# carnitas | Slow-cooked carnitas | Rick Bayless | Mexican | Main | Pork | 15 | 150 | 0 | 2 | 6 | tacos #a85f2f #f0cf86 #5aa03e
> Pork cooked gently in lard, then crisped for tacos.
- 3 lb boneless pork shoulder; in 3-inch pieces
- 2 lb lard
- 4 strips orange zest
- 4 cloves garlic; peeled
- 1 bay leaf
- 2 tsp salt
- 18 corn tortillas; warmed
- 1 cup salsa verde
- 0.5 cup white onion; finely chopped
- 0.5 cup cilantro; chopped
* Rub the pork with the salt. Melt the lard in a deep heavy pot over medium-low heat.
* Add the pork, orange zest, garlic and bay. Keep the fat at a lazy bubble, about 250°F, for 2 hours, until the pork is very tender.
* Raise the heat to medium-high and fry for 10 to 15 minutes, turning, until browned.
* Lift out, drain and break into rough pieces.
* Serve in the tortillas with salsa, onion and cilantro.

# guacamole-tomatillo | Roasted tomatillo guacamole | Rick Bayless | Mexican | Starter | Vegetables | 15 | 10 | 0 | 1 | 6 | soup #8ab04a #c9d98a #d8452a
> Charred tomatillos and garlic sharpen the avocado.
- 4 tomatillos; husked and rinsed
- 2 serrano chiles
- 3 cloves garlic; unpeeled
- 3 avocados
- 0.33 cup white onion; finely chopped, rinsed
- 0.33 cup cilantro; chopped
- salt
* Roast the tomatillos, chiles and garlic in a dry skillet over medium heat, turning, for about 10 minutes until soft and blackened in spots.
* Peel the garlic and stem the chiles. Mash both with a pinch of salt, then work in the tomatillos.
* Add the avocados and mash coarsely.
* Stir in the onion and cilantro. Taste for salt and serve soon.

# chicken-tinga | Chicken tinga tostadas | Rick Bayless | Mexican | Main | Chicken | 20 | 40 | 0 | 1 | 6 | tacos #c2482a #e9bd62 #ffffff
> Shredded chicken in smoky tomato and chipotle, on crisp shells.
- 1.5 lb boneless chicken thighs
- 2 tbsp vegetable oil
- 1 white onion; sliced
- 3 cloves garlic; chopped
- 28 oz canned fire-roasted tomatoes; drained and chopped
- 3 canned chipotle chiles in adobo; chopped
- 1 tsp dried oregano; Mexican
- 12 corn tostadas
- 1 avocado; diced
- 4 oz queso fresco cheese; crumbled
- salt
* Simmer the chicken in salted water for about 20 minutes until it reaches 165°F. Shred it and save ½ cup of the broth.
* Fry the onion in the oil for 8 minutes until golden. Add the garlic for 1 minute.
* Add the tomatoes, chipotles, oregano and broth. Simmer for 10 minutes until thick.
* Stir in the chicken, heat through and salt.
* Pile onto the tostadas and top with avocado and cheese.

# miso-black-cod | Miso black cod | Nobu Matsuhisa | Japanese | Main | Seafood | 15 | 15 | 2880 | 2 | 4 | slab #c98434 #7d4316 #e88fa0
> Two or three days in sweet miso, then a hot, fast broil.
- 4 black cod fillets; about ½ lb each
- 0.75 cup sake
- 0.75 cup mirin
- 2 cups white miso
- 1.25 cups sugar
- 4 pickled ginger shoots; optional
* Boil the sake and mirin for 20 seconds to cook off the alcohol. Lower the heat and whisk in the miso until smooth.
* Raise the heat, add the sugar and stir constantly until dissolved. Cool completely.
* Pat the fish dry and coat it with the marinade in a covered dish. Refrigerate for 2 to 3 days.
* Heat the oven to 400°F and the broiler or a grill pan. Wipe off the excess miso, but don’t rinse.
* Broil until browned on top, then bake for 8 to 10 minutes until it flakes and reaches 145°F.

# yellowtail-jalapeno | Yellowtail with jalapeño | Nobu Matsuhisa | Japanese | Starter | Seafood | 15 | 0 | 0 | 2 | 4 | petals #f3b9a4 #e88f7c #4f9a3c
> Thin slices of raw fish, a sliver of chile and a citrusy soy pool.
- 0.5 lb sushi-grade yellowtail; very cold
- 1 jalapeño; in paper-thin rounds
- 1 clove garlic; finely grated
- 2 tbsp soy sauce
- 2 tbsp yuzu juice; or half lemon, half lime
- 12 cilantro leaves
* Buy fish sold for eating raw and keep it cold until the last minute. Raw fish isn’t suitable for anyone pregnant or with weak immunity.
* Mix the soy sauce and yuzu juice.
* Slice the fish across the grain about ⅛ inch thick and fan it on a chilled plate.
* Dab a little garlic on each slice, then add a round of jalapeño and a cilantro leaf.
* Pour the sauce around the fish and serve at once.

# rock-shrimp-tempura | Rock shrimp tempura with creamy spicy sauce | Nobu Matsuhisa | Japanese | Starter | Seafood | 20 | 10 | 0 | 2 | 4 | pieces #f0b35c #ee8a4e #5aa03e
> Hot, crisp shrimp tossed in chile mayonnaise.
- 1 lb rock shrimp; or small shrimp, peeled
- 0.5 cup mayonnaise
- 2 tsp chile garlic sauce
- 2 tsp lemon juice
- 1 cup all-purpose flour
- 0.25 cup cornstarch
- 1 egg yolk
- 1 cup ice water
- 4 cups vegetable oil; for frying
- 1 tbsp chives; chopped
- salt
* Stir the mayonnaise, chile garlic sauce, lemon juice and a pinch of salt.
* Heat the oil to 360°F. Pat the shrimp dry and dust with a little of the flour.
* Beat the yolk with the ice water, then stir in the rest of the flour and the cornstarch briefly, leaving lumps.
* Dip the shrimp and fry in batches for 2 to 3 minutes until crisp and pale gold. Drain.
* Toss gently in the sauce and top with chives.

# new-style-salmon | New-style salmon sashimi | Nobu Matsuhisa | Japanese | Starter | Seafood | 15 | 3 | 0 | 2 | 4 | petals #f4935f #f9b48c #4f9a3c
> Smoking hot oil sears the slices on the plate.
- 0.5 lb sushi-grade salmon; very cold
- 1 clove garlic; finely grated
- 1 inch ginger; in fine matchsticks
- 1 tbsp chives; in 1-inch lengths
- 1 tsp toasted sesame seeds
- 2 tbsp soy sauce
- 1 tbsp yuzu juice; or lemon juice
- 0.25 cup olive oil
- 2 tsp toasted sesame oil
* Buy fish sold for eating raw and keep it cold. The oil only warms the surface, so treat this as raw fish.
* Slice the salmon thinly and lay it flat on a heatproof plate.
* Rub each slice with a trace of garlic and top with ginger, chives and sesame seeds.
* Mix the soy sauce and yuzu juice and spoon it over.
* Heat both oils in a small pan until just smoking. Drizzle carefully over the fish and serve.

# kimchi-jjigae | Kimchi stew | Maangchi | Korean | Main | Pork | 15 | 35 | 0 | 1 | 4 | stew #c9381f #f4e8d2 #5aa03e
> Kimchi jjigae: best with old, sour kimchi and fatty pork.
- 1 lb kimchi; well fermented, chopped
- 0.25 cup kimchi brine
- 0.5 lb pork belly or shoulder; in bite-size pieces
- 0.5 lb firm tofu; sliced
- 3 scallions; sliced
- 1 onion; sliced
- 2 tsp Korean chile flakes
- 1 tbsp gochujang
- 1 tsp sugar
- 2 cups anchovy stock
- 1 tsp toasted sesame oil
- 0.5 tsp salt
* Put the kimchi, brine, pork, onion and two of the scallions in a shallow pot.
* Add the salt, sugar, chile flakes, gochujang and sesame oil. Pour in the stock.
* Cover and cook over medium-high heat for 10 minutes. Stir and cook for 15 minutes more.
* Lay the tofu on top, cover and cook for 5 to 10 minutes.
* Scatter with the last scallion and serve with rice.

# bibimbap | Bibimbap | Maangchi | Korean | Main | Pasta and rice | 45 | 25 | 0 | 2 | 4 | bibimbap #f7f0e0 #e0812f #4f9a3c
> Rice, five vegetables, beef and an egg, mixed at the table.
- 6 cups cooked short-grain rice; hot
- 0.5 lb beef sirloin; in thin strips
- 1 bunch spinach
- 2 carrots; in matchsticks
- 1 zucchini; in matchsticks
- 8 oz bean sprouts
- 6 shiitake mushrooms; sliced
- 4 eggs
- 0.25 cup gochujang
- 2 tbsp soy sauce
- 1 tbsp honey
- 3 cloves garlic; minced
- 2 tbsp toasted sesame oil
- 1 tbsp toasted sesame seeds
- 2 tbsp vegetable oil
- salt
* Mix the beef with half the soy sauce, the honey, a third of the garlic and a little sesame oil.
* Blanch the bean sprouts and then the spinach. Squeeze dry and dress each with garlic, salt and sesame oil.
* Sauté the carrots, zucchini and mushrooms separately in a little oil with salt, adding the rest of the soy to the mushrooms.
* Stir-fry the beef over high heat for 2 to 3 minutes until cooked. Fry the eggs.
* Divide the rice between bowls, arrange the vegetables and beef in sections and top with an egg. Add gochujang, sesame oil and seeds, and mix well.

# japchae | Japchae | Maangchi | Korean | Side | Pasta and rice | 40 | 25 | 0 | 2 | 6 | noodles #9a6a3c #e0812f #4f9a3c
> Springy sweet potato noodles with beef and vegetables.
- 8 oz sweet potato starch noodles
- 4 oz beef sirloin; in thin strips
- 6 shiitake mushrooms; sliced
- 1 bunch spinach; blanched and squeezed
- 1 carrot; in matchsticks
- 1 onion; sliced
- 1 red bell pepper; in strips
- 4 scallions; in 2-inch pieces
- 2 cloves garlic; minced
- 4 tbsp soy sauce
- 2 tbsp brown sugar
- 2 tbsp toasted sesame oil
- 1 tbsp toasted sesame seeds
- 2 tbsp vegetable oil
- salt and black pepper
* Mix the beef and mushrooms with the garlic, 1 tablespoon of the soy, 2 teaspoons of the sugar and a little sesame oil.
* Boil the noodles for 6 to 7 minutes until chewy. Drain, snip a few times and toss with some of the soy, sugar and sesame oil.
* Season the spinach with a little soy and sesame oil.
* Stir-fry the onion, scallions, carrot and bell pepper one after another with a pinch of salt, keeping their color. Cook the beef and mushrooms last.
* Toss everything with the noodles, the rest of the soy, sugar and sesame oil, and the seeds.

# korean-fried-chicken | Sweet and crunchy fried chicken | Maangchi | Korean | Main | Chicken | 20 | 40 | 0 | 2 | 6 | pieces #c4481f #92300f #f6e6b8
> Dakgangjeong: fried twice, then tossed in a sticky glaze that stays crisp.
- 3 lb chicken wings; split
- 1 tsp salt
- 1 tsp ginger; grated
- 0.67 cup potato starch
- 6 cups vegetable oil; for frying
- 4 cloves garlic; minced
- 4 dried red chiles; seeded and sliced
- 0.25 cup soy sauce
- 0.5 cup rice syrup
- 1 tbsp white vinegar
- 1 tbsp brown sugar
- 0.25 cup roasted peanuts; optional
- 1 tbsp toasted sesame seeds
* Rub the wings with the salt, ginger and some pepper. Coat them firmly in the potato starch.
* Heat the oil to 350°F and fry in batches for 12 to 13 minutes. Drain for a few minutes.
* Sizzle the garlic and chiles in a spoonful of oil. Add the soy, syrup, vinegar and sugar and bubble until sticky.
* Fry the chicken again for about 10 minutes until dark gold and very crunchy, at least 165°F inside.
* Reheat the sauce, toss in the chicken and peanuts and finish with sesame seeds.

# beef-wellington | Beef Wellington | Gordon Ramsay | British | Main | Beef | 60 | 45 | 60 | 3 | 6 | wellington #d99a3e #a2382f #5a3420
> Tenderloin in mushrooms, prosciutto and puff pastry. The showpiece.
- 2 lb center-cut beef tenderloin
- 1.5 lb cremini mushrooms
- 2 tbsp olive oil
- 2 tbsp English mustard
- 8 slices prosciutto
- 3 sprigs thyme; leaves picked
- 1 lb puff pastry; thawed
- 2 egg yolks; beaten
- 1 tsp flaky salt
- salt and black pepper
* Season the beef and sear it in very hot oil on all sides, about 5 minutes in all. Brush with mustard and cool.
* Blitz the mushrooms with the thyme and seasoning. Cook in a dry pan until all the water has gone and you have a thick paste. Cool.
* Overlap the prosciutto on plastic wrap, spread with the mushrooms and roll it tightly around the beef. Chill for 30 minutes.
* Unwrap, roll the beef in the pastry, seal and trim. Brush with yolk and chill for 30 minutes more.
* Heat the oven to 400°F. Score the pastry, glaze again and sprinkle with flaky salt.
* Bake for 35 to 40 minutes, until golden and 120 to 125°F in the center for medium-rare. Rest for 10 minutes, which adds 5 to 10 degrees. For the USDA’s 145°F, bake it longer.

# scrambled-eggs | Creamy scrambled eggs | Gordon Ramsay | British | Breakfast | Eggs and cheese | 5 | 5 | 0 | 1 | 2 | grains #f8d14f #ffe89a #4f9a3c
> On and off the heat, stirring all the way.
- 6 eggs; cold
- 2 tbsp cold butter; diced
- 1 tbsp crème fraîche
- 1 tbsp chives; chopped
- 2 slices sourdough bread; toasted
- salt and black pepper
* Break the eggs into a cold saucepan with the butter. Don’t whisk or season yet.
* Set over medium-high heat and stir constantly with a spatula.
* After 30 seconds take the pan off the heat and keep stirring, then put it back. Repeat for about 3 to 4 minutes until softly set.
* Off the heat, stir in the crème fraîche to stop the cooking, then the salt, pepper and chives.
* Pile onto the hot toast.

# sticky-toffee-pudding | Sticky toffee pudding | Gordon Ramsay | British | Dessert | Sweets | 25 | 35 | 0 | 2 | 8 | cake #7a3d17 #c97a2a #f7e7c8
> Warm date sponge soaked in butterscotch.
- 7 oz pitted dates; chopped
- 1 cup boiling water
- 1 tsp baking soda
- 6 tbsp butter; softened
- 0.75 cup dark brown sugar
- 2 eggs
- 1.25 cups all-purpose flour
- 1.5 tsp baking powder
- 1 tsp vanilla extract
- 1 cup heavy cream; for the sauce
- 0.5 cup dark brown sugar; for the sauce
- 4 tbsp butter; for the sauce
- 1 pinch salt
* Heat the oven to 350°F and butter an 8-inch square dish. Soak the dates in the boiling water with the baking soda for 10 minutes, then mash.
* Beat the soft butter and ¾ cup of sugar. Add the eggs one at a time, then the vanilla.
* Fold in the flour, baking powder and salt, then the dates and their liquid.
* Bake for 30 to 35 minutes, until a skewer comes out clean.
* Simmer the cream, ½ cup of sugar and 4 tablespoons of butter for 4 minutes. Poke holes in the sponge, pour over half the sauce and serve with the rest.

# seared-scallops | Seared scallops with pea purée | Gordon Ramsay | British | Starter | Seafood | 15 | 10 | 0 | 2 | 4 | rounds #8cbf5a #f2cf94 #3f7f33
> Placed around the pan like a clock, so each one gets the same time.
- 12 large dry sea scallops; side muscle removed
- 2 cups frozen peas
- 3 tbsp butter
- 2 tbsp olive oil
- 1 tbsp mint; chopped
- 0.5 lemon
- salt and black pepper
* Boil the peas for 3 minutes. Blend with half the butter, the mint, salt and a splash of the cooking water.
* Pat the scallops very dry and season just before cooking.
* Heat the oil in a large pan until shimmering. Add the scallops clockwise from the top and leave them for 2 minutes.
* Turn them in the same order. Add the rest of the butter and baste for 1 to 2 minutes, until just firm and opaque.
* Squeeze over the lemon and serve on the purée.

# perfect-roast-chicken | Roast chicken with fennel and carrots | Ina Garten | American | Main | Chicken | 20 | 90 | 20 | 1 | 6 | pieces #dc9a45 #e87f2a #6d9a45
> Sunday dinner with the vegetables cooked underneath.
- 1 whole chicken; 5 to 6 lb
- 1 bunch thyme
- 1 lemon; halved
- 1 head garlic; halved crosswise
- 2 tbsp butter; melted
- 1 onion; thickly sliced
- 4 carrots; in 2-inch chunks
- 1 fennel bulb; in wedges
- 2 tbsp olive oil
- salt and black pepper
* Heat the oven to 425°F. Season the cavity well and stuff it with the lemon, garlic and most of the thyme.
* Pat the skin dry, brush with butter and season. Tie the legs and tuck in the wing tips.
* Toss the onion, carrots, fennel and the last of the thyme with the oil and seasoning in a roasting pan. Set the chicken on top.
* Roast for about 1½ hours, until the thigh reaches 165°F and the juices run clear.
* Cover with foil and rest for 20 minutes. Serve with the vegetables and pan juices.

# chocolate-cake | Chocolate cake with mocha frosting | Ina Garten | American | Dessert | Sweets | 30 | 40 | 60 | 2 | 12 | cake #2f1710 #6a3a26 #d9b48a
> Hot coffee in the batter makes the chocolate louder.
- 1.75 cups all-purpose flour
- 2 cups sugar
- 0.75 cup cocoa powder
- 2 tsp baking soda
- 1 tsp baking powder
- 1 tsp salt
- 1 cup buttermilk
- 0.5 cup vegetable oil
- 2 eggs
- 2 tsp vanilla extract
- 1 cup hot coffee
- 6 oz semisweet chocolate; melted, for the frosting
- 1 cup butter; softened, for the frosting
- 1.25 cups powdered sugar; for the frosting
- 1 tbsp instant coffee; for the frosting
* Heat the oven to 350°F. Butter, line and flour two 8-inch round pans.
* Mix the flour, sugar, cocoa, baking soda, baking powder and salt. Beat in the buttermilk, oil, eggs and vanilla on low.
* Slowly stir in the hot coffee. The batter will be thin.
* Bake for 35 to 40 minutes until a skewer comes out clean. Cool for 30 minutes in the pans, then completely on a rack.
* Beat the butter until fluffy, then the powdered sugar. Mix in the cooled chocolate and the instant coffee dissolved in 2 teaspoons of hot water.
* Fill, stack and frost the cake.

# shrimp-scampi | Linguine with shrimp scampi | Ina Garten | Italian | Main | Seafood | 15 | 15 | 0 | 1 | 4 | noodles #f4d98f #f08a5b #4f9a3c
> Garlic, lemon and butter in the time it takes to boil pasta.
- 0.75 lb linguine
- 3 tbsp butter
- 3 tbsp olive oil
- 4 cloves garlic; minced
- 1 lb large shrimp; peeled and deveined
- 0.33 cup parsley; chopped
- 1 lemon; zest and juice
- 0.25 tsp red pepper flakes
- salt and black pepper
* Boil the linguine in salted water until al dente.
* Meanwhile, melt the butter with the oil over medium-low heat. Cook the garlic for 1 minute without browning.
* Add the shrimp, salt and pepper and cook for about 5 minutes, stirring often, until just pink.
* Off the heat, add the parsley, lemon zest and juice and pepper flakes.
* Toss with the drained pasta and serve.

# brussels-sprouts | Roasted Brussels sprouts | Ina Garten | American | Side | Vegetables | 10 | 40 | 0 | 1 | 6 | rounds #6d9a3a #4d6f25 #c98a3a
> Dark, salty and crisp, eaten like fries.
- 1.5 lb Brussels sprouts; trimmed, halved if large
- 3 tbsp olive oil
- 0.75 tsp kosher salt
- 0.5 tsp black pepper
* Heat the oven to 400°F.
* Toss the sprouts with the oil, salt and pepper on a baking sheet and spread them out.
* Roast for 35 to 40 minutes, shaking the pan now and then, until crisp outside and tender inside.
* Sprinkle with more salt and serve right away.

# doro-wat | Doro wat | Marcus Samuelsson | Ethiopian | Main | Chicken | 30 | 90 | 0 | 2 | 6 | eggs #8e2415 #f7efe0 #c9742c
> Ethiopia’s celebration stew: slow onions, berbere, chicken and eggs.
- 4 red onions; very finely chopped
- 0.25 cup spiced butter; niter kibbeh, or ghee
- 4 cloves garlic; minced
- 1 inch ginger; grated
- 3 tbsp berbere spice
- 2 tbsp tomato paste
- 0.5 cup dry red wine
- 2 cups chicken stock
- 3 lb chicken thighs and drumsticks; skinned
- 1 lime; juiced
- 6 eggs; hard-boiled and peeled
- 6 pieces injera; to serve, optional
- salt
* Cook the onions in a dry heavy pot over low heat for 20 to 25 minutes, stirring, until soft and golden.
* Add the spiced butter, garlic, ginger and berbere. Cook for 10 minutes, stirring often so the spices don’t burn.
* Stir in the tomato paste, wine and stock and bring to a simmer.
* Toss the chicken with the lime juice and salt, add to the pot and simmer for 40 minutes, until tender and at least 175°F.
* Prick the eggs, add them and warm for 5 minutes. Serve with injera.

# swedish-meatballs | Swedish meatballs | Marcus Samuelsson | Swedish | Main | Beef | 25 | 30 | 0 | 2 | 4 | meatballs #cfa06a #7d4524 #b51f33
> His grandmother’s kind, with pickles in the cream sauce and lingonberries.
- 0.5 cup dry breadcrumbs
- 0.25 cup heavy cream
- 1 red onion; finely chopped
- 0.5 lb ground beef
- 0.25 lb ground veal
- 0.25 lb ground pork
- 2 tbsp honey
- 1 egg
- 4 tbsp butter
- 1 cup chicken stock
- 0.5 cup heavy cream; for the sauce
- 0.25 cup lingonberry jam
- 2 tbsp dill pickle brine
- salt and black pepper
* Soak the breadcrumbs in the ¼ cup of cream. Soften the onion in a tablespoon of the butter and cool.
* Mix the three meats, onion, crumbs, honey, egg, salt and pepper. Roll into golf ball-size rounds with wet hands.
* Brown them in the rest of the butter for about 7 minutes, until 160°F inside. Set aside and pour off all but a tablespoon of fat.
* Add the stock, ½ cup of cream, jam and pickle brine. Simmer until slightly thick.
* Return the meatballs and warm for 5 minutes in the sauce.

# mac-and-greens | Mac and greens | Marcus Samuelsson | Southern | Main | Pasta and rice | 25 | 50 | 0 | 2 | 8 | grains #f2bd3f #ffe08a #3c6a2a
> Baked macaroni and cheese with collards folded through.
- 1 lb elbow macaroni
- 4 tbsp butter
- 1 bunch collard greens; stemmed and shredded
- 2 shallots; chopped
- 3 cloves garlic; chopped
- 0.25 cup all-purpose flour
- 3 cups whole milk
- 1 cup heavy cream
- 12 oz sharp Cheddar cheese; grated
- 4 oz Gruyère cheese; grated
- 1 tsp dry mustard
- 0.25 tsp grated nutmeg
- 0.75 cup breadcrumbs
- salt and black pepper
* Heat the oven to 375°F. Boil the macaroni 2 minutes short of done and drain.
* Simmer the collards in salted water for 10 minutes until tender. Drain and squeeze dry.
* Soften the shallots and garlic in the butter. Stir in the flour for 2 minutes, then whisk in the milk and cream until thick.
* Off the heat, stir in most of the cheese, the mustard, nutmeg and seasoning. Fold in the macaroni and greens.
* Tip into a buttered 9-by-13-inch dish, top with the crumbs and the rest of the cheese and bake for 25 to 30 minutes until bubbling.

# gravlax | Gravlax with mustard dill sauce | Marcus Samuelsson | Swedish | Starter | Seafood | 25 | 0 | 2160 | 2 | 10 | petals #f28a55 #f7ab7f #5b8f3c
> Salmon cured in salt, sugar and dill until silky.
- 2.5 lb skin-on salmon fillet; sold for eating raw, or previously frozen
- 1 cup sugar
- 0.5 cup kosher salt
- 2 tbsp white peppercorns; cracked
- 3 bunches dill; chopped
- 2 tbsp honey mustard
- 1 tsp Dijon mustard
- 2 tsp sugar; for the sauce
- 1.5 tbsp white wine vinegar
- 0.75 cup vegetable oil; for the sauce
* Curing doesn’t cook fish. Use salmon that has been frozen for parasites, and skip it if anyone eating is pregnant or has weak immunity.
* Mix the sugar, salt and peppercorns. Rub a handful into both sides of the salmon, then pack the rest and most of the dill on the flesh.
* Cover and refrigerate for 36 hours, turning once.
* Whisk the mustards, sugar and vinegar, then slowly whisk in the oil. Stir in the last of the dill.
* Scrape off the cure and slice the salmon thinly on the bias. Serve with the sauce.

# mapo-tofu | Mapo tofu | Fuchsia Dunlop | Sichuan | Main | Pork | 15 | 15 | 0 | 2 | 4 | stew #b92c14 #f8efdc #5aa03e
> Silken cubes in a numbing, red-oiled sauce.
- 1 lb soft tofu; in 1-inch cubes
- 4 oz ground pork or beef
- 4 tbsp vegetable oil
- 2.5 tbsp Sichuan chile bean paste
- 1 tbsp fermented black beans; rinsed
- 2 tsp ground chiles; Sichuan
- 3 cloves garlic; finely chopped
- 1 tbsp ginger; finely chopped
- 0.75 cup chicken stock
- 1 tbsp cornstarch; mixed with 2 tbsp water
- 2 scallions; sliced
- 0.5 tsp Sichuan peppercorns; roasted and ground
* Steep the tofu in very hot salted water while you prepare the rest.
* Stir-fry the meat in the hot oil until cooked, brown and a little crisp.
* Lower the heat to medium. Add the bean paste and fry until the oil turns red, then the black beans, ground chiles, garlic and ginger until fragrant.
* Add the stock and drained tofu. Simmer for 5 minutes, pushing the tofu gently rather than stirring.
* Add the cornstarch mixture in two or three stages until the sauce clings. Top with scallions and ground Sichuan pepper.

# kung-pao-chicken | Kung pao chicken | Fuchsia Dunlop | Sichuan | Main | Chicken | 20 | 8 | 0 | 2 | 4 | stew #a34a1c #e2a95a #c4211c
> Gong bao: small cubes, scorched chiles and a sweet-sour gloss.
- 1 lb boneless chicken breast; in ½-inch cubes
- 3 cloves garlic; sliced
- 1 inch ginger; sliced
- 5 scallions; white parts, in chunks
- 10 dried red chiles; snipped and seeded
- 1 tsp whole Sichuan peppercorns
- 0.5 cup roasted peanuts
- 2 tbsp soy sauce
- 1 tbsp Shaoxing wine
- 1 tbsp cornstarch
- 1 tbsp sugar
- 1 tbsp Chinkiang vinegar
- 1 tsp toasted sesame oil
- 2 tbsp vegetable oil
* Mix the chicken with half the soy sauce, the wine and 2 teaspoons of the cornstarch.
* Stir the sugar, vinegar, sesame oil, the rest of the soy and cornstarch and a tablespoon of water into a sauce.
* Heat a wok until smoking. Add the oil, chiles and Sichuan pepper and stir until they darken but don’t burn.
* Add the chicken over high heat and separate the cubes. Add the garlic, ginger and scallions and stir-fry until the chicken is cooked through.
* Pour in the sauce and toss until shiny. Stir in the peanuts.

# dan-dan-noodles | Dan dan noodles | Fuchsia Dunlop | Sichuan | Main | Pasta and rice | 20 | 15 | 0 | 2 | 2 | noodles #d9a85a #7c3a1c #5aa03e
> Street noodles with chile oil, sesame and crisp pork.
- 0.5 lb fresh wheat noodles
- 4 oz ground pork
- 2 tbsp vegetable oil
- 3 dried red chiles; snipped and seeded
- 3 tbsp ya cai preserved mustard greens
- 1 tbsp Shaoxing wine
- 2 tbsp soy sauce
- 1 tbsp sesame paste; or tahini
- 0.5 tsp Sichuan peppercorns; roasted and ground
- 2 tbsp chile oil
- 1 tsp Chinkiang vinegar
- 2 scallions; sliced
* Stir-fry the chiles in the oil for a few seconds. Add the preserved greens until fragrant.
* Add the pork and wine and fry until cooked and slightly crisp. Season with a little of the soy sauce.
* Divide the rest of the soy, the sesame paste, Sichuan pepper, chile oil, vinegar and scallions between two bowls. Loosen with a little hot water.
* Boil the noodles until just done, drain and add to the bowls.
* Top with the pork and toss before eating.

# fish-fragrant-eggplant | Fish-fragrant eggplant | Fuchsia Dunlop | Sichuan | Side | Vegetables | 20 | 15 | 20 | 2 | 4 | pieces #8a3a22 #4b2140 #5aa03e
> No fish in it: the name comes from the seasonings, which are hot, sour and sweet.
- 1.25 lb eggplant; in batons
- 2 cups vegetable oil; for frying
- 1.5 tbsp Sichuan chile bean paste
- 1.5 tbsp ginger; finely chopped
- 1 tbsp garlic; finely chopped
- 0.67 cup vegetable stock
- 4 tsp sugar
- 1 tsp soy sauce
- 1 tbsp Chinkiang vinegar
- 1 tsp cornstarch; mixed with 1 tbsp water
- 4 scallions; green parts, sliced
- salt
* Salt the eggplant and leave for 20 minutes. Rinse and pat dry.
* Heat the oil to 375°F and fry the eggplant in batches for about 3 minutes until golden and buttery. Drain.
* Pour off all but 3 tablespoons of oil. Stir-fry the bean paste until the oil is red, then add the ginger and garlic.
* Add the stock, sugar and soy sauce. Return the eggplant and simmer for a minute or two.
* Stir in the cornstarch mixture to thicken, then the vinegar and scallions.
`;

export function parseRecipes(text) {
  return text.trim().split(/\n(?=# )/).map(block => {
    const r = { ingredients: [], steps: [] };
    for (const line of block.split('\n')) {
      const body = line.slice(2).trim();
      if (line[0] === '#') {
        const [id, title, chef, cuisine, course, main, prep, cook, wait, level, serves, art] = body.split('|').map(s => s.trim());
        Object.assign(r, { id, title, chef, cuisine, course, main, prep: +prep, cook: +cook, wait: +wait, level: +level, serves: +serves, art });
      } else if (line[0] === '>') r.about = body;
      else if (line[0] === '-') r.ingredients.push(body);
      else if (line[0] === '*') r.steps.push(body);
    }
    return r;
  });
}

export const RECIPES = parseRecipes(TEXT);
