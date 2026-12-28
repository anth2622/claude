// Puts the whole library together. To add a batch, make a file in library/ and list it here.
import { CHEFS as FIRST, RECIPES as CORE, parseRecipes } from './recipes.js';
import * as west from './library/west-europe.js';
import * as north from './library/north-europe.js';
import * as east from './library/east-asia.js';
import * as south from './library/south-asia.js';
import * as americas from './library/americas.js';
import * as africa from './library/middle-east-africa.js';
import * as italianHome from './library/italian-home.js';
import * as americanHome from './library/american-home.js';
import * as seafood from './library/seafood-soups-salads.js';
import * as sweets from './library/breakfast-sides-sweets.js';
import * as world from './library/world-classics.js';
import * as far from './library/far-and-wide.js';

const files = [west, north, east, south, americas, africa, italianHome, americanHome, seafood, sweets, world, far];
export const CHEFS = Object.assign({}, FIRST, ...files.map(f => f.chefs), { Traditional: 'Classics that belong to everyone, not to one chef' });
export const RECIPES = [...CORE, ...files.flatMap(f => parseRecipes(f.default))];
