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
