// Fetches the coin map, market data and daily history for the demo coins and this week's movers.
//   npm run seed
// Writes to Supabase (when configured) and to .cache/, which Vercel bundles into the deployment.
import { findCoin, getDaily, getInfo, getMarket, getMood, getMoodHistory, getMovers, getQuote, historyLimit } from "../src/lib/cmc/coins";
import { DEMO_COINS } from "../src/lib/cmc/demo";
import { detectScenarios } from "../src/lib/engine/scenarios";
import { fallFacts } from "../src/lib/engine/stats";

const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const pause = () => new Promise((r) => setTimeout(r, 2600)); // stay under the free plan's 50 requests a minute

async function main() {
  console.log(`History allowed by this plan: ${await historyLimit()} days`);
  const [movers] = await Promise.all([getMovers(), getMood(), getMoodHistory(), getMarket()]);
  console.log("Up this week:", movers.up.map((m) => `${m.symbol} ${(m.change7d * 100).toFixed(0)}%`).join(", "));
  const ids = new Set<number>([...DEMO_COINS.map((c) => c.id), ...movers.up.map((m) => m.id)]);

  for (const id of ids) {
    const coin = await findCoin({ id });
    if (!coin) {
      console.warn(`No coin with id ${id}`);
      continue;
    }
    const demo = DEMO_COINS.find((c) => c.id === id);
    if (demo && demo.slug !== coin.slug) console.warn(`Demo coin ${id} is ${coin.slug}, expected ${demo.slug}`);
    try {
      const [candles] = await Promise.all([getDaily(id), getInfo(id), getQuote(id)]);
      const worst = fallFacts(candles)?.worst.depth ?? 0;
      const kinds = detectScenarios(candles).map((s) => `${s.kind} ${(s.move * 100).toFixed(0)}% ${s.lead}+${s.to - s.from + 1 - s.lead}`);
      console.log(`${coin.symbol.padEnd(8)} ${candles.length} days from ${day(candles[0].t)}, worst fall ${(worst * 100).toFixed(0)}% | ${kinds.join(" | ")}`);
    } catch (error) {
      console.warn(`${coin.symbol}: ${(error as Error).message}`);
    }
    await pause();
  }
}

main().catch((error) => {
  // A failed seed must not block a deployment: the app can still fetch on demand.
  console.error("Seed incomplete:", error.message);
});
