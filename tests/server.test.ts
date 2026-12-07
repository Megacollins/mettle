import { beforeEach, describe, expect, it, vi } from "vitest";
import { mergeCandles, parseCandles, rankMatches, type Coin, type RawCandle } from "@/lib/cmc/parse";
import { passesChecks } from "@/lib/explain-check";
import type { Candle } from "@/lib/engine/types";
import { seal, unseal, type Session } from "@/lib/session";
import { flat, fromCloses, ramp } from "./helpers";

// A 60% crash then a partial bounce. BTC drifts up 10% over the same days.
const coinDays = fromCloses([...flat(60), ...ramp(100, 40, 12), ...ramp(40, 70, 30), ...flat(20, 70)]);
const btcDays = fromCloses(ramp(1000, 1100, coinDays.length));

vi.mock("@/lib/cmc/coins", () => ({
  BTC_ID: 1,
  findCoin: async () => ({ id: 9, name: "Testcoin", symbol: "TST", slug: "testcoin", rank: 1, since: 0 }),
  getDaily: async (id: number): Promise<Candle[]> => (id === 1 ? btcDays : coinDays),
  getMoodHistory: async () => ({}),
}));
const { startReplay, stepReplay, resumeReplay, finishReplay } = await import("@/lib/replay");
const { computeDebrief } = await import("@/lib/debrief");

beforeEach(() => vi.stubEnv("SESSION_SECRET", "test-secret"));

describe("replay sessions", () => {
  const session: Session = {
    id: "abc",
    coin: 9,
    kind: "crash",
    start: 19000,
    length: 60,
    lead: 14,
    cursor: 20,
    blind: true,
    orders: [
      { day: 13, side: "buy", pct: 50 },
      { day: 19, side: "sell", pct: 100 },
    ],
  };

  it("survives a round trip", () => expect(unseal(seal(session))).toEqual(session));

  it("rejects tampering and other people's tokens", () => {
    const token = seal(session);
    const flipped = (token[30] === "A" ? "B" : "A") + token.slice(31);
    expect(unseal(token.slice(0, 30) + flipped)).toBeNull();
    expect(unseal("nonsense")).toBeNull();
    vi.stubEnv("SESSION_SECRET", "another-secret");
    expect(unseal(token)).toBeNull();
  });
});

describe("blind replay", () => {
  it("starts at 100, hides dates and reveals one day per step", async () => {
    let v = await startReplay("testcoin", "crash", true);
    expect(v.day).toBe(0);
    expect(v.candles).toHaveLength(v.lead);
    expect(v.candles.at(-1)!.c).toBe(100);
    expect(JSON.stringify(v.candles)).not.toContain("date");
    for (let day = 1; day <= 5; day++) {
      v = await stepReplay(v.token, null);
      expect(v.candles.map((c) => c.day)).toEqual([day]);
    }
    const resumed = await resumeReplay(v.token);
    expect(resumed.candles.at(-1)!.day).toBe(5);
  });

  it("drops an order that can't fill", async () => {
    const v = await startReplay("testcoin", "crash", true);
    expect((await stepReplay(v.token, { side: "sell", pct: 100 })).trades).toEqual([]);
  });
});

describe("debrief", () => {
  it("is withheld until the replay is over", async () => {
    const v = await startReplay("testcoin", "crash", true);
    expect(await computeDebrief(v.token)).toBeNull();
    expect(await computeDebrief(finishReplay(v.token))).not.toBeNull();
  });

  it("matches what the replay showed, and the benchmarks for the same days", async () => {
    let v = await startReplay("testcoin", "crash", true);
    v = await stepReplay(v.token, { side: "buy", pct: 100 });
    while (!v.done) v = await stepReplay(v.token, null);
    const d = (await computeDebrief(v.token))!;
    expect(d.value).toBeCloseTo(v.account.value, 10);
    expect(d.value).toBeCloseTo(d.holdValue, 10); // all in on day 1 is buy and hold
    expect(d.trades[0].day).toBe(1);
    expect(d.curves.you).toHaveLength(d.days + 1);
    expect(d.btcValue!).toBeGreaterThan(100);
    expect(d.labels.map((l) => l.kind)).toEqual(["held_through"]);
    expect(await computeDebrief(v.token)).toEqual(d);
  });
});

describe("CMC parsing", () => {
  const row = (o: number, day: string): RawCandle => [o, o, o, o, 1, 1, `${day}T00:00:00.000Z`, "", "", ""];

  it("drops impossible prices and sorts by day", () => {
    const parsed = parseCandles([row(2, "2026-01-02"), row(0, "2026-01-03"), row(1, "2026-01-01")]);
    expect(parsed.map((c) => c.o)).toEqual([1, 2]);
  });

  it("appends new days without rewriting stored ones", () => {
    const stored = parseCandles([row(1, "2026-01-01"), row(2, "2026-01-02")]);
    const merged = mergeCandles(stored, parseCandles([row(9, "2026-01-02"), row(3, "2026-01-03")]));
    expect(merged.map((c) => c.o)).toEqual([1, 2, 3]);
  });

  it("finds a coin by symbol, $symbol or name, biggest first", () => {
    const coin = (id: number, name: string, symbol: string, rank: number | null): Coin => ({ id, name, symbol, slug: name.toLowerCase(), rank, since: 0 });
    const coins = [coin(1, "Solana", "SOL", 7), coin(2, "Fake Sol", "SOL", 4000), coin(3, "Solar", "SXP", 900), coin(4, "Bitcoin", "BTC", 1)];
    for (const q of ["sol", "$SOL", " Solana "]) expect(rankMatches(coins, q, 5)[0].id).toBe(1);
    expect(rankMatches(coins, "sol", 5).map((c) => c.id)).toEqual([1, 2, 3]);
    expect(rankMatches(coins, "$", 5)).toEqual([]);
  });
});

describe("AI note check", () => {
  const facts = "Final balance: $61.20\nWorst fall in the coin: 48%\nSold on day 23";
  it("accepts numbers that are in the facts", () => {
    expect(passesChecks("You sold on day 23, deep into a 48% fall. What had you planned to do before it began?", facts)).toBe(true);
  });
  it("rejects invented numbers, advice and forecasts", () => {
    expect(passesChecks("You lost 39% of your money here. That is a lot to lose in a replay like this.", facts)).toBe(false);
    expect(passesChecks("You sold on day 23 after the fall. Next time you should hold through the drop.", facts)).toBe(false);
    expect(passesChecks("You sold on day 23 after the fall. The price will recover if you wait for it.", facts)).toBe(false);
  });
});
