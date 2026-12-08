import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** CoinMarketCap misbehaving, seen from the functions every page is built on. */
const DAY = 86_400_000;
const today = Math.floor(Date.now() / DAY) * DAY;
const iso = (t: number) => new Date(t).toISOString();
const candles = (count: number, end = today - DAY) =>
  Array.from({ length: count }, (_, i) => {
    const t = end - (count - 1 - i) * DAY;
    return [10, 12, 9, 11, 0, 0, iso(t), iso(t), iso(t), iso(t + DAY - 1)];
  });
const quote = (price: number) => [{ id: 7, name: "T", symbol: "T", slug: "t", cmc_rank: 1, self_reported_market_cap: null, tags: [], quote: [{ price, market_cap: 5, percent_change_24h: 1, percent_change_7d: 2, percent_change_30d: 3, last_updated: iso(Date.now()) }] }];

const ok = (data: unknown) => Response.json({ data, status: { error_code: 0 } });
const refuse = (status: number, code: number, message: string) => () => Response.json({ status: { error_code: code, error_message: message } }, { status });
const FAILURES: Record<string, () => Response> = {
  "a timeout": () => {
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
  },
  "429 too many requests": refuse(429, 1008, "Too many requests"),
  "403 plan limit": refuse(403, 1006, "Your API Key subscription plan doesn't support this endpoint."),
  "401 bad key": refuse(401, 1001, "This API Key is invalid."),
  "an HTML error page": () => new Response("<html>Bad gateway</html>", { status: 502 }),
  "a 200 without data": () => Response.json({ status: { error_code: 0 } }),
};

let answer: (url: URL) => Response;
const load = () => import("@/lib/cmc/coins");

beforeEach(() => {
  vi.resetModules();
  const dir = mkdtempSync(path.join(tmpdir(), "mettle-"));
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("CMC_API_KEY", "test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubGlobal("fetch", async (url: string) => answer(new URL(url)));
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(Object.entries(FAILURES))("when CoinMarketCap answers with %s", (_, fail) => {
  it("keeps showing stored prices and history", async () => {
    const coins = await load();
    answer = (url) => ok(url.pathname.includes("ohlcv") ? candles(365) : quote(3));
    expect((await coins.getQuote(7))!.price).toBe(3);
    const before = await coins.getDaily(7);

    vi.setSystemTime(Date.now() + 2 * DAY);
    answer = fail;
    expect((await coins.getQuote(7))!.price).toBe(3);
    expect(await coins.getDaily(7)).toEqual(before);
  });

  it("fails instead of making something up when nothing is stored", async () => {
    const coins = await load();
    answer = fail;
    await expect(coins.getQuote(7)).rejects.toThrow();
    await expect(coins.getDaily(7)).rejects.toThrow();
    await expect(coins.searchCoins("sol")).rejects.toThrow();
  });
});

it("when CoinMarketCap hangs, yesterday's stored data is shown before the front page gives up", async () => {
  const coins = await load();
  answer = (url) => ok(url.pathname.includes("ohlcv") ? candles(365) : quote(3));
  await Promise.all([coins.getMovers(), coins.getDaily(7)]);
  vi.setSystemTime(Date.now() + 2 * DAY);
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  const started = Date.now();
  const [movers, days] = await Promise.all([coins.getMovers(), coins.getDaily(7, true)]);
  expect(movers.up).toHaveLength(1);
  expect(days).toHaveLength(365);
  expect(Date.now() - started).toBeLessThan(4000);
});

it("after a refusal, stored data is used for a while instead of asking again at once", async () => {
  const coins = await load();
  answer = (url) => ok(url.pathname.includes("ohlcv") ? candles(365) : quote(3));
  await Promise.all([coins.getQuote(7), coins.getDaily(7)]);
  vi.setSystemTime(Date.now() + 2 * DAY);
  let asked = 0;
  answer = () => {
    asked++;
    return FAILURES["403 plan limit"]();
  };
  const both = () => Promise.all([coins.getQuote(7), coins.getDaily(7)]);
  await both();
  const first = asked;
  await both();
  expect(asked).toBe(first);
  vi.setSystemTime(Date.now() + 60_000);
  await both();
  expect(asked).toBeGreaterThan(first);
});

describe("figures shown as today's", () => {
  it("are dropped once they are a day old, rather than passed off as current", async () => {
    const { getMood } = await load();
    answer = () => ok({ value: 40, value_classification: "Fear" });
    expect((await getMood()).value).toBe(40);
    answer = FAILURES["a timeout"];
    vi.setSystemTime(Date.now() + 0.5 * DAY);
    expect((await getMood()).value).toBe(40);
    vi.setSystemTime(Date.now() + DAY);
    await expect(getMood()).rejects.toThrow();
  });
});

describe("the free plan", () => {
  const asked: number[] = [];
  beforeEach(() => {
    asked.length = 0;
    answer = (url) => {
      const count = Number(url.searchParams.get("count"));
      asked.push(count);
      const end = Math.floor(Date.now() / DAY) * DAY - DAY;
      return count > 365 ? FAILURES["403 plan limit"]() : ok(candles(count, end));
    };
  });

  it("falls back to 365 days, then asks only for what is missing", async () => {
    const { getDaily } = await load();
    expect(await getDaily(7)).toHaveLength(365);
    expect(asked).toEqual([366, 365]);
    vi.setSystemTime(Date.now() + 3 * DAY);
    // Days that slid out of CMC's window are still here.
    expect(await getDaily(7)).toHaveLength(368);
    expect(asked.at(-1)).toBe(3);
  });

  it("also works after a better plan ends", async () => {
    const limited = answer;
    answer = (url) => ok(candles(Math.min(2000, Number(url.searchParams.get("count")))));
    const { getDaily } = await load();
    expect(await getDaily(7)).toHaveLength(2000);
    answer = limited;
    vi.setSystemTime(Date.now() + 2 * DAY);
    expect(await getDaily(7)).toHaveLength(2002);
  });
});

describe("Progress", () => {
  it("says the data is unavailable instead of showing no runs", async () => {
    vi.doMock("@/lib/supabase/server", () => ({ userClient: async () => null }));
    vi.stubEnv("SESSION_SECRET", "test");
    const { seal } = await import("@/lib/session");
    const { POST } = await import("@/app/api/runs/route");
    const token = seal({ id: "a", coin: 7, kind: "crash", start: 20000, length: 40, lead: 14, cursor: 39, blind: true, orders: [] });
    const ask = (tokens: string[]) => POST(new Request("http://x", { method: "POST", body: JSON.stringify({ tokens }) }));
    answer = FAILURES["a timeout"];
    expect((await ask([token])).status).toBe(503);
    expect((await ask(["nonsense"])).status).toBe(200);
  });
});
