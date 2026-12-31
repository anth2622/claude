# Cart Compare

A phone app (installable web app) that takes an ingredient list, checks prices across grocery
stores, shows you the cheapest **single store** and the cheapest **mix-and-match** split
(including per-store delivery fees), and then builds the carts for you.

**It never places an order.** Carts are created in each store, and you review and check out yourself.

```
app/      the phone app (plain HTML/JS, no build step)
worker/   small backend (Cloudflare Worker, free tier) that holds your API keys
```

## What each store can do

| Store | Prices compared? | Builds a cart? | Needs |
|---|---|---|---|
| Demo stores | ✅ made-up prices | shows what would be added | nothing, on by default |
| **Kroger family** (Kroger, Ralphs, Fred Meyer, King Soopers, Fry's, Smith's, Harris Teeter…) | ✅ real prices at your store | ✅ adds to your real Kroger cart | free Kroger developer account + backend |
| **Shopify** grocery stores | ✅ | ✅ cart with a checkout link | that store's Storefront API token |
| **Instacart** | ❌ Instacart doesn't share prices with outside apps | ✅ opens your list in Instacart, where you pick the store | Instacart Developer Platform key + backend |
| Walmart, Amazon Fresh, others | ❌ | ❌ | no public cart API exists |

## 1. Put the app on your phone

1. In this GitHub repo: **Settings → Pages → Source: GitHub Actions**.
   (GitHub Pages is free for public repos. Private repos need a paid GitHub plan.)
2. Push to this branch (or run the *Deploy app to GitHub Pages* workflow). Your app will be at
   `https://<your-username>.github.io/claude/`.
3. Open that link on your phone:
   - **iPhone (Safari):** Share button → **Add to Home Screen**
   - **Android (Chrome):** ⋮ menu → **Install app** / **Add to Home screen**

It works right away with demo stores, so you can try the whole flow.

## 2. Set up the backend (for Kroger and Instacart)

You need a free Cloudflare account and Node.js on a computer.

```bash
cd worker
# edit wrangler.toml: set APP_URL and ALLOWED_ORIGINS to your Pages URL
npx wrangler login
npx wrangler secret put KROGER_CLIENT_ID
npx wrangler secret put KROGER_CLIENT_SECRET
npx wrangler secret put INSTACART_API_KEY
npx wrangler secret put APP_KEY          # optional: any password; enter the same one in the app
npx wrangler deploy
```

It prints a URL like `https://cart-compare-api.<you>.workers.dev`. In the app, open **Stores** and
paste it into **Backend URL**.

### Kroger keys
1. Sign up at <https://developer.kroger.com> and create an app (Production environment).
2. Scopes: **product.compact** and **cart.basic:write**.
3. Redirect URI: `https://cart-compare-api.<you>.workers.dev/kroger/callback`
4. Use the client ID and secret for the secrets above.
5. In the app, open **Stores**, turn on Kroger, enter your ZIP, pick your store, and tap **Connect Kroger account**.

### Instacart key
1. Apply at <https://www.instacart.com/company/business/developers> (Instacart Developer Platform).
2. You get a development key first. Keep `INSTACART_ENV = "development"` until Instacart approves you for production.
3. In the app, turn on Instacart. You get a **Send list to Instacart** button.

### Shopify stores
In **Stores → Add a Shopify store**, enter the store's domain (`name.myshopify.com`) and a
**Storefront API access token**. The store owner creates the token (Shopify admin → Apps →
Develop apps, or the Headless channel). This works for stores you run or partner with.
Shopify doesn't give out tokens for other people's stores.

## How the comparison works

- Each ingredient is searched at every connected store. Results that don't mention the
  ingredient are filtered out, and the cheapest match is chosen. Tap any item to swap in a
  different product (brand, size, organic), and all totals update.
- **All at one store:** total per store, plus its fee. Stores missing items are flagged.
- **Mix & match:** checks every combination of stores and picks the cheapest overall, counting
  each store's fee once. Splitting isn't worth it if the fees eat the savings, and the app accounts for that.
- Quantities: "3 cans beans" buys 3. "2 lb chicken" buys 1 package. Adjust with the +/− buttons.

Your settings and tokens are stored only on your phone (browser local storage).

---

# Buzzer Beater: sports trivia (`app/sports-trivia/`)

A game-show style sports trivia board with today's stars (NFL, NBA, MLB, NHL, soccer, tennis,
golf, WNBA, Olympics). Answer out loud: the app reads each clue and listens for your answer.

- **Play solo or pass-and-play with up to 4 people.** With 2+ players, tap your name to buzz in.
- **Board:** 6 random categories × 5 clues, a Double round, hidden Daily Doubles, and a Final round with wagers.
  Categories and clues are reshuffled every game.
- **Voice:** tap the mic (or leave "Start listening automatically" on) and say "Who is Patrick Mahomes?" or
  just "Mahomes". The checker accepts last names and common mishearings. If it gets one wrong, tap **I was right, count it**.
- **Typing works too**, for browsers without voice support.

**Install it:** once GitHub Pages is on (see step 1 above) it's at
`https://<your-username>.github.io/claude/sports-trivia/`. Open it on your phone and use
**Add to Home Screen** (iPhone, Safari) or **Install app** (Android, Chrome). Send that same link to friends.

**Voice support:** Chrome on Android and Safari on iPhone support voice answers. On iPhone, voice works
best in Safari itself; if it doesn't work from the home-screen icon, tap the mic on your keyboard to dictate.

**Add or update clues:** edit `app/sports-trivia/clues.js`. Each category needs at least one clue at each level 1-5.
Facts are current through the 2025 seasons.

---

# Stat Tracker: team stats, minutes and film (`app/stat-tracker/`)

Put in your roster with jersey numbers, then track a game live or from video.

- **Teams & roster:** basketball, soccer or hockey. Add each player's number, name and position.
  Removing a player who has stats keeps their old games intact.
- **Live tracking:** start/stop the game clock (tap the time to correct it, tap the period to move on).
  Tap a player then a stat, or a stat then a player. After a made basket or goal it asks who assisted.
  **⇄ Subs** moves players on and off; **minutes** and **+/-** are worked out from who was on when.
  Opponent scoring has its own buttons. Undo is always one tap away.
- **Box score & season:** per-game box score (CSV export and a shareable text summary) and season
  totals or per-game averages for every player.
- **Film:**
  - **● Record** films with the phone's camera inside the app. Every stat you tag is linked to that
    moment in the video, and the recording is kept with the game.
  - **📂 Open video** loads film afterwards (from your camera roll, a GoPro, Hudl download, etc.).
    Tag stats while you watch; tap ▶ next to any stat in the Log to jump to that play.
  - **Clock follows video:** the game clock runs while the video plays and stops when you pause, so
    minutes come straight from the film. Use ½× speed for busy stretches.
- **Reading jersey numbers (optional):** add your Anthropic API key in ⚙️ Settings
  (get one at console.anthropic.com → API keys). Then on any frame:
  - **🔢 Read numbers** marks every readable number on screen. Tap one to pick that player for the
    next stat, or tap **Set these as on court** to update the lineup from the film.
  - **👆 Tap a player** and tap someone in the video: it reads that player's number and selects them.
  Set your **jersey color** on the team (✏️) so it can tell your players from the other team.
  It uses Claude Opus 5.5 by default (Sonnet 5.5 or Haiku 5.5 are cheaper options in Settings); each read
  is one small request on your Anthropic account. Your key stays on your phone and goes only to Anthropic.

- **🤖 Auto-tag video:** let it watch the whole video for you. It goes through the film in
  10-second chunks (1–3 frames per second) and drafts every play it sees, with the player's number
  and a confidence score. Before it starts, it shows an estimated cost for that video and model.
  Nothing goes into your stats until you review it in the **Review** tab:
  - **Ready to add:** plays at or above your cutoff (60–90%, default 80%). One tap adds them all.
  - **Needs you:** plays it couldn't pin down, with the reason: it couldn't read the number, the number
    isn't on your roster, it couldn't tell what happened (e.g. it couldn't see if the shot went in), or it wasn't sure.
    Tap ▶ to watch the play, fix the stat or player, then add it.
  - Plays you add are marked 🤖 in the Log, and every one can be undone or deleted.
  - You can pause and resume; progress is saved. Keep the screen open while it runs.
  - It sees still frames, not smooth video, and one camera angle, so expect it to miss or misread
    some plays (screens, tips, quick steals, numbers facing away). The review step is there for that.
  - Minutes still come from your subs (or "Clock follows video" while you watch); it doesn't work out
    who's on the floor by itself.

**Tips for film:** recording in the app works best for a half or a short game; for a full game,
recording with the phone's own camera app and opening the file afterwards is more reliable (and
uses less memory). Very large video files can't be kept inside the app, so you'll re-open them
next time; your tagged stats stay lined up either way.

**Install it:** once GitHub Pages is on (see step 1 at the top), it's at
`https://<your-username>.github.io/claude/stat-tracker/`. Open it on your phone and use
**Add to Home Screen** (iPhone, Safari) or **Install app** (Android, Chrome). Everything except reading
numbers works offline in the gym. ⚙️ Settings has backup/restore for your teams and stats.

**Updating the bundled Claude SDK:** `vendor/anthropic-sdk.js` is `@anthropic-ai/sdk` bundled with
`npx esbuild entry.js --bundle --format=esm --minify --platform=browser`, where `entry.js` is
`export { default } from "@anthropic-ai/sdk";`.

---

# Lineup Lab: DraftKings lineup optimizer (`app/lineup-lab/`)

Pick a DraftKings slate and it builds the highest-projected legal lineup, with injuries accounted for.

- **Slates:** upcoming Classic and Showdown contests for NBA, NFL, NHL, college football, college
  basketball, soccer and MLB. MLB is untested because it was out of season when this was built.
- **Injuries:** combines DraftKings' tags with ESPN's report and uses the more serious one. Out and doubtful
  players are left out. Questionable players are lowered 15% (or choose to play or skip them).
  Tap **Refresh** before lock; it also refreshes itself if you come back after 5 minutes.
- **Lineup:** tap a player to see how the projection was built, lock or exclude them, or type your own
  projection. Build up to 20 different lineups. **Copy** or **Download CSV** to take them to DraftKings.
- It never signs in to DraftKings, enters contests or spends money.

**If DraftKings refuses your browser** (its slates won't load), either:
- export the slate's salary CSV from the DraftKings website and tap **Open a salary file**, or
- run `node server/lineup-lab.mjs` on a computer (Node 20+) and open the address it prints.
  Add `--lan` to use it from a phone on the same Wi-Fi.

**How projections work:**
- **Ceiling (NBA, NFL, college football):** an optional switch that aims for the best 1-in-100 score, using how spread out
  results are by position and which players have big games together. Past volatility didn't predict big games, so it's not used.
- **Past slates:** once a slate starts, Track record still shows its lineups and estimated ownership from the last look before
  lock. Add DraftKings contest standings files there (zips are fine, several at once) to
  compare with real ownership; each is matched to its slate by players and scored points.
- **NFL stacks:** the best lineup that has at least the chosen players from the quarterback's team, with or without a receiver
  from the other side. Tight ends count as receivers.
- **Ownership** is an estimate: the app simulates a crowd of entrants and counts how often each player is picked. It's
  tuned on seven real contests (NBA, NFL and college football); other sports are still a guess. The tournament setting gives up
  a little projection (at most 2% on those slates) for less popular players.
- **NBA starters and minutes:** confirmed starting fives (ESPN) and your own late news (out, playing, starting, bench, minutes)
  change the projections, teammates included. Save the lineup you entered and later runs only swap players whose games
  haven't started.
- **NBA, NFL and college football** use a weighted model (`model.js`) built from every game log this season: recent form, minutes
  or touches, last season's average, which teammates are out compared with recent games and, for football, the
  betting line. NBA betting lines, opponent, home court and back-to-backs were tested and didn't help, so they're not used.
- **ESPN's written injury notes** are read as well as its tags: "probable", "won't play", "will start at
  quarterback", minutes restrictions. They only count when they're about the right game.
- **Other sports** use DraftKings' season average, salary and a nudge for the betting line.
- Backup quarterbacks, and goalies who aren't expected to start, are zeroed.

**How good they are:** the model was fitted on last season and tested on this season's games through late December
(5,345 NBA and 1,434 NFL player games, regulars only, assuming you know who is out):

| | Typical miss, season average | Typical miss, this model | Size of the errors (RMSE) |
|---|---|---|---|
| NBA | 8.1 | 8.0 | 2% smaller |
| NBA with sportsbook props (1,406 games, Nov-Dec 2026) | 8.3 | 7.9 | 5% smaller |
| NFL | 6.8 | 6.4 | 5% smaller |
| NFL with sportsbook props (428 games) | 5.5 | 5.0 | 7% smaller |
| College football with sportsbook props (143 games, small sample) | 6.9 | 6.5 | 6% smaller |
| College football (2,383 games, 65 teams) | 7.6 | 7.1 | 4% smaller |

A much more complex model did no better on the same data. The weights in the app were then refitted on both seasons.
Still judgment calls: the 15% cut for questionable players, the 20% cut for limited minutes, and how much salary
counts for players with few games.

**Track record:** opening an NBA, NFL or college football slate before lock saves its projections on your device, without your
locks or edits. The next time you open the app after every game is final, it scores them against
the real results and against simply using DraftKings' averages. It gives a verdict after 10 nights. NFL
defenses and kickers aren't scored. The record keeps the latest 120 slates, and **Download results** exports it.

DraftKings and ESPN don't officially support these feeds, so they could change without notice.

**Tests:** `node --test tests/*.test.mjs`

**Install it:** `https://<your-username>.github.io/claude/lineup-lab/`, then **Add to Home Screen** as above.

---

# Knicks Tickets: StubHub price tracker (`app/knicks-tickets/`)

Tracks StubHub prices for Knicks home games at Madison Square Garden. The schedule loads by itself from ESPN.

- **Games:** every upcoming home game with its cheapest seat, the move since the last earlier day, and new listings. Sort by
  date, cheapest seat, cheapest bridge seat, biggest drop or rise, new listings or opponent. Tap a game for its daily charts (cheapest, median and mean price, for all seats and for the bridge),
  what changed, and every listing.
- **Bridge:** only Chase Bridge seats (300 level: 310-316 north, 324-328 south). Filter by game, side, row, bar stools and
  number of tickets.
- **Updates:** new listings, price drops, price rises and seats that are gone, for all games or one, or one level.

**Where prices come from.** StubHub's terms don't allow robots or scrapers, and its official API gives only the lowest price per
game, not individual listings. So there are two ways in:

1. **Paste (every listing, bridge included):** open a game on StubHub, select all, copy, and paste it under **Add**. Say
   whether you copied every bridge listing, every listing, or just some. With "some", the app won't guess what's new or gone.
   One check per game per day is kept, on your device. **Download backup** saves it.
   `node server/add-knicks-prices.mjs <ESPN game id> [time] [levels] < listings.txt` adds a check (bridge only, or levels such as `100,bridge,400`) to `app/knicks-tickets/data/prices.json`
   instead, which every device sees once it's on `main`. That file keeps every listing for each game's last three
   checks, and only the cheapest, median and mean price and the listing count for older ones.
2. **Automatic (lowest price per game only):** with StubHub API keys, run this on a computer that stays on:
   `STUBHUB_CLIENT_ID=... STUBHUB_CLIENT_SECRET=... node server/knicks-tickets.mjs --lan`, and open the address it prints.
   Ask StubHub for keys through <https://developer.stubhub.com>. It records prices every 6 hours.

"Gone" means sold or taken down: StubHub doesn't say which. Pasted listings have no ID, so they're matched by section, row,
quantity and price.

# Movie Night: describe your mood, get one movie (`app/movie-night/`)

Describe how tonight feels, with a word or a whole sentence on each line ("a funny heist in Paris, nothing violent"), and get one movie, why it matched, and a few that came close.

- **Who's watching:** add each person once, with a rating limit for kids. Tap who is on the couch. With two or more, each person can add their own lines, and the pick has to suit everyone. The strictest limit applies.
- **Taste:** mark a movie seen and each person can say "Liked it" or "Not for me". That shifts their future picks.
- **Bad pick:** say why a pick was wrong (too scary, too old...) and later picks steer away from it. Undo it under My list.
- **Kids:** give their ages in a line ("for an 8 and 10 year old") or set a limit under Who's watching. The youngest decides: up to 6 is G, 7 to 9 is PG, 10 to 16 is PG-13. Up to 12, horror, thrillers and war films stay out whatever their rating.
- **Streaming:** shows where a movie streams, and can limit picks to the services you turn on, under the sign. The list is every service TMDB knows in your country.
- **Limits:** rating, length and years. Movies with no known US rating are left out whenever there is a rating limit.
- **Deep cuts only:** leaves out the roughly 5,600 best-known movies and everything hand-tagged, and adds the rarest films. It is a bigger download, so it is off until you ask.

People, lists, thumbs and the key are saved on that phone only.

## Streaming key

Streaming needs a free TMDB key: create an account at <https://www.themoviedb.org/settings/api>, then tap **Choose services** in the app and paste the key. If the form asks for an application URL, use this app's GitHub Pages address. Enter the key on each phone. Never commit it to this repo.

## The library

- `starter.js`: movies tagged by hand with moods and themes. This is what makes words like "cozy" work.
- `data/films.tsv` and `data/films-more.tsv`: the catalog from [Wikidata](https://www.wikidata.org) (public domain), split into well-known and rare films. Many rare films have only a title and a year, so few words can find them.

No catalog has truly every movie ever made. Adult films, and films with no English or shared title in Wikidata, are left out. To refresh the catalog (about 20 minutes):

```bash
node server/build-movie-library.mjs
```

Tests: `node --test tests/movie-night.test.mjs`

# Last Night's Leftovers: cartoon sports show (`app/leftovers/`)

A morning show for last night's NBA and NFL games, hosted by cartoon versions of the family's two cocker spaniels.
Their names are in `HOSTS` at the top of `script.js`.

- **Press Start the show.** They introduce each game, the official highlight clip plays in ESPN's embedded player, then they give the score and explain terms like overtime. Made for kids.
- **Order:** New York teams first (change them under Your show), then overtime, close games and comebacks. The rest are read in Score zoomies.
- **Voices:** Bluey uses [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (`server/record-bluey.py`) and Darla uses [Chatterbox](https://github.com/resemble-ai/chatterbox) (`server/record-leftovers.py`), both free voice models. They're original characters built from synthetic voices. Darla's takes are transcribed and compared with the script; unclear ones are redone. Older nights play with captions.

Scores and clips come from ESPN's public feed: no key, but it is unofficial and could change.
Pages: `https://<your-username>.github.io/claude/leftovers/`.

- **Classics:** great Knicks and Giants moments, played from official YouTube channels. Add more in `classics.js`.
- **Names said wrong?** Fix the spelling the voice reads in `server/leftovers-spelling.txt`, and the sounds it's checked against in `server/leftovers-names.txt`, then add a word from the line to `server/leftovers-redo.txt` for a new take.
- `plays.js` picks each game's big play from ESPN's play-by-play during the morning build.
- `feed.js` loads scores and works out the facts, `script.js` writes the lines (add jokes to `JOKES`), `studio.js` is the artwork.
- `.github/workflows/leftovers-voices.yml` checks around the clock, records the show on several machines once last night's games are final, and again if clips arrive late. Jokes and classics are recorded once and kept. Then it asks `pages.yml` to update the site. To run it by hand, use its Run workflow button on GitHub.

Tests: `node --test tests/leftovers.test.mjs`

# Chef Shelf: recipes from many chefs (`app/chef-shelf/`)

1,012 recipes from 72 cuisines that you can search, filter and sort. Some are dishes well-known chefs are loved for, from Julia Child to Maangchi; most are traditional dishes, from chicken parmesan to khachapuri.

- **Filter** by breakfast, lunch, dinner or dessert, by cuisine (or a whole region), by any ingredient you type, and by chef, course, time, diet, main ingredient and difficulty. **Sort** by name, time, prep, difficulty, number of ingredients, chef, cuisine, your rating or how little you need to buy.
- **Use what I have:** type your ingredients and it comes up with a recipe, in a style you choose, with more ideas a tap away. It works offline from rules in `improvise.js`. Opened as a Claude artifact, it can also ask Claude.
- **What's in your kitchen?** Type what you have on that page, and each recipe shows what's missing. Salt, black pepper and water are assumed.
- **Cooking:** change the servings, tick off ingredients and steps, and tap a time in a step to start a timer. Rate recipes and keep notes.
- **Delete** any recipe you don't want. Built-in ones can be brought back from **Deleted recipes** at the bottom of the page.
- **Meal plan:** put any dish, or something you type such as leftovers, on any day. It can pick dinners for the empty days, and it turns the week into one shopping list for the number of people you're cooking for.
- **Shopping list:** skips what you have. **Compare prices in Cart Compare** hands the list to the grocery app above.
- **Add your own dishes.** Only a name is needed; ingredients, steps and a photo are optional. They can go in the meal plan too. Yours, and everything else you save, stay in that browser only.

The recipes are home versions written for this app of dishes each chef is known for. They aren't the chefs' published recipes, and they haven't been test-cooked. Diet labels are worked out from ingredient names, so they are not allergy advice.

- `recipes.js` explains the plain text recipe format. The rest of the library is in `library/`, put together by `library.js`. Check new recipes with `node server/check-recipes.mjs`. `kitchen.js` has the filtering, diets and scaling, `plan.js` the meal plan, and `art.js` draws a plate for any recipe without a photo.
- Photos are in `photos/`, from Wikimedia Commons under free licences. `photos.js` holds the credits, shown under each photo. They show the dish, not the exact recipe.

Tests: `node --test tests/chef-shelf.test.mjs tests/chef-plan.test.mjs tests/improvise.test.mjs`. Pages: `https://<your-username>.github.io/claude/chef-shelf/`.

# Draw Along: how-to-draw videos (`app/how-to-draw/`)

Pick a how-to-draw video or type what you want to draw. Videos play inside the app from YouTube, with back 10 seconds, pause and half speed for drawing along.

- **Library:** about 440 tutorials checked with YouTube: 231 of Snoopy, Charlie Brown, Woodstock and friends (outfits, places, holidays) first, then animals, characters, fantasy, people, nature, vehicles, sports, food, holidays and drawing skills.
- **Type anything:** the library answers first. For everything else, add a free YouTube key under **Settings** and results play in the app, with strict safe search. Without a key, the app links to the YouTube search.
- **Saved** tutorials and the key stay on that device. Never commit the key to this repo.

**YouTube key:** turn on [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com), then Credentials → Create credentials → API key.
It's worth restricting the key to that API and to your GitHub Pages address. The free allowance is about 100 searches a day.

**Add or refresh tutorials:** edit the list in `server/build-draw-library.mjs` and run it. Videos that were deleted or can't be embedded drop out.

Tests: `node --test tests/how-to-draw.test.mjs`
Pages: `https://<your-username>.github.io/claude/how-to-draw/`.

# Full Court: basketball fitness challenge (`app/full-court/`)

A 30-workout season you play like a game. Each day has three exercises and one basketball challenge, and the day only counts when all four are done. The workout changes every day, finished or not. Tap a day in the week row to see what you did or what's coming up.

- **Milestones:** six stops on a court map, from Driveway to Finals. Workouts move your ball up the court, but each stop has a basketball challenge you must pass to go on, such as 5 of 10 free throws.
- **Streaks and bonuses:** each day in a row adds 5% to your workout points, up to 50%, with bonuses at 3, 7, 14, 21, 30, 60 and 100 days. Working out 3, 5 or 7 days in a week pays a bonus too, even if they aren't in a row. A timeout covers a missed day.
- **Rewards:** ball designs, badges, levels, and your own real prizes next to the streak goals.
- **Drill library:** 64 drills in **Learn**: 28 basketball, 20 football (American) and 16 fitness. Filter by sport, then by skill, such as shooting, passing or dribbling. Library drills earn extra points but never change the daily workout.
- **How-to:** every drill has an animated demo that works offline, written steps, common mistakes and two YouTube videos. The videos play inside the app: links out to YouTube are blocked, and the player closes when the video ends so it can't suggest others.
- **Camera coach (optional):** works on 47 drills. It counts reps for 30, runs the clock only in good form for 6, and gives form tips without counting for 11 running and footwork drills. It gives tips such as "Go a little lower" or "Hold your follow-through". You can record a clip and watch it in slow motion. The picture never leaves the phone and clips aren't saved.
- **Settings:** three levels, and dribbling, passing and defense challenges instead of shooting if there's no hoop.

Results are on the honor system: the camera counts body movement, not whether the ball went in. Progress stays on that device; **Settings** has a backup to move it.

**Change it:** workout moves and videos are in `moves.js`, and library-only drills in `drills.js` (each needs a `sport`, a `skill` a phone position, a rule in `coach-drills.js` and poses in `figure.js`); points, bonuses, milestones and plans are at the top of `game.js`. Run `node server/check-full-court-videos.mjs` to find videos that were taken down.
**Releases:** raise the number in `CACHE` in `sw.js`.

Tests: `node --test tests/full-court.test.mjs`
Pages: `https://<your-username>.github.io/claude/full-court/`.

# Frog Gulp: math and reading for kids (`app/frog-gulp/`)

An original retro arcade of math and reading games, in the spirit of 90s computer-lab games. Best for ages 8 to 12; training covers kindergarten to grade 6.

- **Gulp:** move a pixel frog around a grid, gulp what fits the rule and dodge four kinds of enemies.
- **Skyfall:** type the answer to blast falling sums. Uses the player's own level, and missed facts come back in training.
- **Vault:** work out a code from logic clues. Every vault has exactly one answer, and a wrong code shows which clues it breaks.
- **Sonar:** find subs on a coordinate grid from their distance. They start moving at level 4.
- **Night Market:** ten nights of buying and selling, with unit prices, percents and true tips.
- **Blackwater:** a text adventure where the clues are in the words. Details change every time.
- **Word Lab:** build words from Greek and Latin parts.
- **Training:** a Gulp board, then ten check questions that decide whether the player moves up. The other games never change a player's level.
- **28 math skills** from counting to solving for x, **18 reading skills** from letters to Greek and Latin roots, and 9 short original stories with questions.
- **Finds the level:** a short quiz picks the starting skill for each subject.
- **Moving up:** 9 of the last 10 first tries on the check, never the board. Learned skills come back after 1, 3, 7, 21 and 60 days. Three good checks make a skill "locked in"; a forgotten one goes back into practice.
- **Grown-ups page:** minutes, first-try accuracy, recent misses, every skill's status, daily minutes, reading aloud, switching enemies off, and backup.
- **Private:** no accounts, ads or tracking. Progress stays in that browser. Copy a backup to move it to another device.
- Reading aloud and spelling use the device's own voice, and switch off if there isn't one.

It is practice for core skills, not a curriculum, and nobody has measured its effect on learning yet.

- `skills.js` holds every skill and its questions, `engine.js` the learning rules, `stories.js` the stories, `art.js` the drawings, `logic.js` the rules of the other games, `games.js` their screens, `adventure.js` the Blackwater story. To add a skill, add an entry to `math` or `reading` in teaching order. Keep existing ids, because saved progress uses them.
- Change the number in `sw.js` with every release.

Tests: `node --test tests/frog-gulp.test.mjs tests/frog-gulp-games.test.mjs`. Pages: `https://<your-username>.github.io/claude/frog-gulp/`.

# Coin Cove: blocky 3D money and math island (`app/coin-cove/`)

A 3D island game for kids around age 10, part shop-building game and part obstacle course. The math is how you play, not a quiz between levels.

- **Fruit stall:** pick fruit, work out what customers owe, and count out change.
- **Crate dock:** compare unit prices. You can buy a bad deal, and you see what it cost you.
- **Bridges:** choose planks whose fractions or decimals add up to the gap. Each bridge opens an island; then there are paid repair jobs.
- **Lemonade lab:** five days to find the price that earns the most profit.
- **Crown tower:** a jumping course where only the pad with the right answer holds you.
- **Ice yard (Frosty Peaks):** count the blocks in ice walls and forts to learn volume.
- **Treasure dig (Sunset Desert):** walk a big coordinate grid and dig where the clue says.
- **Temple path (Jungle Ruins):** hop only on the stones that fit the rule: multiples, factors, primes or equal fractions.
- **To explore:** seven islands and an islet, with a hedge maze, a mountain, a pyramid and a temple. A free ferry links every island that is open.
- **King Gloop (Palm Islet):** a boss fight. Pop the two number bubbles that add or multiply to his shield number, and jump over his shock waves.
- **Action:** a bubble blaster and bouncing gloops to pop, a glider, bounce pads, sky rings, a hoverboard, and day and night.
- **Pets:** eight eggs are hidden around the world. Travel 150 meters to hatch each one; every pet has its own power. Nothing is random and nothing costs real money.
- **Workshop:** spend earnings on speed, a double jump, hats and a parrot.
- **Levels:** each of the nine skills has five levels. Players start at level 2. Three clean answers in a row move it up, two misses in a row move it down. The menu shows a grown-up every skill's level and first-try score.
- Keyboard and mouse, or touch. Progress stays in that browser. No accounts, chat, ads or real money.

`logic.js` holds the questions and level rules, `world.js` the 3D world and movement, `action.js` the blaster, gloops, rings, pets, boss and day and night, `app.js` the stations, quests and screens. `vendor/` is three.js 0.160.0 (MIT). Change the number in `sw.js` with every release. Open `#test` to get `window.cove` for debugging.

Tests: `node --test tests/coin-cove.test.mjs`. Pages: `https://<your-username>.github.io/claude/coin-cove/`.

# Walk-On: basketball and football careers (`app/walk-on/`)

Create a college basketball or football player who starts out bad and barely plays. Play your own minutes, finish tasks for tokens, level up, get drafted and go pro. You can keep one career going in each sport.

- **Start screen:** pick a sport, then a career, training camp or game scenarios. No career is needed for the last two: a ready-made all-star steps in.
- **Training camp:** five drills a sport, three stars each. Each new star pays a career player one token.
- **Shooting:** `HARDER` in `court.js` sets how hard shots are (1 is the first release). In the shooting drill the player runs in every direction.
- **Game scenarios:** five late-game situations a sport at three levels. Each first win at a level pays two tokens.
- **Always in control:** a game cuts from one of your plays to the next; the minutes between are worked out at once. After a pass you play as the teammate or receiver who gets the ball.
- **Tokens:** tasks pay them. For example: first college win 5, more than 5 minutes in a game 3, every 5 wins 10, a championship 25. Ten tokens buy a level, and a level gives three skill upgrades.
- **Basketball:** one possession at a time. Time your shot, cross over, pass to an open teammate, and steal or block on defense.
- **Football:** three plays to score, as a quarterback, running back or receiver.
- **Career:** 10-game seasons and a four-team playoff, up to four college years, a draft, then up to 15 pro years. Playing well earns more minutes.
- Keyboard or touch. Careers are saved in that browser. All teams are made up.

`logic.js` holds the rules, `court.js` and `field.js` the two sports, `gl.js` the 3D arenas and players, `art.js` the poses and the flat drawing used when a browser has no 3D, `app.js` the screens, controls and sound. `vendor/` is three.js 0.160.0 (MIT). `models/body.js` holds the players' body and recorded dribble, made from a Mixamo download (22 joints, about 260 KB; `BODY` in `gl.js` reads it). `photos/` holds gray detail made from two Poly Haven textures, laminate_floor_02 and leafy_grass (CC0). Change the number in `sw.js` with every release. Open `#test` to get `window.walkOn` for debugging.

Tests: `node --test tests/walk-on.test.mjs`. Pages: `https://<your-username>.github.io/claude/walk-on/`.
