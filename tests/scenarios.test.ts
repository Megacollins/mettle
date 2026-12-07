import { describe, expect, it } from "vitest";
import { pressureAt } from "@/lib/engine/pressure";
import { biggestMove, deepestRecovery, detectScenarios, randomScenario, stretchFall } from "@/lib/engine/scenarios";
import { afterSharpWeeks, countFalls, fallFacts, fomoCheck, riskLevel } from "@/lib/engine/stats";
import { flat, fromCloses, ramp } from "./helpers";

// Flat, a 60% crash over 10 days, flat, a full recovery over 20, flat, a 150% rally over 20, flat.
const story = [
  ...flat(40),
  ...ramp(100, 40, 10),
  ...flat(10, 40),
  ...ramp(40, 100, 20),
  ...flat(60),
  ...ramp(100, 250, 20),
  ...flat(40, 250),
];
const candles = fromCloses(story);
const get = (kind: string) => detectScenarios(candles).find((s) => s.kind === kind)!;

describe("scenario detection", () => {
  it("finds the worst fall and frames it with days either side", () => {
    expect(biggestMove(candles, "fall").move).toBeCloseTo(-0.6, 6);
    const s = get("crash");
    expect(s.move).toBeCloseTo(-0.6, 6);
    expect(s.from + s.lead).toBeLessThan(40);
    expect(s.to).toBeGreaterThan(49);
  });

  it("finds the recovery only when the price really came back", () => {
    expect(deepestRecovery(candles)!.depth).toBeCloseTo(0.6, 6);
    expect(get("recovery").to).toBeGreaterThanOrEqual(78);
    const never = fromCloses([...flat(40), ...ramp(100, 40, 10), ...flat(80, 40)]);
    expect(detectScenarios(never).map((s) => s.kind)).not.toContain("recovery");
  });

  it("quotes the fall the player will actually see in the window", () => {
    // Slides 30% slowly, then crashes: the fall from the peak is deeper than the crash alone.
    const slide = fromCloses([...flat(60), ...ramp(100, 90, 8), ...ramp(90, 30, 40), ...ramp(30, 25, 12), ...flat(60, 25)]);
    for (const data of [candles, slide])
      for (const s of detectScenarios(data).filter((s) => s.kind === "crash" || s.kind === "recovery"))
        expect(-s.move).toBeCloseTo(stretchFall(data, s), 9);
  });

  it("keeps an older, higher peak out of a recovery", () => {
    // Falls from 200, then the recovery is 100 -> 50 -> 100.
    const data = fromCloses([...flat(40, 200), ...ramp(200, 80, 3), 100, ...ramp(100, 50, 15), ...ramp(50, 100, 15), ...flat(40)]);
    const s = detectScenarios(data).find((s) => s.kind === "recovery")!;
    expect(s.move).toBeCloseTo(-0.5, 6);
    expect(stretchFall(data, s)).toBeCloseTo(0.5, 6);
  });

  it("keeps every window inside the data", () => {
    for (const n of [24, 30, 45, 90, 200])
      for (const s of detectScenarios(candles.slice(-n))) {
        expect(s.from).toBeGreaterThanOrEqual(0);
        expect(s.to).toBeLessThan(n);
        expect(s.lead).toBeGreaterThanOrEqual(3);
        expect(s.to - s.from + 1 - s.lead).toBeGreaterThanOrEqual(21);
      }
  });

  it("offers nothing for a coin that is too new", () => {
    expect(detectScenarios(candles.slice(0, 23))).toEqual([]);
    expect(randomScenario(candles.slice(0, 23), [0, 0])).toBeNull();
  });

  it("does not invent a crash for a stablecoin", () => {
    expect(detectScenarios(fromCloses(flat(200, 1))).map((s) => s.kind)).toEqual(["recent"]);
  });

  it("is reproducible, random included", () => {
    expect(detectScenarios(candles)).toEqual(detectScenarios(candles));
    const rolls: [number, number][] = [[0, 0], [0.3, 0.9], [0.99, 0.999], [0.6, 0]];
    for (const roll of rolls) {
      const s = randomScenario(candles, roll)!;
      expect(s).toEqual(randomScenario(candles, roll));
      expect(s.kind).toBe("random");
      expect(s.to).toBeLessThan(candles.length);
    }
  });
});

describe("coin facts", () => {
  it("counts one long slide once, and separate falls separately", () => {
    expect(countFalls([100, 70, 45, 30, 20], 0.5)).toBe(1);
    expect(countFalls([100, 45, 95, 40], 0.5)).toBe(2);
    expect(countFalls([100, 90, 80], 0.5)).toBe(0);
  });

  it("reports the worst fall and whether it recovered", () => {
    const f = fallFacts(candles)!;
    expect(f).toMatchObject({ threshold: 0.5, count: 1 });
    expect(f.worst.depth).toBeCloseTo(0.6, 6);
    expect(f.worst.recoveredAt).not.toBeNull();
  });

  it("grades risk by volatility", () => {
    const choppy = Array.from({ length: 100 }, (_, i) => (i % 2 ? 110 : 100));
    expect(riskLevel(fromCloses(flat(100, 1)))!.level).toBe("steady");
    expect(riskLevel(fromCloses(choppy))!.level).toBe("extreme");
    expect(riskLevel(fromCloses(flat(10)))).toBeNull();
  });

  it("warns on sharp weeks and new listings, and checks what followed before", () => {
    const base = { change7d: 0.1, change30d: 0.1, listedDaysAgo: 900, closes: story };
    expect(fomoCheck(base)).toBeNull();
    expect(fomoCheck({ ...base, change7d: 0.3 })).toMatchObject({ reason: "week", rise: 0.3 });
    expect(fomoCheck({ ...base, listedDaysAgo: 5 })).toEqual({ reason: "new", days: 5 });
    expect(afterSharpWeeks([...flat(10), 140, ...ramp(140, 80, 35)])).toEqual({ times: 1, lower: 1 });
  });
});

describe("pressure moments", () => {
  it("stops once at each new depth", () => {
    const stops = candles.slice(0, 60).flatMap((_, d) => pressureAt(candles, d, 5) ?? []);
    expect(stops.map((s) => s.kind)).toEqual(["drop", "drop", "drop"]);
  });

  it("measures from the first decision, not from days before it", () => {
    const data = fromCloses([200, 200, 100, 100, 100, 79]);
    expect(pressureAt(data, 5, 3)).toMatchObject({ kind: "drop" });
    expect(pressureAt(data, 5, 3)!.size).toBeCloseTo(0.21, 9);
  });

  it("never looks ahead", () => {
    for (let d = 5; d < candles.length; d++)
      expect(pressureAt(candles.slice(0, d + 1), d, 5)).toEqual(pressureAt(candles, d, 5));
  });
});
