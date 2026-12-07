import { describe, expect, it } from "vitest";
import { labelBehaviour } from "@/lib/engine/behaviour";
import { mettleScore } from "@/lib/engine/score";
import { simulate } from "@/lib/engine/simulate";
import type { Order } from "@/lib/engine/types";
import { flat, fromCloses, ramp } from "./helpers";

const LEAD = 5;

function run(closes: number[], orders: Order[]) {
  const candles = fromCloses(closes);
  const sim = simulate(candles, orders);
  const labels = labelBehaviour(candles, sim, LEAD);
  return { labels, kinds: labels.map((l) => l.kind), score: mettleScore(candles, sim, LEAD) };
}
const part = (r: ReturnType<typeof run>, key: string) => r.score!.parts.find((p) => p.key === key)!;

// 10 flat days, a 40% fall over 5, 5 flat, full recovery over 10, 10 flat
const crash = [...flat(10), ...ramp(100, 60, 5), ...flat(5, 60), ...ramp(60, 100, 10), ...flat(10)];
const buyEarly = (pct: Order["pct"]): Order => ({ day: 4, side: "buy", pct });

describe("behaviour labels", () => {
  it("labels a panic sale that missed the recovery", () => {
    const r = run(crash, [buyEarly(100), { day: 14, side: "sell", pct: 100 }]);
    expect(r.kinds).toEqual(["panic_sold", "sold_before_recovery"]);
    expect(r.labels[0].size).toBeCloseTo(0.4, 6);
    expect(part(r, "calm").points).toBe(0);
  });

  it("does not call a sale near the top a panic", () => {
    const r = run(crash, [buyEarly(100), { day: 8, side: "sell", pct: 100 }]);
    expect(r.kinds).not.toContain("panic_sold");
    expect(r.kinds).not.toContain("held_through");
  });

  it("labels holding through the fall and gives full calm", () => {
    const r = run(crash, [buyEarly(50)]);
    expect(r.kinds).toEqual(["held_through"]);
    expect(r.score!.total).toBe(100);
  });

  it("labels buying after a run-up, with no patience points", () => {
    const r = run([...flat(8), ...ramp(100, 150, 5), ...flat(20, 150)], [{ day: 12, side: "buy", pct: 50 }]);
    expect(r.kinds).toEqual(["chased_rally"]);
    expect(part(r, "patience").points).toBe(0);
    expect(part(r, "calm")).toMatchObject({ points: 25, untested: true });
  });

  it("labels overtrading by pace", () => {
    const orders = Array.from({ length: 8 }, (_, i): Order => ({ day: 5 + i, side: i % 2 ? "sell" : "buy", pct: 50 }));
    expect(run(flat(40), orders).kinds).toContain("overtraded");
    expect(run(flat(40), orders.slice(0, 4)).kinds).not.toContain("overtraded");
  });

  it("gives no score to someone who never bought", () => {
    const r = run(crash, []);
    expect(r.kinds).toEqual(["sat_out"]);
    expect(r.score).toBeNull();
  });
});

describe("Mettle score", () => {
  it("ignores profit: same decisions, opposite outcomes, same score", () => {
    const up = run([...flat(10), ...ramp(100, 115, 30)], [buyEarly(50)]);
    const down = run([...flat(10), ...ramp(100, 85, 30)], [buyEarly(50)]);
    expect(up.score).toEqual(down.score);
  });

  it("takes sizing points for going all in at once", () => {
    expect(part(run(crash, [buyEarly(100)]), "sizing").points).toBe(0);
    expect(part(run(crash, [buyEarly(50)]), "sizing").points).toBe(15);
  });

  it("scales calm by how much was dumped", () => {
    const r = run(crash, [buyEarly(100), { day: 14, side: "sell", pct: 25 }]);
    expect(part(r, "calm").points).toBe(30);
  });
});
