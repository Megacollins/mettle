# Mettle

**Test your nerve before you risk your money.**

Mettle is for people about to buy a coin because it is going up. They look it up, see what it has done to its holders before, then live through a real stretch of its history one day at a time with a pretend $100. At the end they read a short, personal article about how they behaved when the price fell.

Built for the CoinMarketCap "Build with CMC" API Hackathon, Data & Visualisation track.

**Live:** https://trymettle.vercel.app

## Try it in 90 seconds

1. On the front page, open a coin from "Tempting this week", or search `$STRK`.
2. Read the red warning. It appears when a coin has risen sharply or is newly listed.
3. Press **Practice with $100 first**, leave **Blind replay** on, and pick **The worst crash**.
4. Buy, then press **Play**. The replay stops by itself when the price moves sharply, up or down. Keep pressing **Play** until it stops on a hard fall, then sell everything.
5. Read the debrief.

The **API** page runs real CoinMarketCap requests and shows the raw request and response.

## What CoinMarketCap powers

| Endpoint | What it does in Mettle |
|---|---|
| `/v5/cryptocurrency/ohlcv/historical` | The replay, scenario detection, risk level, fall history, and the "just hold" and Bitcoin comparisons |
| `/v3/cryptocurrency/quotes/latest` | Price, market cap, rank and 24h/7d/30d changes, in 11 currencies through `convert` |
| `/v1/cryptocurrency/map` | Search by name, ticker or `$ticker` |
| `/v2/cryptocurrency/info` | Logos, tags turned into plain-English descriptions, listing date for the new-coin warning |
| `/v3/cryptocurrency/listings/latest` | "Tempting this week": the biggest risers among the 250 largest coins |
| `/v3/fear-and-greed/latest` | Today's market mood |
| `/v3/fear-and-greed/historical` | The mood on the day of each trade, shown in the debrief |
| `/v1/global-metrics/quotes/latest` | Size of the whole market on the front page |

`npm run probe` also calls `/v1/key/info`, `/v1/fiat/map` and `/v1/cryptocurrency/trending/latest` to find out what a key may use. Its latest output is in [docs/cmc-probe.md](docs/cmc-probe.md).

### What the API made possible

- **One source for the whole story.** The coin page, the replay, both benchmarks and the mood beside each trade come from the same provider with the same coin ids, so there was nothing to reconcile.
- **Scenarios for nearly any coin.** Daily candles in one request mean crashes and rallies are found by code, not picked by hand.
- **Mood as evidence.** Fear & Greed history lets the debrief show what the crowd felt on the day you sold.
- **Local money.** `convert` makes $100 mean something to a reader in Lagos or Manila.

### Where it got in the way

- **History depth.** We built this on a Basic key, which returns 365 daily candles; asking for more gives a 403. Famous crashes such as LUNA in May 2022 are out of reach. Mettle asks for full history first, falls back to 365 days, and checks again daily, so a higher plan deepens the replays with no code change.
- **No trending endpoint on this plan.** We rank weekly risers from listings instead.
- **One `convert` per call.** Showing a local price while judging size in dollars takes two requests.
- **Uneven response shapes.** v5 OHLCV returns arrays without field names, quotes v3 returns arrays where global metrics returns objects, and `error_code` is sometimes a string. [`parse.ts`](src/lib/cmc/parse.ts) handles this in one place.
- **A plan limit looks like a missing endpoint.** Asking for too much history returns "your plan doesn't support this endpoint", although a shorter request to the same endpoint works.

## How it works

```
Browser                     Next.js on Vercel                        Outside
-------                     -----------------                        -------
search, coin page   ---->   server components, /api/search   ---->   CoinMarketCap
replay              ---->   /api/replay                                  |
  holds a sealed token        opens the token                            v
  and the days so far         adds your decision, moves on       cache: memory -> Supabase
                              returns only the days reached             -> build snapshot
debrief             ---->   recomputed from candles + decisions ---->  Claude (wording only)
```

| Folder | Contents |
|---|---|
| `src/lib/engine` | Pure functions for fills, scenarios, labels, score and risk. Every threshold is in `rules.ts` |
| `src/lib/cmc` | CMC client, response parsing and caching rules |
| `src/lib/session.ts`, `replay.ts`, `debrief.ts` | Sealed replay token, stepping through days, final results |
| `src/lib/copy.ts` | All wording chosen by rules |
| `src/app`, `src/components` | Pages and interface |

**The future stays on the server.** The browser gets candles only up to the current day. Blind replays also hide dates and real prices, and index the price from 100. Between steps the browser holds a token encrypted with AES-256-GCM, containing the chosen window and your decisions. It contains no balance: every figure is recomputed from candles, so a result can't be edited.

One known limit: someone could keep an old token and decide again with hindsight. That only spoils their own practice, and there is no public leaderboard, so we chose this over storing every guest's session.

**Caching.** A coin's history is fetched once, then only missing days are added. Each deployment runs `npm run seed`, which stores 14 demo coins and the week's risers in the build, so the demo doesn't depend on a live call. Price data isn't committed to this repository.

**The AI explains and never calculates.** Claude receives finished results as text and writes two to four sentences. The note is discarded if it contains a number that isn't in those results, or matches a list of advice and forecast phrases. A rule-written note is shown instead, and also when no API key is set. The page says which one you are reading.

## Trading assumptions

- You start with $100. You decide after a day's close, and the order fills at the **next day's open**.
- Each trade pays a 0.1% fee and 0.1% slippage.
- No leverage and no shorting. You can use 25%, 50% or all of your cash or coins.
- Coins still held at the end are valued at the last close, with no exit cost.
- "Just holding" buys with all $100 at the first available fill, with the same costs. Bitcoin is measured over the same days.
- How far a coin fell in a replay is measured one way on the scenario card, in the replay and in the debrief: from the highest close since your first decision.

Daily candles hide moves within a day, and small coins cost more than 0.1% to trade in real life.

### The Mettle score

Profit isn't part of it, because bad decisions sometimes pay.

| Part | Points | Measures |
|---|---|---|
| Calm | 40 | How much you sold into a sharp fall (20% below the 10-day high) |
| Patience | 25 | How much you bought after a run-up (30% in 7 days) |
| Restraint | 20 | How often you traded |
| Sizing | 15 | Whether one buy used more than half your money |

Someone who never buys gets no score. If no sharp fall came while you held, calm scores 25 because it wasn't tested. The in-app **Method** page reads its numbers from the same constants as the engine.

## Run it yourself

You need Node 22 or later and a [CoinMarketCap API key](https://pro.coinmarketcap.com/). The free plan works.

```bash
npm install
cp .env.example .env.local   # fill in CMC_API_KEY and SESSION_SECRET
npm run seed                 # optional: fetch the demo coins now (about a minute)
npm run dev
```

| Variable | Needed? | Without it |
|---|---|---|
| `CMC_API_KEY` | Yes | No market data |
| `SESSION_SECRET` | Yes, any long random string | Replays can't start |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | No | Guest mode: progress stays in the browser, and the cache isn't shared between servers |
| `ANTHROPIC_API_KEY` | No | Debrief notes are written by rules |

To turn on accounts, create a Supabase project, run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) in its SQL editor, and add `https://your-domain/auth/callback` to the allowed redirect URLs.

```bash
npm test            # engine, sessions, CMC failures and AI checks
npm run typecheck
npm run lint
npm run build       # then `npm start` to run the production version
npm run e2e         # browser tests on desktop and mobile; needs Chrome and your CMC key
npm run probe       # see what your CMC key can do
```

On Vercel, set the same variables. The `vercel-build` script seeds the cache before building.

## Not financial advice

Past performance does not predict future results. Mettle never holds funds and never says what to buy.

Data provided by [CoinMarketCap.com](https://coinmarketcap.com). Charts in the replay use [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/).
