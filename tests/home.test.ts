import { expect, it, vi } from "vitest";

/** CoinMarketCap accepts the connection and never answers. */
const never = () => new Promise<never>(() => {});
const risers = ["a", "b", "c", "d", "e", "f"].map((slug, id) => ({ id, slug, name: slug, symbol: slug, rank: id, change7d: 1 }));
vi.mock("@/lib/cmc/coins", () => ({
  getMovers: async () => ({ up: risers, down: [], at: Date.now() }),
  getDaily: never,
  getMood: never,
  getMarket: never,
  findCoin: never,
}));

it("the front page doesn't wait for every coin in turn", async () => {
  const { default: Home } = await import("@/app/(site)/page");
  vi.useFakeTimers();
  const started = Date.now();
  let waited = Infinity;
  void Home().then(() => (waited = Date.now() - started));
  await vi.advanceTimersByTimeAsync(60_000);
  vi.useRealTimers();
  expect(waited).toBeLessThanOrEqual(12_000);
});
