import { describe, expect, it } from "vitest";
import { buyAndHold, maxDrawdown, simulate } from "@/lib/engine/simulate";
import type { Order } from "@/lib/engine/types";
import { fromCloses } from "./helpers";

const candles = fromCloses([10, 20, 40, 30]); // opens: 10, 10, 20, 40

describe("fills", () => {
  it("fills at the next candle's open, never the close the user saw", () => {
    const gapped = fromCloses([10, 20, 40]);
    gapped[1].o = 12;
    const [fill] = simulate(gapped, [{ day: 0, side: "buy", pct: 100 }]).fills;
    expect(fill.fillDay).toBe(1);
    expect(fill.price).toBeCloseTo(12 * 1.001, 10);
  });

  it("charges 0.1% fee and 0.1% slippage on a buy", () => {
    const s = simulate(candles, [{ day: 0, side: "buy", pct: 50 }]);
    expect(s.fills[0].fee).toBeCloseTo(0.05, 10);
    expect(s.fills[0].qty).toBeCloseTo(49.95 / 10.01, 10);
    expect(s.cash).toBeCloseTo(50, 10);
    expect(s.value).toBeCloseTo(50 + (49.95 / 10.01) * 30, 8);
  });

  it("charges both again on a sell", () => {
    const s = simulate(candles, [
      { day: 0, side: "buy", pct: 100 },
      { day: 2, side: "sell", pct: 100 },
    ]);
    const gross = (99.9 / 10.01) * 40 * 0.999;
    expect(s.qty).toBe(0);
    expect(s.cash).toBeCloseTo(gross * 0.999, 8);
    expect(s.feesPaid).toBeCloseTo(0.1 + gross * 0.001, 8);
  });

  it("takes partial sells from what is held at that moment", () => {
    const s = simulate(candles, [
      { day: 0, side: "buy", pct: 100 },
      { day: 1, side: "sell", pct: 25 },
      { day: 2, side: "sell", pct: 50 },
    ]);
    expect(s.qty).toBeCloseTo((99.9 / 10.01) * 0.75 * 0.5, 10);
  });

  it("leaves an order on the last candle unfilled", () => {
    expect(simulate(candles, [{ day: 3, side: "buy", pct: 100 }]).fills).toHaveLength(0);
  });

  it("ignores selling nothing and buying with nothing", () => {
    expect(simulate(candles, [{ day: 0, side: "sell", pct: 100 }]).fills).toHaveLength(0);
    const s = simulate(candles, [
      { day: 0, side: "buy", pct: 100 },
      { day: 1, side: "buy", pct: 100 },
    ]);
    expect(s.fills).toHaveLength(1);
    expect(s.cash).toBe(0);
  });

  it("is deterministic, and earlier days never depend on later candles", () => {
    const orders: Order[] = [
      { day: 0, side: "buy", pct: 50 },
      { day: 2, side: "sell", pct: 25 },
    ];
    expect(simulate(candles, orders)).toEqual(simulate(candles, orders));
    expect(simulate(candles.slice(0, 3), orders).equity).toEqual(simulate(candles, orders).equity.slice(0, 3));
  });
});

describe("benchmarks and drawdown", () => {
  it("buy and hold pays the same entry costs as the user", () => {
    const c = fromCloses([10, 10, 20]);
    expect(buyAndHold(c, 0).value).toBeCloseTo((99.9 / 10.01) * 20, 8);
    expect(buyAndHold(c, 0)).toEqual(simulate(c, [{ day: 0, side: "buy", pct: 100 }]));
  });

  it("measures the deepest fall from a running peak", () => {
    expect(maxDrawdown([100, 120, 60, 90, 130, 100])).toEqual({ depth: 0.5, peak: 1, trough: 2 });
    expect(maxDrawdown([1, 2, 3]).depth).toBe(0);
  });
});
